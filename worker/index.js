const brands = ['Brasiliano', 'Valirian', 'S2M Bebidas', 'Tavernáculo'];
const defaultBackgrounds = {
  Brasiliano:'/media/bg-brasiliano',
  Valirian:'/media/bg-valirian',
  'S2M Bebidas':'/media/bg-s2m',
  'Tavernáculo':'/media/bg-tavernaculo'
};
const categories = ['Cervejas', 'Outras bebidas', 'Gastronomia', 'Acessórios de bar'];
const statuses = {pending:'Aguardando pagamento', paid:'Pagamento confirmado', preparing:'Em preparo', ready:'Pronto', completed:'Concluído', cancelled:'Cancelado'};
const transitions = {pending:['paid','cancelled'], paid:['preparing','cancelled'], preparing:['ready','cancelled'], ready:['completed','cancelled']};
const headers = {'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'"};
const json = (data, status = 200) => Response.json(data, {status, headers:{...headers,'Cache-Control':'no-store'}});
function postgresDatabase(env) {
  if (!env.SUPABASE_URL || !env.TAVERN_SUPABASE_SERVER_KEY) throw new Error('A conexão PostgreSQL da loja não foi configurada.');
  const endpoint = new URL('/rest/v1/rpc/tavernaculo_relational_database',env.SUPABASE_URL);
  async function execute(statements) {
    const operations=await Promise.all(statements.map(statement=>statement.operation()));
    const key=env.TAVERN_SUPABASE_SERVER_KEY;
    const auth=key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{};
    const response=await fetch(endpoint,{
      method:'POST',
      headers:{...auth,apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({operations}),
      signal:AbortSignal.timeout(12000)
    });
    if(!response.ok){
      const failure=await response.json().catch(()=>null);
      if(failure?.message==='stock_unavailable') requireValue(false,'Quantidade indisponível em estoque.',409);
      if(failure?.message==='stock_expired') requireValue(false,'A reserva expirou. Cancele este pedido e faça um novo.',409);
      throw new Error('Falha na operação PostgreSQL ('+response.status+').');
    }
    const result=await response.json();
    if(!Array.isArray(result)||result.length!==statements.length) throw new Error('Resposta PostgreSQL incompatível.');
    for(const batch of result){
      for(const row of batch.results){
        for(const field of ['data','profile']){
          if(Object.hasOwn(row,field)) row[field]=JSON.stringify(row[field]);
        }
      }
    }
    return result;
  }
  function prepare(sql) {
    const statement={
      params:[],
      bind(...params){return {...this,params};},
      async operation(){
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sql));
        const id=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
        return {id,params:this.params};
      },
      async all(){return (await execute([this]))[0];},
      async first(){return (await this.all()).results[0]??null;},
      async run(){return this.all();}
    };
    return statement;
  }
  return {prepare,batch:execute};
}
function requireValue(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function clean(value, limit = 200) { return typeof value === 'string' ? value.trim().slice(0,limit) : ''; }
function cents(value, max = 99999999) {
  requireValue(Number.isInteger(value) && value >= 0 && value <= max, 'Valor inválido.');
  return value;
}
function imageURL(value) {
  const url = clean(value, 1200);
  requireValue(!url || /^https:\/\//i.test(url) && URL.canParse(url) || (/^\/media\/[a-z0-9-]+$/.test(url) && Object.hasOwn(images,url.slice(7))), 'Use um link de imagem HTTPS.');
  return url;
}
function list(value, limit = 20, width = 150) {
  requireValue(Array.isArray(value) && value.length <= limit,'Lista inválida.');
  return value.map(item => clean(item,width)).filter(Boolean);
}
async function config(db) {
  const [stored,delivery,contact,backgrounds,home] = await Promise.all(['store',...scopes,'home'].map(id=>readSetting(db,id)));
  const savedBackgrounds=backgrounds??stored?.backgrounds??{};
  return {
    backgrounds:Object.fromEntries(brands.map(brand=>{
      const image=savedBackgrounds[brand];
      return [brand,image && !(brand==='S2M Bebidas' && image==='/media/s2m') ? image : defaultBackgrounds[brand]];
    })),
    delivery:delivery === undefined ? stored?.delivery??null : delivery,
    contact:contact ?? stored?.contact ?? '',
    home:home ?? {}
  };
}
async function products(db, includeDeleted = false) {
  const {results} = await db.prepare('SELECT id, data FROM products').all();
  const items = new Map(catalog.map(p => [p.id,{photos:[],...p,price:null,promo:null,active:true}]));
  for(const {id,data} of results) items.set(id,JSON.parse(data));
  return [...items.values()].filter(item=>includeDeleted || !item.deleted).map(item=>({inStock:true,seasonal:false,illustrative:false,...item}));
}
async function readBody(request, limit = 30000) {
  const raw = await request.text();
  requireValue(new TextEncoder().encode(raw).length <= limit, 'Envio grande demais.', 413);
  try { return JSON.parse(raw); } catch { requireValue(false, 'Dados inválidos.'); }
}
function quote(settings, method, cep = '') {
  if (method === 'pickup') return {fee:0,name:'Retirada no Tavernáculo'};
  requireValue(method==='delivery', 'Escolha a forma de entrega.');
  requireValue(/^\d{8}$/.test(cep), 'Informe um CEP válido.');
  requireValue(settings.delivery!==null && cep.startsWith(settings.delivery.prefix), 'Entrega indisponível para este CEP. Escolha a retirada.');
  return {fee:settings.delivery.fee,name:'Entrega local',cep};
}
async function matchesBootstrapKey(value, env) {
  const key = env.TAVERN_ADMIN_KEY;
  const presented = clean(value, 201);
  if (!key || !presented || presented.length > 200) return false;
  const encode = str => new TextEncoder().encode(str);
  const digest = async str => new Uint8Array(await crypto.subtle.digest('SHA-256',encode(str)));
  const [a,b] = await Promise.all([digest(key),digest(presented)]);
  let difference = 0;
  for (let i=0;i<a.length;i++) difference |= a[i]^b[i];
  return difference === 0;
}
const roles = ['cliente','logistica','admin'];
const scopes = ['delivery','contact','backgrounds'];
const accessLevels = ['none','view','edit'];
const logisticsDefaults = {delivery:'view',contact:'none',backgrounds:'none'};
async function readSetting(db, id) {
  const row = await db.prepare('SELECT data FROM settings WHERE id=?').bind(id).first();
  return row ? JSON.parse(row.data) : undefined;
}
async function writeSetting(db, id, value) {
  await db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data')
    .bind(id, JSON.stringify(value)).run();
}
const editablePageSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const editablePagePolicy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

async function manageEditablePage(request,db,user,method) {
  requireValue(method==='GET'||method==='PUT','Método inválido.',405);
  const url=new URL(request.url);
  const slug=url.searchParams.get('slug')||'';
  requireValue(slug.length<=60 && editablePageSlug.test(slug),'Use um endereço com letras minúsculas, números e hífens.');
  const draftKey='custom_page_draft:'+slug;
  const publicKey='custom_page_public:'+slug;
  if(method==='PUT'){
    const {action,html,version}=await request.json();
    requireValue(['save','publish','unpublish','backup','restore'].includes(action),'Ação inválida.');
    if(['save','backup','restore'].includes(action)){
      const draft=await readSetting(db,draftKey);
      const versions=draft?.versions||[];
      const selected=versions.find(item=>item.id===version);
      const content=action==='restore'?selected?.html:html;
      requireValue(typeof content==='string' && content.trim() && content.length<=50000,'Informe um HTML com até 50 mil caracteres ou selecione uma versão.');
      const updatedAt=new Date().toISOString();
      if(action==='backup') versions.unshift({id:crypto.randomUUID(),date:updatedAt,html:content});
      await writeSetting(db,draftKey,{html:content,updatedAt,actor:user.id,versions:versions.slice(0,10)});
    } else if(action==='publish'){
      const draft=await readSetting(db,draftKey);
      requireValue(draft?.html===html && Boolean(draft?.html),'Salve ou recarregue o rascunho antes de publicar.',409);
      await writeSetting(db,publicKey,{html:draft.html,updatedAt:new Date().toISOString(),actor:user.id});
    } else {
      await writeSetting(db,publicKey,null);
    }
  }
  const [draft,published]=await Promise.all([readSetting(db,draftKey),readSetting(db,publicKey)]);
  const reference=url.searchParams.get('reference');
  if(method==='GET' && reference){
    const html=reference==='published'?published?.html:draft?.versions?.find(item=>item.id===reference)?.html;
    requireValue(typeof html==='string','Versão indisponível.',404);
    return json({content:html});
  }
  return json({html:draft?.html||'',updatedAt:draft?.updatedAt||null,publishedAt:published?.updatedAt||null,versions:(draft?.versions||[]).map(({id,date})=>({id,date})),path:'/paginas/'+slug});
}

async function manageDeveloperFile(request,db,user,method) {
  requireValue(['GET','PUT'].includes(method),'Método inválido.',405);
  const path=new URL(request.url).searchParams.get('path')||'';
  if(!path && method==='GET') return json({files:Object.keys(developerSources).sort()});
  requireValue(Object.hasOwn(developerSources,path),'Arquivo indisponível.',404);
  const key='developer_file:'+path;
  const saved=await readSetting(db,key)||{draft:developerSources[path],versions:[]};
  const reference=new URL(request.url).searchParams.get('reference');
  if(method==='GET' && reference){
    const content=reference==='published'?developerSources[path]:saved.versions.find(item=>item.id===reference)?.content;
    requireValue(typeof content==='string','Versão indisponível.',404);
    return json({content});
  }
  if(method==='PUT'){
    const {action,content,version}=await request.json();
    requireValue(['save','backup','restore'].includes(action),'Ação inválida.');
    if(action==='restore'){
      const previous=saved.versions.find(item=>item.id===version);
      requireValue(previous,'Versão indisponível.',404);
      saved.draft=previous.content;
    } else {
      requireValue(typeof content==='string' && content.length<=Math.max(300000,developerSources[path].length),
        'O arquivo excede o limite do editor.');
      saved.draft=content;
      if(action==='backup'){
        saved.versions.unshift({id:crypto.randomUUID(),date:new Date().toISOString(),actor:user.id,content});
        saved.versions=saved.versions.slice(0,10);
      }
    }
    await writeSetting(db,key,saved);
  }
  return json({content:saved.draft,versions:saved.versions.map(({id,date})=>({id,date}))});
}

async function showEditablePage(request,env,path) {
  const slug=path.slice('/paginas/'.length);
  const pageHeaders={...headers,'Content-Security-Policy':editablePagePolicy+"; sandbox; frame-ancestors 'none'",
    'Referrer-Policy':'no-referrer','Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8'};
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{...pageHeaders,Allow:'GET, HEAD'}});
  const db=postgresDatabase(env);
  const page=slug.length<=60 && editablePageSlug.test(slug) && await readSetting(db,'custom_page_public:'+slug);
  const missing='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Página indisponível</title><h1>Página indisponível</h1><p><a href="/">Voltar ao Tavernáculo</a></p></html>';
  return new Response(request.method==='HEAD'?null:page?.html||missing,{status:page?.html?200:404,headers:pageHeaders});
}

const sessionCookie='__Host-tavernaculo-session';
const passwordLoginReady=env=>Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY);
function readCookie(request,name) {
  return (request.headers.get('Cookie')||'').split(';').map(value=>value.trim()).find(value=>value.startsWith(name+'='))?.slice(name.length+1);
}
function authCookie(request) {
  return readCookie(request,sessionCookie);
}
const recoveryCookie='__Host-tavernaculo-recovery';
function setRecoveryCookie(response,verifier='') {
  response.headers.append('Set-Cookie',recoveryCookie+'='+verifier+'; Path=/; Max-Age='+(verifier?900:0)+'; Secure; HttpOnly; SameSite=Lax');
  return response;
}
function withAuthCookie(data, token='', seconds=0) {
  const response=json(data);
  response.headers.set('Set-Cookie',sessionCookie+'='+token+'; Path=/; Max-Age='+seconds+'; Secure; HttpOnly; SameSite=Lax');
  return response;
}
async function supabaseAuth(env,path,{body,token,method=body?'POST':'GET'}={}) {
  const response=await fetch(env.SUPABASE_URL.replace(/\/$/,'')+'/auth/v1/'+path,{
    method,headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body?JSON.stringify(body):undefined
  });
  return {status:response.status,data:await response.json().catch(()=>null)};
}
async function verifiedEmailUser(env,token) {
  if (!token || !passwordLoginReady(env)) return null;
  const result=await supabaseAuth(env,'user',{token});
  const user=result.data;
  return result.status===200 && user?.id && user?.email && user?.email_confirmed_at ? user : null;
}
async function emailAccount(db,user,create) {
  const linked=await db.prepare('SELECT account_id FROM email_identities WHERE provider_id=?').bind(user.id).first();
  if(linked) return linked.account_id;
  const id='supabase:'+user.id;
  if(create) await db.prepare("INSERT INTO accounts (id,email) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE lower(email)=lower(?)) AND NOT EXISTS (SELECT 1 FROM email_identities WHERE provider_id=?) ON CONFLICT(id) DO NOTHING").bind(id,user.email,user.email,user.id).run();
  if(create) {
    const fresh=await db.prepare('SELECT account_id FROM email_identities WHERE provider_id=?').bind(user.id).first();
    return fresh?.account_id??id;
  }
  return id;
}
const emailLinkCookie='__Host-tavernaculo-email-link';
const linkLifetime=900;
function withEmailLinkCookie(data,id='',status=200) {
  const response=json(data,status);
  response.headers.set('Set-Cookie',emailLinkCookie+'='+id+'; Path=/; Max-Age='+(id?linkLifetime:0)+'; Secure; HttpOnly; SameSite=Lax');
  return response;
}
function base64URL(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function startEmailLink(request,env,email) {
  const actor=await account(request,env,true);
  requireValue(actor?.login==='chatgpt','Entre com ChatGPT para vincular o acesso.',401);
  const db=env.DB;
  const linked=await db.prepare('SELECT provider_id FROM email_identities WHERE account_id=?').bind(actor.id).first();
  requireValue(!linked,'Esta conta já tem um acesso por e-mail vinculado.',409);
  const now=Date.now();
  const verifier=base64URL(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=base64URL(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  const id=crypto.randomUUID();
  await db.prepare('DELETE FROM email_link_requests WHERE expires_at<=?').bind(now).run();
  const saved=await db.prepare(`INSERT INTO email_link_requests (id,account_id,email,verifier,expires_at) VALUES (?,?,?,?,?)
    ON CONFLICT(account_id) DO UPDATE SET id=excluded.id,email=excluded.email,verifier=excluded.verifier,expires_at=excluded.expires_at
    WHERE email_link_requests.expires_at<=?`)
    .bind(id,actor.id,email,verifier,now+linkLifetime*1000,now+(linkLifetime-60)*1000).run();
  requireValue(saved.meta.changes===1,'Aguarde um minuto antes de pedir outro link.',429);
  const callback=new URL('/minha-conta',request.url).href;
  let result;
  try {
    result=await supabaseAuth(env,'otp?redirect_to='+encodeURIComponent(callback),{
      body:{email,create_user:false,code_challenge:challenge,code_challenge_method:'s256'}
    });
  } catch {
    await db.prepare('DELETE FROM email_link_requests WHERE id=?').bind(id).run();
    return withEmailLinkCookie({error:'O envio do link está temporariamente indisponível.'},'',503);
  }
  if(result.status>=400){
    await db.prepare('DELETE FROM email_link_requests WHERE id=?').bind(id).run();
    if(result.status===429) return withEmailLinkCookie({error:'Aguarde antes de pedir outro link.'},'',429);
    if(result.status>=500) return withEmailLinkCookie({error:'O envio do link está temporariamente indisponível.'},'',503);
    return withEmailLinkCookie({error:'Crie o acesso por e-mail, confirme o cadastro e tente novamente.'},'',400);
  }
  return withEmailLinkCookie({ok:true},id);
}
async function finishEmailLink(request,env,value) {
  const actor=await account(request,env);
  requireValue(actor?.login==='chatgpt','Abra o link no navegador em que você entrou com ChatGPT.',401);
  const id=(request.headers.get('Cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(emailLinkCookie+'='))?.slice(emailLinkCookie.length+1);
  const code=clean(value.code,180);
  requireValue(id&&code,'O pedido de vínculo expirou. Solicite outro link.',400);
  const db=env.DB;
  const pending=await db.prepare('DELETE FROM email_link_requests WHERE id=? AND account_id=? AND expires_at>? RETURNING email,verifier')
    .bind(id,actor.id,Date.now()).first();
  requireValue(pending,'O pedido de vínculo expirou ou pertence a outra conta. Solicite outro link.',400);
  const result=await supabaseAuth(env,'token?grant_type=pkce',{body:{auth_code:code,code_verifier:pending.verifier}});
  const verified=result.status===200?await verifiedEmailUser(env,result.data?.access_token):null;
  if(!verified || verified.email.toLowerCase()!==pending.email) return withEmailLinkCookie({error:'O link é inválido ou expirou. Solicite outro.'},'',400);
  await db.prepare(`INSERT INTO email_identities (provider_id,account_id)
    SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE id=?)
    AND NOT EXISTS (SELECT 1 FROM account_restrictions WHERE account_id=? AND (expires_at IS NULL OR expires_at>?))
    ON CONFLICT DO NOTHING`)
    .bind(verified.id,actor.id,'supabase:'+verified.id,actor.id,Date.now()).run();
  const linked=await db.prepare('SELECT account_id FROM email_identities WHERE provider_id=?').bind(verified.id).first();
  if(linked?.account_id!==actor.id) return withEmailLinkCookie({error:'Este acesso já pertence a outro cadastro ou sua conta já tem um e-mail vinculado.'},'',409);
  return withEmailLinkCookie({ok:true});
}
async function emailAuthAPI(request,env,path,method) {
  requireValue(method==='POST','Método indisponível.',405);
  const action=path.slice('/api/email-auth/'.length);
  const data=await readBody(request);
  if(action==='logout') {
    const response=withAuthCookie({ok:true});
    response.headers.append('Set-Cookie',emailLinkCookie+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax');
    return response;
  }
  requireValue(passwordLoginReady(env),'O acesso por e-mail ainda está em preparação.',503);
  if(action==='link-complete') return finishEmailLink(request,env,data);
  const email=clean(data.email,254).toLowerCase();
  requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Informe um endereço de e-mail válido.');
  if(action==='link-request') return startEmailLink(request,env,email);
  const password=typeof data.password==='string'?data.password:'';
  const origin=new URL(request.url).origin;
  if(action==='signup' || action==='recover') {
    const signup=action==='signup';
    if(signup) requireValue(password.length>=10&&password.length<=128,'Use uma senha de 10 a 128 caracteres.');
    const callback=new URL('/minha-conta',origin);
    const verifier=signup?'':base64URL(crypto.getRandomValues(new Uint8Array(32)));
    const body=signup?{email,password}:{email};
    if(verifier) {
      callback.searchParams.set('recuperar','1');
      body.code_challenge=base64URL(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
      body.code_challenge_method='s256';
    }
    const result=await supabaseAuth(env,action+'?redirect_to='+encodeURIComponent(callback.href),{body});
    requireValue(result.status!==429,'Aguarde antes de solicitar outro e-mail.',429);
    requireValue(result.status<500,'O envio de e-mail está temporariamente indisponível.',503);
    const response=json({ok:true});
    return verifier?setRecoveryCookie(response,verifier):response;
  }
  if(action==='reset' || action==='reset-link') {
    requireValue(password.length>=10&&password.length<=128,'Use uma senha de 10 a 128 caracteres.');
    let result;
    if(action==='reset-link') {
      const verifier=readCookie(request,recoveryCookie);
      const code=clean(data.code,180);
      requireValue(verifier&&code,'Abra o link no mesmo navegador em que solicitou a recuperação ou peça um novo link.');
      result=await supabaseAuth(env,'token?grant_type=pkce',{body:{auth_code:code,code_verifier:verifier}});
      requireValue(result.status===200&&result.data?.user?.email?.toLowerCase()===email,'O link expirou ou o e-mail não corresponde. Solicite um novo link.');
    } else {
      requireValue(/^\d{6,10}$/.test(data.code),'Informe o código recebido.');
      result=await supabaseAuth(env,'verify',{body:{email,token:data.code,type:'recovery'}});
    }
    requireValue(result.status===200&&result.data?.access_token,'O código é inválido ou expirou.',400);
    const updated=await supabaseAuth(env,'user',{method:'PUT',token:result.data.access_token,body:{password}});
    requireValue(updated.status===200,updated.data?.code==='same_password'?'Escolha uma senha diferente e solicite um novo link.':'Não foi possível salvar a senha. Solicite outro link ou código.',400);
    return setRecoveryCookie(withAuthCookie({ok:true}));
  }
  requireValue(action==='login','Página não encontrada.',404);
  requireValue(password.length>0&&password.length<=128,'Informe sua senha.');
  const result=await supabaseAuth(env,'token?grant_type=password',{body:{email,password}});
  requireValue(result.status!==429,'Aguarde antes de tentar entrar novamente.',429);
  const token=result.data?.access_token;
  const verified=result.status===200 && token ? await verifiedEmailUser(env,token) : null;
  requireValue(result.status<500,'O login por e-mail está temporariamente indisponível.',503);
  requireValue(verified,'E-mail ou senha inválidos. Use “Esqueci minha senha” para redefinir o acesso.',401);
  const id=await emailAccount(env.DB,verified,true);
  const row=await env.DB.prepare('SELECT id FROM accounts WHERE id=?').bind(id).first();
  requireValue(row,'Já existe um cadastro com esse e-mail. Entre com ChatGPT e vincule em Minha conta.',409);
  await requireAccountAccess(env.DB,id);
  return withAuthCookie({ok:true},token,Math.min(3600,Math.max(1,Number(result.data.expires_in)||3600)));
}
async function requireAccountAccess(db,id) {
  const restriction=await db.prepare('SELECT kind,expires_at FROM account_restrictions WHERE account_id=? AND (expires_at IS NULL OR expires_at>?)').bind(id,Date.now()).first();
  if(!restriction) return;
  const label=restriction.kind==='banned'?'banida':'bloqueada';
  const until=restriction.expires_at===null?'':(' até '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(restriction.expires_at)));
  requireValue(false,'Sua conta está '+label+until+'. Entre em contato com o Tavernáculo.',403);
}
async function account(request, env, create = false) {
  const db=env.DB;
  const id = clean(request.headers.get('oai-authenticated-user-id'), 250);
  const email = clean(request.headers.get('oai-authenticated-user-email'), 300);
  if (!id || !email) {
    const verified=await verifiedEmailUser(env,authCookie(request));
    if(!verified) return null;
    const storeId=await emailAccount(db,verified,false);
    const user=await db.prepare('SELECT id,email,role,profile FROM accounts WHERE id=?').bind(storeId).first();
    if(!user) return null;
    await requireAccountAccess(db,storeId);
    return {...user,profile:JSON.parse(user.profile),login:'email'};
  }
  let user = await db.prepare('SELECT id,email,role,profile FROM accounts WHERE id=?').bind(id).first();
  if (!user && create && env.TAVERN_MAINTENANCE!=='1') {
    let name = request.headers.get('oai-authenticated-user-full-name') || '';
    if (request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
      try { name = decodeURIComponent(name); } catch { name = ''; }
    }
    await db.prepare('INSERT INTO accounts (id,email,profile) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(id,email,JSON.stringify({name:clean(name,120)})).run();
    user = await db.prepare('SELECT id,email,role,profile FROM accounts WHERE id=?').bind(id).first();
  }
  if (!user) return null;
  await requireAccountAccess(db,id);
  if (user.email !== email && env.TAVERN_MAINTENANCE!=='1') await db.prepare('UPDATE accounts SET email=? WHERE id=?').bind(email,id).run();
  return {...user,email,profile:JSON.parse(user.profile),login:'chatgpt'};
}
function orderView(row) {
  return {...JSON.parse(row.data),id:row.id,status:row.status,createdAt:row.created_at};
}
async function accountAPI(request, env, path, method) {
  const db = env.DB;
  const user = await account(request,env,true);
  if (!user && path === '/api/account' && method === 'GET') return json({user:null,emailLogin:passwordLoginReady(env)});
  requireValue(user,'Entre na sua conta para continuar.',401);
  if (path === '/api/account' && method === 'GET') {
    if (new URL(request.url).searchParams.get('summary')==='1') return json({user:{id:user.id,profile:user.profile}});
    const {results} = await db.prepare('SELECT id,data,status,created_at FROM orders WHERE account_id=? ORDER BY created_at DESC LIMIT 100').bind(user.id).all();
    const firstAdmin = !await db.prepare("SELECT id FROM accounts WHERE role='admin' LIMIT 1").first();
    const linked=user.login==='chatgpt' && passwordLoginReady(env) && Boolean(await db.prepare('SELECT provider_id FROM email_identities WHERE account_id=?').bind(user.id).first());
    return json({emailLogin:passwordLoginReady(env),onlinePayment:infinitePayEnabled(env),contact:(await config(db)).contact,linked,user:{id:user.id,email:user.email,role:user.role,profile:user.profile,login:user.login},orders:results.map(orderView),statuses,firstAdmin:firstAdmin && Boolean(env.TAVERN_ADMIN_KEY)});
  }
  requireValue(method === 'PUT','Método indisponível.',405);
  const value = await readBody(request);
  if (path === '/api/account/profile') {
    const profile = {
      name:clean(value.name,120),
      phone:clean(value.phone,30).replace(/\D/g,''),
      cep:clean(value.cep,20).replace(/\D/g,''),
      address:clean(value.address,400)
    };
    requireValue(profile.name.length>=2,'Informe seu nome.');
    requireValue(!profile.phone || /^\d{10,13}$/.test(profile.phone),'Informe um telefone com DDD.');
    requireValue(!profile.cep || /^\d{8}$/.test(profile.cep),'Informe um CEP válido.');
    await db.prepare('UPDATE accounts SET profile=? WHERE id=?').bind(JSON.stringify(profile),user.id).run();
    return json({ok:true,profile});
  }
  if (path === '/api/account/bootstrap') {
    requireValue(await matchesBootstrapKey(value.key,env),'Chave inicial inválida.',403);
    const changed = await db.prepare("UPDATE accounts SET role='admin' WHERE id=? AND NOT EXISTS (SELECT 1 FROM accounts WHERE role='admin')").bind(user.id).run();
    requireValue(changed.meta.changes===1,'A administração inicial já foi ativada.',409);
    return json({ok:true});
  }
  return json({error:'Página não encontrada.'},404);
}
function couponCode(value) {
  const code = clean(value,100).toUpperCase();
  requireValue(/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(code),'Use de 2 a 30 letras, números, hífens ou sublinhados no cupom.');
  return code;
}
async function orderItems(db, requested) {
  requireValue(Array.isArray(requested) && requested.length>0 && requested.length<=30,'Revise os itens da sacola.');
  const current = new Map((await products(db)).map(p=>[p.id,p]));
  const seen = new Set();
  return requested.map(entry=>{
    const {id,quantity}=entry??{};
    const item = current.get(id);
    requireValue(item?.inStock!==false,'Um produto da sacola está fora de estoque. Remova-o para continuar.',409);
    requireValue(item?.active && item.price!==null && Number.isInteger(quantity) && quantity>=1 && quantity<=30 && !seen.has(id),'Um item da sacola está indisponível ou tem quantidade inválida.');
    seen.add(id);
    return {id,name:item.name,quantity,price:item.promo??item.price};
  });
}
const subtotalOf = items => items.reduce((sum,item)=>sum+item.price*item.quantity,0);
async function discountFor(db, value, subtotal) {
  if (!clean(value)) return null;
  const code = couponCode(value);
  const coupon = await db.prepare('SELECT kind,amount FROM coupons WHERE code=? AND active=1').bind(code).first();
  requireValue(coupon,'Cupom inválido ou inativo.');
  const calculated = coupon.kind === 'fixed' ? coupon.amount : Math.round(subtotal*coupon.amount/10000);
  return {code,amount:Math.min(subtotal,calculated)};
}
const catalogFormat = 'tavernaculo-catalog';
const importLimit = 750000;

function downloadJSON(kind, data) {
  const now = new Date();
  const response = json({format:'tavernaculo-'+kind,version:1,exportedAt:now.toISOString(),...data});
  response.headers.set('Content-Disposition','attachment; filename="tavernaculo-'+kind+'-'+now.toISOString().slice(0,10)+'.json"');
  return response;
}
function productRecord(id, value, existing) {
  for(const name of ['inStock','seasonal','illustrative']) requireValue(value[name]===undefined || typeof value[name]==='boolean','Use true ou false no campo '+name+'.');
  const product={...existing,id,name:clean(value.name,100),brand:value.brand,category:value.category,style:clean(value.style,150),description:clean(value.description,3000),profile:clean(value.profile,100),pairings:list(value.pairings),photos:list(value.photos,8,1200).map(imageURL),artwork:value.artwork===true,price:value.price===null?null:cents(value.price),promo:value.promo===null?null:cents(value.promo),active:value.active===true,inStock:value.inStock??existing?.inStock??true,seasonal:value.seasonal??existing?.seasonal??false,illustrative:value.illustrative??existing?.illustrative??false};
  requireValue(product.name && product.description && brands.includes(product.brand) && categories.includes(product.category),'Preencha nome, marca, categoria e descrição.');
  requireValue(product.promo===null || product.price!==null && product.promo<product.price,'O preço promocional precisa ser menor que o preço normal.');
  if (value.ebc !== undefined) {
    requireValue(value.ebc === null || Number.isFinite(value.ebc) && value.ebc >= 0 && value.ebc <= 1000, 'Informe um EBC entre 0 e 1000.');
    product.ebc = value.ebc;
  }
  if (product.category !== 'Cervejas') delete product.ebc;
  if (value.sensory!==undefined) product.sensory=list(value.sensory);
  if (value.specs!==undefined) {
    requireValue(Array.isArray(value.specs) && value.specs.length<=20,'Ficha técnica inválida.');
    product.specs=value.specs.map(spec=>{
      const label=clean(spec?.label,40);
      const val=clean(spec?.val,100);
      requireValue(label && val,'Cada dado técnico precisa de nome e valor.');
      return {label,val};
    });
  }
  return product;
}
function productKey(brand,name) {
  return JSON.stringify([brand,name.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').replace(/\s+/g,' ').trim()]);
}
function importProduct(entry, current, id) {
  const value={photos:[],pairings:[],price:null,promo:null,active:true,...current,...entry};
  for (const name of ['active','artwork']) {
    requireValue(value[name]===undefined || typeof value[name]==='boolean','Use true ou false no campo '+name+'.');
  }
  return productRecord(id,value,current);
}
async function importCatalog(request, db) {
  const {file, confirmation}=(await readBody(request,importLimit))??{};
  requireValue(file?.format===catalogFormat && file.version===1 && Array.isArray(file.products) && file.products.length>0 && file.products.length<=500,'Use um catálogo JSON exportado pelo Tavernáculo, com até 500 produtos por arquivo.');
  const current=await products(db,true);
  const byId=new Map(current.map(p=>[p.id,p]));
  const byName=new Map();
  for (const product of current) {
    const key=productKey(product.brand,product.name);
    if (!byName.has(key)) byName.set(key,[]);
    byName.get(key).push(product);
  }
  const plan=[];
  const ids=new Set();
  const names=new Set();
  for (const [index,entry] of file.products.entries()) {
    try {
      requireValue(entry && typeof entry==='object' && !Array.isArray(entry),'Produto inválido.');
      const incomingId=entry.id??'';
      requireValue(typeof incomingId==='string' && (!incomingId || /^[A-Za-z0-9_-]{1,60}$/.test(incomingId)),'Identificador inválido.');
      const match=byId.get(incomingId);
      const name=clean(entry.name??match?.name,100);
      const brand=entry.brand??match?.brand;
      const key=productKey(brand,name);
      const named=byName.get(key)??[];
      requireValue(match?!named.some(p=>p.id!==match.id):named.length<=1,'Há mais de um registro possível para esta marca e nome. Confira o identificador.');
      const existing=match??named[0];
      requireValue(!existing?.deleted,'Restaure este produto na lixeira antes de importá-lo.',409);
      const id=existing?.id||incomingId;
      requireValue(!names.has(key) && (!id||!ids.has(id)),'Produto repetido no arquivo.');
      names.add(key);
      if(id) ids.add(id);
      const product=importProduct(entry,existing,id);
      const same=existing && Object.keys(product).every(field=>{
        if(field==='artwork') return product.artwork===(existing.artwork===true);
        if(field==='specs'){
          const previous=existing.specs??[];
          return product.specs.length===previous.length && product.specs.every((spec,index)=>
            spec.label===previous[index].label && spec.val===previous[index].val);
        }
        return JSON.stringify(product[field])===JSON.stringify(existing[field]);
      });
      const action=!existing?'create':same?'same':'update';
      plan.push({product,existing,action});
    } catch(error) {
      if(error.status) requireValue(false,'Item '+(index+1)+': '+error.message,error.status);
      throw error;
    }
  }
  const tally={create:0,update:0,same:0};
  for(const item of plan) tally[item.action]++;
  const bytes=new TextEncoder().encode(JSON.stringify(plan));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const token=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  const preview=plan.map(({product,action})=>({name:product.name,brand:product.brand,action}));
  if(!confirmation) return json({tally,preview,confirmation:token});
  requireValue(confirmation===token,'O catálogo mudou desde a análise. Revise o arquivo novamente.',409);
  const changes=await Promise.all(plan.filter(item=>item.action!=='same').map(async ({product})=>{
    if(product.id) return product;
    const key=new TextEncoder().encode(productKey(product.brand,product.name));
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',key));
    const suffix=Array.from(hash.slice(0,16),byte=>byte.toString(16).padStart(2,'0')).join('');
    return {...product,id:'sku-'+suffix};
  }));
  if(changes.length) {
    await db.prepare("INSERT INTO products (id,data) SELECT json_extract(value,'$.id'), value FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE COALESCE(json_extract(products.data,'$.deleted'),0)=0")
      .bind(JSON.stringify(changes)).run();
  }
  return json({ok:true,tally});
}
const orderedProductIds = `
  SELECT DISTINCT json_extract(item.value,'$.id') AS id
  FROM orders JOIN json_each(orders.data,'$.items') AS item
  WHERE json_type(item.value,'$.id')='text'
`;
async function productRemoval(db,id,restore) {
  const product=(await products(db,true)).find(item=>item.id===id);
  requireValue(product,'Produto não encontrado.',404);
  if(restore){
    const result=await db.prepare("UPDATE products SET data=json_remove(data,'$.deleted') WHERE id=? AND json_extract(data,'$.deleted')=1").bind(id).run();
    requireValue(result.meta.changes===1,'O produto já foi restaurado.',409);
    return;
  }
  requireValue(!product.deleted,'O produto já está na lixeira.',409);
  // The same database write that marks the item also checks order references.
  const result=await db.prepare(`
    INSERT INTO products (id,data)
    SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM (${orderedProductIds}) WHERE id=?)
    ON CONFLICT(id) DO UPDATE SET data=json_set(products.data,'$.deleted',json('true'))
  `).bind(id,JSON.stringify({...product,deleted:true}),id).run();
  requireValue(result.meta.changes===1,'Este produto tem pedidos vinculados. Você pode ocultá-lo do catálogo.',409);
}
async function admin(request, env, path, method) {
  const db = env.DB;
  const user = await account(request,env);
  requireValue(user,'Entre na sua conta para abrir a administração.',401);
  requireValue(user.role !== 'cliente','Sua conta não tem acesso à administração.',403);
  const isAdmin = user.role === 'admin';
  const logistics = {...logisticsDefaults,...await readSetting(db,'logistics_access')};
  const permissions = isAdmin ? Object.fromEntries(scopes.map(scope=>[scope,'edit'])) : logistics;
  const allowedTransitions = isAdmin ? transitions : {paid:['preparing'],preparing:['ready'],ready:['completed']};
  if(path==='/api/admin/developer/files'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    return manageDeveloperFile(request,db,user,method);
  }
  if(path==='/api/admin/developer/pages' && method==='GET'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    const params=new URL(request.url).searchParams;
    const page=Number(params.get('page')??1);
    requireValue(Number.isSafeInteger(page)&&page>=1&&page<=2147483647,'Página inválida.');
    const status=params.get('status')||'';
    requireValue(['','draft','published'].includes(status),'Situação inválida.');
    return json(await paymentRecord(env,'list',{page,status,q:clean(params.get('q'),120)},'tavernaculo_developer_pages'));
  }
  if(path==='/api/admin/developer/page'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    return manageEditablePage(request,db,user,method);
  }
  if(path==='/api/admin/order-email/history' && method==='GET'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    const params=new URL(request.url).searchParams;
    const page=Number(params.get('page')??1);
    requireValue(Number.isSafeInteger(page)&&page>=1&&page<=2147483647,'Página inválida.');
    const filters={page,event:clean(params.get('event'),32),status:clean(params.get('status'),16),
      order:clean(params.get('order'),60),from:params.get('from')||'',to:params.get('to')||''};
    requireValue(['','order-received','payment-confirmed'].includes(filters.event),'Evento inválido.');
    requireValue(['','accepted','failed','retry','pending'].includes(filters.status),'Situação inválida.');
    for(const day of [filters.from,filters.to]){
      if(!day) continue;
      const date=new Date(day+'T00:00:00Z');
      requireValue(/^20\d{2}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day,'Informe uma data válida.');
    }
    requireValue(!filters.from||!filters.to||filters.from<=filters.to,'A data inicial deve anteceder a final.');
    return json(await paymentRecord(env,'list',filters,'tavernaculo_order_email_history'));
  }
  if(path==='/api/admin/order-email'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    return adminOrderEmail(request,env,user,method);
  }
  if(path==='/api/admin/payments'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    if(method==='GET'){
      const params=new URL(request.url).searchParams;
      const filter=params.get('filter')||'all';
      const page=Number(params.get('page')||1);
      requireValue(['all','review','paid','pending','expired','unlinked','test'].includes(filter) &&
        Number.isSafeInteger(page) && page>=1 && page<=100000,'Filtro de pagamentos inválido.');
      return json(await paymentRecord(env,'list',{actor:user.id,filter,page,search:clean(params.get('search'),150)},'tavernaculo_admin_payments'));
    }
    requireValue(method==='PUT','Método indisponível.',405);
    const {id,action,note}=await readBody(request);
    requireValue(typeof id==='string' && orderIdentifier.test(id) &&
      ['test','sale','reviewed','reopened'].includes(action),'Ação de pagamentos inválida.');
    const reason=clean(note,500);
    requireValue(action!=='reviewed'||reason,'Descreva a conferência no provedor.');
    return json(await paymentRecord(env,action,{actor:user.id,id,note:reason},'tavernaculo_admin_payments'));
  }
  if(path==='/api/admin/finance' || path==='/api/admin/finance/entry' || path==='/api/admin/finance/void'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    if(path==='/api/admin/finance' && method==='GET'){
      const month=new URL(request.url).searchParams.get('month')||'';
      requireValue(/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month),'Informe um mês válido.');
      const from=month+'-01';
      const next=new Date(from+'T00:00:00Z');
      next.setUTCMonth(next.getUTCMonth()+1);
      const to=next.toISOString().slice(0,10);
      const [receipts,entries,pending,legacy]=await db.batch([
        db.prepare("SELECT COUNT(*) AS quantity, COALESCE(SUM(gross),0) AS gross, COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(freight),0) AS freight, COALESCE(SUM(received),0) AS received, COALESCE(SUM(cost),0) AS cost, COUNT(*) FILTER (WHERE NOT cost_complete) AS incomplete FROM receipts WHERE received_at >= (?::date::timestamp AT TIME ZONE 'America/Sao_Paulo') AND received_at < (?::date::timestamp AT TIME ZONE 'America/Sao_Paulo')").bind(from,to),
        db.prepare('SELECT id, category, day, amount, description, voided_at FROM finance_entries WHERE day>=? AND day<? ORDER BY day DESC, created_at DESC').bind(from,to),
        db.prepare("SELECT COUNT(*) AS quantity, COALESCE(SUM((data->>'total')::integer),0) AS amount FROM orders WHERE status='pending' AND NOT EXISTS (SELECT 1 FROM stock_reservations WHERE order_id=orders.id AND expires_at<=now())"),
        db.prepare("SELECT COUNT(*) AS quantity FROM orders WHERE status IN ('paid','preparing','ready','completed') AND NOT EXISTS (SELECT 1 FROM receipts WHERE order_id=orders.id)")
      ]);
      return json({receipts:receipts.results[0],entries:entries.results,pending:pending.results[0],legacy:legacy.results[0]});
    }
    requireValue(method==='PUT' && path!=='/api/admin/finance','Método indisponível.',405);
    const value=await readBody(request);
    const {id}=value;
    requireValue(typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id),'Lançamento inválido.');
    if(path==='/api/admin/finance/void'){
      await db.prepare('UPDATE finance_entries SET voided_at=now(), voided_by=? WHERE id=? AND voided_at IS NULL').bind(user.id,id).run();
    } else {
      requireValue(['fee','expense','tax','refund'].includes(value.category),'Categoria inválida.');
      const day=clean(value.day,10);
      const date=new Date(day+'T00:00:00Z');
      requireValue(/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day,'Informe uma data válida.');
      const amount=cents(value.amount);
      const description=clean(value.description,200);
      requireValue(amount>0&&description,'Informe valor e descrição.');
      await db.prepare('INSERT INTO finance_entries (id, category, day, amount, description, author_id) VALUES (?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING').bind(id,value.category,day,amount,description,user.id).run();
    }
    return json({ok:true});
  }
  if(path==='/api/admin/inventory' || path==='/api/admin/inventory/movement'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    if(path==='/api/admin/inventory' && method==='GET'){
      const params=new URL(request.url).searchParams;
      const grid=params.get('grid');
      requireValue(['balances','movements'].includes(grid),'Selecione uma consulta de estoque.');
      const page=Number(params.get('page')??1);
      requireValue(Number.isSafeInteger(page)&&page>=1&&page<=2147483647,'Página inválida.');
      const filters={page,search:clean(params.get('search'),120),status:params.get('status')||'',kind:params.get('kind')||'',
        from:params.get('from')||'',to:params.get('to')||''};
      requireValue(['','available','unavailable','reserved'].includes(filters.status),'Disponibilidade inválida.');
      requireValue(['','entry','loss','adjustment','return','sale'].includes(filters.kind),'Tipo de movimento inválido.');
      for(const day of [filters.from,filters.to]){
        if(!day) continue;
        const date=new Date(day+'T00:00:00Z');
        requireValue(/^20\d{2}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day,
          'Informe uma data válida.');
      }
      requireValue(!filters.from||!filters.to||filters.from<=filters.to,'A data inicial deve anteceder a final.');
      return json(await paymentRecord(env,grid,filters,'tavernaculo_inventory_grid'));
    }
    requireValue(path==='/api/admin/inventory/movement' && method==='PUT','Método indisponível.',405);
    const {id,productId,kind,quantity,unitCost,reason}=await readBody(request);
    requireValue(typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id),'Movimento inválido.');
    requireValue((await products(db)).some(product=>product.id===productId),'Produto não encontrado.',404);
    requireValue(['entry','loss','adjustment','return'].includes(kind),'Tipo de movimento inválido.');
    requireValue(Number.isSafeInteger(quantity)&&Math.abs(quantity)<=100000&&
      (kind==='adjustment'||(kind==='loss'?quantity<0:quantity>0)),'Informe uma quantidade válida.');
    if(unitCost!==null) requireValue(quantity>0&&kind!=='return','Custo permitido apenas em entradas ou ajustes positivos.');
    const cost=unitCost===null?null:cents(unitCost);
    const note=clean(reason,200);
    requireValue(note,'Informe o motivo do movimento.');
    await db.batch([
      db.prepare('INSERT INTO inventory (product_id) VALUES (?) ON CONFLICT(product_id) DO NOTHING').bind(productId),
      db.prepare('INSERT INTO stock_movements (id,product_id,actor_id,kind,quantity,unit_cost,reason) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM stock_movements WHERE id=?)').bind(id,productId,user.id,kind,quantity,cost,note,id)
    ]);
    return json({ok:true});
  }
  if (path === '/api/admin/backup' || path === '/api/admin/catalog-file') {
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    if(method==='GET') {
      if(path==='/api/admin/backup'){
        const tables=await paymentRecord(env,'export',{},'tavernaculo_relational_backup');
        return downloadJSON('backup',{version:3,tables,baseCatalog:catalog});
      }
      return downloadJSON('catalog',{products:await products(db)});
    }
    if(method==='PUT' && path==='/api/admin/catalog-file') return importCatalog(request,db);
    return json({error:'Método indisponível.'},405);
  }
  if(path==='/api/admin/products' && method==='GET'){
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    const params=new URL(request.url).searchParams;
    const id=clean(params.get('id'),60);
    if(id){
      const product=await paymentRecord(env,'detail',{id},'tavernaculo_admin_products');
      requireValue(product&&!product.deleted,'Produto indisponível.',404);
      return json(product);
    }
    const page=Number(params.get('page')??1);
    requireValue(Number.isSafeInteger(page)&&page>=1&&page<=2147483647,'Página inválida.');
    return json(await paymentRecord(env,'list',{page,q:clean(params.get('q'),120),status:clean(params.get('status'),20),
      brand:clean(params.get('brand'),60),category:clean(params.get('category'),60)},'tavernaculo_admin_products'));
  }
  if(path==='/api/admin/orders' && method==='GET'){
    const params=new URL(request.url).searchParams;
    const status=params.get('status')||'';
    requireValue(!status||Object.hasOwn(statuses,status),'Status inválido.');
    const query=clean(params.get('q'),160).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
    const words=query.split(/\s+/).filter(Boolean).slice(0,10);
    const page=Math.min(100000,Math.max(1,Number.parseInt(params.get('page'),10)||1));
    const term="id || ' ' || COALESCE(json_extract(data,'$.name'),'') || ' ' || COALESCE(json_extract(data,'$.phone'),'')";
    const accents=[['áàâãä','a'],['éèêë','e'],['íìîï','i'],['óòôõö','o'],['úùûü','u'],['ç','c']];
    let search=term;
    for(const [chars,plain] of accents) for(const char of chars+chars.toUpperCase()) search="replace("+search+",'"+char+"','"+plain+"')";
    search='lower('+search+')';
    const conditions=[...(status?['status=?']:[]),...words.map(()=>"instr("+search+",?)>0")];
    const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
    const args=[...(status?[status]:[]),...words];
    const total=(await db.prepare('SELECT COUNT(*) AS total FROM orders'+where).bind(...args).first()).total;
    const size=12;
    const current=Math.min(page,Math.max(1,Math.ceil(total/size)));
    const {results}=await db.prepare('SELECT id,status,created_at,data FROM orders'+where+' ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?')
      .bind(...args,size,(current-1)*size).all();
    const queues = await db.prepare("SELECT status, COUNT(*) AS quantity FROM orders WHERE status IN ('pending','paid','preparing','ready') GROUP BY status").all();
    return json({orders:results.map(orderView),total,page:current,size,counts:Object.fromEntries(queues.results.map(row=>[row.status,row.quantity]))});
  }
  if (path === '/api/admin' && method === 'GET') {
    const allSettings = await config(db);
    const settings = Object.fromEntries(scopes.filter(scope=>permissions[scope]!=='none').map(scope=>[scope,allSettings[scope]]));
    const data = {role:user.role,settings,permissions,statuses,transitions:allowedTransitions,payments:true,inventory:true};
    if (isAdmin) {
      const [items,users,coupons] = await Promise.all([
        paymentRecord(env,'options',{},'tavernaculo_admin_products'),
        db.prepare(`SELECT a.id,a.email,a.role,json_extract(a.profile,'$.name') AS name,json_extract(a.profile,'$.phone') AS phone,
          r.kind AS restriction,r.expires_at AS restrictionUntil,r.reason AS restrictionReason
          FROM accounts a LEFT JOIN account_restrictions r ON r.account_id=a.id AND (r.expires_at IS NULL OR r.expires_at>?) ORDER BY a.email`).bind(Date.now()).all(),
        db.prepare('SELECT code,kind,amount,active FROM coupons ORDER BY code').all()
      ]);
      Object.assign(data,{products:items,users:users.results,coupons:coupons.results,logistics,home:allSettings.home});
    }
    return json(data);
  }
  requireValue(method==='PUT','Método indisponível.',405);
  const value=await readBody(request);
  if (path === '/api/admin/home') {
    requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
    const featured = list(value.featured,4,60);
    const available = new Set((await products(db)).map(product=>product.id));
    requireValue(new Set(featured).size===featured.length && featured.every(id=>available.has(id)),'Selecione até quatro produtos diferentes.');
    await writeSetting(db,'home',{
      title:clean(value.title,100),
      description:clean(value.description,360),
      cta:clean(value.cta,40),
      image:imageURL(value.image),
      featured
    });
    return json({ok:true});
  }
  if (path === '/api/admin/settings') {
    const scope = value.scope;
    requireValue(scopes.includes(scope) && permissions[scope]==='edit','Seu grupo não pode editar esta configuração.',403);
    if (scope === 'backgrounds') {
      const backgrounds=Object.fromEntries(brands.map(brand=>[brand,imageURL(value.backgrounds?.[brand])]));
      await writeSetting(db,scope,backgrounds);
    }
    if (scope === 'delivery') {
      const prefix=clean(value.prefix,8);
      requireValue(!prefix||/^\d{3,8}$/.test(prefix),'Informe um prefixo de CEP de 3 a 8 dígitos.');
      await writeSetting(db,scope,prefix?{prefix,fee:cents(value.fee)}:null);
    }
    if (scope === 'contact') {
      const contact=clean(value.contact,40).replace(/\D/g,'');
      requireValue(!contact || /^55\d{10,11}$/.test(contact),'Use o WhatsApp com 55, DDD e número.');
      await writeSetting(db,scope,contact);
    }
    return json({ok:true});
  }
  if (path !== '/api/admin/order') requireValue(isAdmin,'Esta ação é exclusiva de administradores.',403);
  if (path === '/api/admin/permissions') {
    requireValue(scopes.every(scope=>accessLevels.includes(value[scope])),'Permissões inválidas.');
    await writeSetting(db,'logistics_access',Object.fromEntries(scopes.map(scope=>[scope,value[scope]])));
    return json({ok:true});
  }
  if(path==='/api/admin/user-restriction'){
    const id=clean(value.id,250);
    requireValue(id && id!==user.id,'Você não pode restringir sua própria conta.',403);
    const target=await db.prepare('SELECT id FROM accounts WHERE id=?').bind(id).first();
    requireValue(target,'Usuário não encontrado.',404);
    if(value.kind==='clear'){
      await db.prepare('DELETE FROM account_restrictions WHERE account_id=?').bind(id).run();
      return json({ok:true});
    }
    requireValue(['blocked','banned'].includes(value.kind),'Tipo de restrição inválido.');
    requireValue(value.hours===null || Number.isSafeInteger(value.hours)&&value.hours>=1&&value.hours<=87600,'Informe a duração em horas ou selecione Permanente.');
    const now=Date.now();
    const expiry=value.hours===null?null:now+value.hours*3600000;
    const changed=await db.prepare(`INSERT INTO account_restrictions (account_id,kind,expires_at,reason,updated_at,updated_by)
      SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM accounts WHERE id=? AND role='admin')
      AND NOT EXISTS (SELECT 1 FROM account_restrictions WHERE account_id=? AND (expires_at IS NULL OR expires_at>?))
      ON CONFLICT(account_id) DO UPDATE SET kind=excluded.kind,expires_at=excluded.expires_at,reason=excluded.reason,updated_at=excluded.updated_at,updated_by=excluded.updated_by`)
      .bind(id,value.kind,expiry,clean(value.reason,500),now,user.id,user.id,user.id,now).run();
    requireValue(changed.meta.changes===1,'Seu acesso administrativo mudou. Atualize o painel.',403);
    return json({ok:true});
  }
  if (path === '/api/admin/user') {
    requireValue(roles.includes(value.role),'Grupo inválido.');
    const result=await db.prepare("UPDATE accounts SET role=? WHERE id=? AND (role!='admin' OR ?='admin' OR EXISTS (SELECT 1 FROM accounts AS other WHERE other.role='admin' AND other.id!=? AND NOT EXISTS (SELECT 1 FROM account_restrictions r WHERE r.account_id=other.id AND (r.expires_at IS NULL OR r.expires_at>?))))")
      .bind(value.role,clean(value.id,250),value.role,clean(value.id,250),Date.now()).run();
    requireValue(result.meta.changes===1,'Não foi possível alterar o acesso. Mantenha pelo menos um administrador.',409);
    return json({ok:true});
  }
  if (path === '/api/admin/coupon') {
    const code=couponCode(value.code);
    requireValue(['fixed','percent'].includes(value.kind),'Tipo de desconto inválido.');
    const amount=cents(value.amount,value.kind==='percent'?10000:99999999);
    requireValue(amount>0,'Informe um desconto maior que zero.');
    const active=value.active===true?1:0;
    if (value.create===true) {
      const result=await db.prepare('INSERT INTO coupons (code,kind,amount,active) VALUES (?,?,?,?) ON CONFLICT(code) DO NOTHING').bind(code,value.kind,amount,active).run();
      requireValue(result.meta.changes===1,'Este código de cupom já existe.',409);
    } else {
      const result=await db.prepare('UPDATE coupons SET kind=?,amount=?,active=? WHERE code=?').bind(value.kind,amount,active,code).run();
      requireValue(result.meta.changes===1,'Cupom não encontrado.',404);
    }
    return json({ok:true});
  }
  if(path==='/api/admin/product-removal'){
    requireValue(typeof value.restore==='boolean','Ação inválida.');
    await productRemoval(db,clean(value.id,60),value.restore);
    return json({ok:true});
  }
  if(path==='/api/admin/product-quick'){
    const id=clean(value.id,60);
    requireValue(typeof value.active==='boolean','Informe a visibilidade do produto.');
    const price=value.price===null?null:cents(value.price);
    const promo=value.promo===null?null:cents(value.promo);
    requireValue(promo===null || price!==null && promo<price,'O preço promocional precisa ser menor que o preço normal.');
    const result=await paymentRecord(env,'quick',{id,price,promo,active:value.active},'tavernaculo_admin_products');
    requireValue(result.ok,'Produto indisponível.',404);
    return json(result);
  }
  if(path==='/api/admin/product') {
    const id=clean(value.id,60)||crypto.randomUUID();
    const existing=await paymentRecord(env,'detail',{id},'tavernaculo_admin_products');
    requireValue(!existing?.deleted,'Restaure o produto antes de editar.',409);
    const product=productRecord(id,value,existing);
    const result=await db.prepare("INSERT INTO products VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE COALESCE(json_extract(products.data,'$.deleted'),0)=0")
      .bind(id,JSON.stringify(product)).run();
    requireValue(result.meta.changes===1,'Restaure o produto antes de editar.',409);
    return json({ok:true});
  }
  if(path==='/api/admin/order'){
    const id=clean(value.id,60);
    const order=await db.prepare('SELECT status FROM orders WHERE id=?').bind(id).first();
    requireValue(order,'Pedido não encontrado.',404);
    requireValue(allowedTransitions[order.status]?.includes(value.status),'Seu grupo não pode fazer esta mudança de status.',403);
    const result=await db.prepare('UPDATE orders SET status=? WHERE id=? AND status=?').bind(value.status,id,order.status).run();
    requireValue(result.meta.changes===1,'O pedido mudou. Atualize o painel.',409);
    return json({ok:true});
  }
  return json({error:'Página não encontrada.'},404);
}
const infinitePayEnabled = env => env.TAVERN_INFINITEPAY_ENABLED==='1' &&
  Boolean(env.TAVERN_INFINITEPAY_HANDLE && env.TAVERN_INFINITEPAY_API_KEY && env.TAVERN_STORE_ORIGIN && env.TAVERN_INFINITEPAY_WEBHOOK_URL);
const orderIdentifier = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function paymentRecord(env,action,payload,rpc='tavernaculo_infinitepay') {
  const key=env.TAVERN_SUPABASE_SERVER_KEY;
  const auth=key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{};
  const response=await fetch(new URL('/rest/v1/rpc/'+rpc,env.SUPABASE_URL),{
    method:'POST',
    headers:{...auth,apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify({action,payload}),
    signal:AbortSignal.timeout(12000)
  });
  if(!response.ok) throw new Error('Falha na consulta ao PostgreSQL.');
  return response.json();
}

const paymentProvider = env => infinitePay({
  handle:env.TAVERN_INFINITEPAY_HANDLE,
  apiKey:env.TAVERN_INFINITEPAY_API_KEY,
  origin:env.TAVERN_STORE_ORIGIN,
  webhookUrl:env.TAVERN_INFINITEPAY_WEBHOOK_URL
});

async function reportCheckoutError(env,payload) {
  const key=env.TAVERN_SUPABASE_SERVER_KEY;
  const auth=key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{};
  try{
    const response=await fetch(new URL('/rest/v1/rpc/tavernaculo_checkout_log',env.SUPABASE_URL),{
      method:'POST',headers:{...auth,apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({payload}),signal:AbortSignal.timeout(3000)
    });
    if(response.ok) return await response.json();
  }catch{}
  console.error('Checkout diagnostics unavailable',payload);
  return null;
}

async function infinitePayStatus(request,env){
  const id=new URL(request.url).searchParams.get('id');
  requireValue(id&&orderIdentifier.test(id),'Pedido inválido.');
  const customer=await account(request,env,false);
  requireValue(customer,'Entre na sua conta para consultar o pedido.',401);
  const payment=await paymentRecord(env,'status',{id,owner:customer.id},'tavernaculo_infinitepay_status');
  requireValue(payment,'Pedido não encontrado.',404);
  const contact=(await config(env.DB)).contact;
  return json({...payment,owner:customer.id,contact,canRetry:Boolean(payment.canRetry&&infinitePayEnabled(env))});
}

async function startInfinitePay(request,env) {
  requireValue(infinitePayEnabled(env),'Pagamento online indisponível.',503);
  const {id}=await readBody(request);
  requireValue(typeof id==='string' && orderIdentifier.test(id),'Pedido inválido.');
  const customer=await account(request,env,false);
  requireValue(customer,'Entre na sua conta para pagar seu pedido.',401);
  let stage='claim';
  try{
    const claim=await paymentRecord(env,'claim',{id,owner:customer.id});
    if(claim.state==='ready') return json({url:claim.url});
    if(claim.state==='busy') return json({error:'O link está sendo preparado. Aguarde alguns segundos e tente novamente.'},409);
    if(claim.state==='expired') return json({error:'Link expirado. Consulte as opções para o mesmo pedido.'},409);
    requireValue(claim.state==='claimed','Pedido indisponível para pagamento online.',409);
    stage='bind';
    await paymentRecord(env,'bind',{id,handle:env.TAVERN_INFINITEPAY_HANDLE.trim().replace(/^[$*]+/,'')},'tavernaculo_infinitepay_notice');
    stage='create_link';
    const url=await paymentProvider(env).createLink({
      orderId:id,totalCents:claim.total,expiresAt:Date.parse(claim.expiresAt)
    });
    stage='save_link';
    const saved=await paymentRecord(env,'link',{id,url});
    if(!saved.url) throw new Error('Link não persistido.');
    return json({url:saved.url});
  }catch(error){
    if(error.status) throw error;
    const code=error.diagnosticCode || (error.name==='TimeoutError'?'timeout':'request_failed');
    const reference=await reportCheckoutError(env,{orderId:id,stage,code,providerStatus:error.providerStatus});
    return json({error:'O pedido segue aguardando pagamento. Tente novamente pelo histórico.'+
      (reference?' Referência: '+reference+'.':'')},502);
  }
}

async function infinitePayWebhook(request,env) {
  requireValue(infinitePayEnabled(env),'Pagamento online indisponível.',503);
  const data=await readBody(request,50000);
  const id=typeof data?.order_nsu==='string'?data.order_nsu:'';
  const transaction=clean(data?.transaction_nsu,150);
  const slug=clean(data?.invoice_slug,150);
  requireValue(orderIdentifier.test(id) && transaction && slug,'Notificação inválida.');
  const payment=await paymentRecord(env,'lookup',{id});
  requireValue(payment.state==='known','Cobrança não reconhecida.',404);
  const result=await paymentProvider(env).checkPayment({
    orderId:id,totalCents:payment.total,slug,transactionId:transaction
  });
  if(!result.paid) return json({ok:false},409);
  const saved=await paymentRecord(env,'confirm',{id,transaction,slug,...result});
  requireValue(saved.state==='applied'||saved.state==='review','Pagamento exige conciliação.',409);
  return json({ok:true});
}

async function api(request, env, path) {
  const db=env.DB;
  const method=request.method;
  if(method!=='GET') {
    requireValue(request.headers.get('Origin')===new URL(request.url).origin, 'Origem inválida.',403);
    requireValue(request.headers.get('Content-Type')?.startsWith('application/json'),'Envie dados em JSON.',415);
  }
  if(path==='/api/payments/infinitepay/status' && method==='GET') return infinitePayStatus(request,env);
  if(path==='/api/payments/infinitepay' && method==='POST') return startInfinitePay(request,env);
  if(path.startsWith('/api/email-auth/')) return emailAuthAPI(request,env,path,method);
  if(path.startsWith('/api/admin')) return admin(request,env,path,method);
  if(path.startsWith('/api/account')) return accountAPI(request,env,path,method);
  if(path==='/api/coupon' && method==='POST') {
    const value=await readBody(request);
    const subtotal=subtotalOf(await orderItems(db,value.items));
    const discount=await discountFor(db,value.code,subtotal);
    requireValue(discount,'Informe o código do cupom.');
    return json({discount,subtotal});
  }
  const settings=await config(db);
  if(path==='/api/catalog' && method==='GET'){
    const visible=(await products(db)).filter(p=>p.active);
    const {results}=await db.prepare('SELECT product_id, available FROM stock_balances').all();
    const availability=new Map(results.map(row=>[row.product_id,row.available]));
    for(const product of visible) if(availability.get(product.id)<=0) product.inStock=false;
    return json({products:visible,backgrounds:settings.backgrounds,home:settings.home,delivery:settings.delivery!==null});
  }
  if(path==='/api/quote' && method==='POST') {
    const value=await readBody(request);
    return json(quote(settings,value.method,clean(value.cep,20).replace(/\D/g,'')));
  }
  if(path==='/api/order' && method==='POST') {
    const value=await readBody(request);
    const id=clean(value.id,36);
    requireValue(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(id),'Identificador inválido.');
    const customer=await account(request,env,true);
    requireValue(customer,'Entre na sua conta para registrar o pedido.',401);
    const owner=customer.id;
    const saved=await db.prepare('SELECT data,account_id FROM orders WHERE id=?').bind(id).first();
    if(saved){
      requireValue(saved.account_id===owner,'Referência de pedido em uso. Atualize a sacola.',409);
      const data=JSON.parse(saved.data);
      return json({id,contact:settings.contact,total:data.total,discount:data.discount,onlinePayment:infinitePayEnabled(env)});
    }
    const name=clean(value.name,120);
    const phone=clean(value.phone,30).replace(/\D/g,'');
    requireValue(name.length>=2 && /^\d{10,13}$/.test(phone),'Informe o nome e um telefone com DDD.');
    requireValue(value.adult===true,'Confirme que você tem 18 anos ou mais.');
    const freight=quote(settings,value.method,clean(value.cep,20).replace(/\D/g,''));
    const address=value.method==='delivery'?clean(value.address,400):'';
    requireValue(value.method!=='delivery'||address.length>=8,'Informe o endereço de entrega.');
    const items=await orderItems(db,value.items);
    const subtotal=subtotalOf(items);
    const discount=await discountFor(db,value.coupon,subtotal);
    requireValue(!discount || value.couponAmount===discount.amount,'O desconto mudou. Aplique o cupom novamente.',409);
    const total=subtotal+freight.fee-(discount?.amount??0);
    const data={name,phone,address,items,freight,subtotal,discount,total};
    await db.prepare(`
      INSERT INTO orders (id,data,account_id)
      SELECT ?,?,?
      WHERE NOT EXISTS (
        SELECT 1 FROM json_each(?) AS requested
        JOIN products AS product ON product.id=requested.value
        WHERE json_extract(product.data,'$.inStock')=0 OR json_extract(product.data,'$.deleted')=1
      )
      AND NOT EXISTS (
        SELECT 1 FROM account_restrictions WHERE account_id=? AND (expires_at IS NULL OR expires_at>?)
      )
      ON CONFLICT(id) DO NOTHING
    `).bind(id,JSON.stringify(data),owner,JSON.stringify(items.map(item=>item.id)),owner,Date.now()).run();
    const persisted=await db.prepare('SELECT data,account_id FROM orders WHERE id=?').bind(id).first();
    if(!persisted && owner) await requireAccountAccess(db,owner);
    requireValue(persisted,'Um produto da sacola está fora de estoque. Remova-o para continuar.',409);
    requireValue(persisted.account_id===owner,'Referência de pedido em uso. Atualize a sacola.',409);
    const confirmed=JSON.parse(persisted.data);
    return json({id,contact:settings.contact,total:confirmed.total,discount:confirmed.discount,onlinePayment:infinitePayEnabled(env)},201);
  }
  return json({error:'Página não encontrada.'},404);
}
const ageCookie = '__Host-tavernaculo-age';
const ageResponseHeaders = {...headers,'Cache-Control':'private, no-store','Vary':'Cookie'};
function ageDecision(request) {
  return (request.headers.get('Cookie') || '').split(';').map(cookie=>cookie.trim())
    .find(cookie=>cookie.startsWith(ageCookie+'='))?.slice(ageCookie.length+1);
}
function ageDestination(value, url) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  const destination = new URL(value,url);
  if (destination.origin!==url.origin || destination.pathname.startsWith('//') || destination.pathname==='/idade' || destination.pathname.startsWith('/api/')) return '/';
  return destination.pathname+destination.search+destination.hash;
}
function htmlAttribute(value) {
  return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function agePage(request, url) {
  const denied = ageDecision(request)==='underage';
  const rawTarget = url.pathname==='/idade' ? url.searchParams.get('voltar') : url.pathname+url.search;
  const target = htmlAttribute(ageDestination(rawTarget,url));
  const message = denied
    ? '<h1>Acesso restrito</h1><p>Este site é destinado a pessoas com 18 anos ou mais.</p><button name="choice" value="reset">Corrigir minha resposta</button>'
    : '<h1>Você tem 18 anos ou mais?</h1><p>Confirme sua idade para acessar o Tavernáculo.</p><div class="age-actions"><button class="primary" name="choice" value="adult">Sim, tenho 18 anos ou mais</button><button name="choice" value="underage">Não, tenho menos de 18 anos</button></div>';
  return new Response(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Confirmação de idade | Tavernáculo</title><link rel="icon" href="/media/logo"><link rel="stylesheet" href="/style.css"></head>
<body class="age-screen"><main class="age-panel"><img src="/media/logo" alt="Tavernáculo" width="112" height="112"><form method="post" action="/idade"><input type="hidden" name="returnTo" value="${target}">${message}</form></main></body></html>`,
    {headers:{...ageResponseHeaders,'Content-Type':'text/html; charset=utf-8'}});
}
async function setAgeDecision(request, url) {
  requireValue(request.headers.get('Origin')===url.origin,'Origem inválida.',403);
  requireValue(request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'),'Formulário inválido.',415);
  const raw=await request.text();
  requireValue(raw.length<=5000,'Formulário inválido.',413);
  const form=new URLSearchParams(raw);
  const choice=form.get('choice');
  requireValue(['adult','underage','reset'].includes(choice),'Escolha inválida.');
  const target=ageDestination(form.get('returnTo'),url);
  const maxAge=choice==='reset'?0:2592000;
  return new Response(null,{status:303,headers:{...ageResponseHeaders,Location:target,'Set-Cookie':ageCookie+'='+(choice==='reset'?'':choice)+'; Max-Age='+maxAge+'; Path=/; Secure; HttpOnly; SameSite=Lax'}});
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const path=url.pathname;
    try {
      if(env.TAVERN_MAINTENANCE==='1' && path==='/migration-health' && request.method==='GET'){
        try {
          await postgresDatabase(env).prepare('SELECT id, data FROM products').all();
          return json({ok:true});
        } catch {
          return json({ok:false},503);
        }
      }
      if(path==='/internal/order-email') return await drainOrderEmail(request,env);
      if(path==='/api/infinitepay/webhook' && request.method==='POST') return await infinitePayWebhook(request,env);
      if(path==='/idade' && request.method==='POST') return await setAgeDecision(request,url);
      const adult=ageDecision(request)==='adult';
      if(path.startsWith('/api/')) {
        if(env.TAVERN_MAINTENANCE==='1' && request.method!=='GET') return json({error:'A loja está em manutenção. Tente novamente em alguns minutos.'},503);
        if(!adult) return json({error:'Confirme sua idade para acessar o Tavernáculo.'},403);
        const runtime = Object.assign(Object.create(env),{DB:postgresDatabase(env)});
        return await api(request,runtime,path);
      }
      if(path.startsWith('/media/') && (adult || path==='/media/logo')) {
        const image=images[path.slice(7)];
        if(typeof image==='string') return new Response(Uint8Array.from(atob(image),c=>c.charCodeAt(0)),{headers:{...headers,'Content-Type':'image/webp','Cache-Control':'public, max-age=3600'}});
      }
      const files={'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript'],'/catalog-excel.js':['catalog-excel.js','text/javascript'],'/exceljs.js':['exceljs.js','text/javascript']};
      const asset=files[path];
      if(asset) return new Response(web[asset[0]],{headers:{...headers,'Content-Type':asset[1]+'; charset=utf-8'}});
      if(path.startsWith('/media/')) return new Response(null,{status:404,headers:ageResponseHeaders});
      if(!adult) return agePage(request,url);
      if(path.startsWith('/paginas/')) return await showEditablePage(request,env,path);
      if(path==='/idade') return new Response(null,{status:303,headers:{...ageResponseHeaders,Location:ageDestination(url.searchParams.get('voltar'),url)}});
      return new Response(web['index.html'],{headers:{...ageResponseHeaders,'Content-Type':'text/html; charset=utf-8'}});
    } catch(error) {
      if(error.status) return json({error:error.message},error.status);
      console.error('Store request failed',path,error.message);
      return json({error:'Não foi possível concluir. Tente novamente.'},500);
    }
  }
};
