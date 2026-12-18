const orderEmailEscape = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);

function orderEmailTemplate(job, accountUrl, draft={}) {
  const paid=job.event==='payment-confirmed';
  const subject=draft.subject || (paid?'Pagamento confirmado':'Pedido recebido');
  const description=draft.description || (paid?'Seu pagamento foi confirmado.':'Recebemos seu pedido. Você pode acompanhar o andamento na sua conta.');
  const total=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(job.total_cents/100);
  const text=subject+'\n\n'+description+'\nPedido '+job.order_id+'\nTotal '+total+'\n'+accountUrl;
  const html='<html lang="pt-BR"><body style="background:#19140f;color:#f5e7ce;font:16px Arial,sans-serif;padding:24px">'+
    '<main style="max-width:540px;margin:auto;background:#292016;padding:24px;border-radius:12px">'+
    '<p style="color:#ebb36c">Tavernáculo</p><h1>'+orderEmailEscape(subject)+'</h1><p>'+orderEmailEscape(description)+'</p>'+
    '<p>Pedido '+orderEmailEscape(job.order_id)+'</p><p>Total <strong>'+orderEmailEscape(total)+'</strong></p>'+
    '<p><a style="color:#ebb36c" href="'+orderEmailEscape(accountUrl)+'">Acompanhar pedido</a></p></main></body></html>';
  const source=draft.source || html.replace(orderEmailEscape(job.order_id),'{{order_id}}')
    .replace(orderEmailEscape(total),'{{total}}').replace(orderEmailEscape(accountUrl),'{{account_url}}');
  const tokens={order_id:job.order_id,total,account_url:accountUrl,subject};
  const rendered=source.replace(/\{\{(order_id|total|account_url|subject)\}\}/g,(_,name)=>orderEmailEscape(tokens[name]));
  return {subject,text,html:rendered,description,source};
}

function orderEmailPayload({subject,text,html}) {
  return {subject,text,html};
}

async function adminOrderEmail(request,env,user,method) {
  requireValue(method==='GET'||method==='POST','Método inválido.',405);
  const input=method==='POST'?await readBody(request,310000):Object.fromEntries(new URL(request.url).searchParams);
  requireValue(['order-received','payment-confirmed'].includes(input.event),'Escolha um modelo válido.');
  const url=new URL('/minha-conta',env.TAVERN_STORE_ORIGIN||request.url).href;
  const key='order_email_draft:'+input.event;
  const publishedKey='order_email_published:'+input.event;
  const historyKey='order_email_versions:'+input.event;
  const [saved,published,history]=await Promise.all([key,publishedKey,historyKey].map(id=>readSetting(env.DB,id)));
  let versions=history||[];
  const version=versions.find(item=>item.id===input.version);
  if(input.action==='compare'){
    requireValue(version,'Versão indisponível.',404);
    return json({version});
  }
  if(input.action==='restore'){
    requireValue(method==='POST','Método inválido.',405);
    requireValue(version,'Versão indisponível.',404);
    await writeSetting(env.DB,key,{...version.draft,updatedAt:new Date().toISOString()});
  }
  const baseline=input.action==='restore'?version.draft:saved;
  const draft={
    subject:clean(input.subject??baseline?.subject,100),
    description:clean(input.description??baseline?.description,600),
    source:input.source??baseline?.source
  };
  requireValue(draft.source===undefined || (typeof draft.source==='string' && draft.source.trim() && draft.source.length<=50000),
    'Informe um HTML com até 50 mil caracteres.');
  if(['save','publish','backup'].includes(input.action)){
    requireValue(method==='POST','Método inválido.',405);
    if(input.action==='publish'){
      requireValue(saved && saved.subject===draft.subject && saved.description===draft.description && saved.source===draft.source,
        'Salve o rascunho antes de publicar.',409);
      await writeSetting(env.DB,publishedKey,{...saved,updatedAt:new Date().toISOString()});
    } else if(input.action==='backup'){
      versions=[{id:crypto.randomUUID(),date:new Date().toISOString(),draft},...versions].slice(0,10);
      await writeSetting(env.DB,historyKey,versions);
    } else {
      await writeSetting(env.DB,key,{...draft,updatedAt:new Date().toISOString()});
    }
  }
  const template=orderEmailTemplate({
    event:input.event,order_id:'EXEMPLO-001',total_cents:1800
  },url,draft);
  const configured=Boolean(env.TAVERN_RESEND_API_KEY&&env.TAVERN_ORDER_EMAIL_FROM);
  if(input.action==='test'){
    requireValue(method==='POST','Método inválido.',405);
    requireValue(configured,'Configure o Resend e o remetente para enviar um teste.',503);
    const response=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{Authorization:'Bearer '+env.TAVERN_RESEND_API_KEY,'Content-Type':'application/json',
        'Idempotency-Key':'tavernaculo/admin-test/'+crypto.randomUUID()},
      body:JSON.stringify({...orderEmailPayload(template),from:env.TAVERN_ORDER_EMAIL_FROM,
        to:[user.email],subject:'[Teste] '+template.subject}),
      signal:AbortSignal.timeout(12000)
    });
    requireValue(response.ok,'O provedor recusou o envio de teste (HTTP '+response.status+').',502);
    return json({sent:true});
  }
  return json({...template,configured,recipient:user.email,publishedAt:published?.updatedAt||null,
    customPublished:Boolean(published),versions:versions.map(({id,date})=>({id,date}))});
}

async function drainOrderEmail(request,env) {
  if(request.method!=='POST' || !env.TAVERN_ORDER_EMAIL_RUN_KEY ||
    request.headers.get('Authorization')!=='Bearer '+env.TAVERN_ORDER_EMAIL_RUN_KEY) return json({error:'Não encontrado.'},404);
  if(env.TAVERN_MAINTENANCE==='1' || !env.TAVERN_RESEND_API_KEY || !env.TAVERN_ORDER_EMAIL_FROM ||
    !env.TAVERN_STORE_ORIGIN || !env.TAVERN_SUPABASE_SERVER_KEY || !env.SUPABASE_URL) return json({error:'Envio indisponível.'},503);

  const rpc=(action,payload)=>paymentRecord(env,action,payload,'tavernaculo_order_email');
  const accountUrl=new URL('/minha-conta',env.TAVERN_STORE_ORIGIN).href;
  const jobs=await rpc('claim',{});
  const results=await Promise.allSettled(jobs.map(async job=>{
    const outcome={orderId:job.order_id,event:job.event,attempt:job.attempts};
    try {
      const response=await fetch('https://api.resend.com/emails',{
        method:'POST',
        headers:{Authorization:'Bearer '+env.TAVERN_RESEND_API_KEY,'Content-Type':'application/json',
          'Idempotency-Key':'tavernaculo/'+job.event+'/'+job.order_id},
        body:JSON.stringify({from:env.TAVERN_ORDER_EMAIL_FROM,to:[job.recipient],...orderEmailPayload(orderEmailTemplate(job,accountUrl,job.template||{}))}),
        signal:AbortSignal.timeout(12000)
      });
      if(response.ok) {
        const result=await response.json();
        if(typeof result.id!=='string' || !result.id) throw new Error('missing_id');
        outcome.providerId=result.id;
      } else {
        outcome.error='provider_http_'+response.status;
        outcome.retry=response.status!==400 && response.status!==422;
      }
    } catch {
      outcome.error='provider_response_unknown';
      outcome.retry=true;
    }
    return rpc('settle',outcome);
  }));
  const recorded=results.filter(result=>result.status==='fulfilled' && result.value===true).length;
  return json({claimed:jobs.length,recorded},recorded===jobs.length?200:503);
}
