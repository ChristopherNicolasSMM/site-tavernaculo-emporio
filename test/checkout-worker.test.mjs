import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../dist/server/index.js';

const origin='https://store.example';
const id='12345678-0000-4000-8000-000000000001';
const env={
  TAVERN_DATABASE:'postgres', TAVERN_RELATIONAL_READS:'1',
  SUPABASE_URL:'https://db.example', TAVERN_SUPABASE_SERVER_KEY:'test-key',
  TAVERN_INFINITEPAY_ENABLED:'1', TAVERN_INFINITEPAY_HANDLE:'tavernaculo',
  TAVERN_INFINITEPAY_API_KEY:'test-provider-key', TAVERN_STORE_ORIGIN:origin,
  TAVERN_INFINITEPAY_WEBHOOK_URL:'https://hooks.example/webhook-infinitepay'
};
function request(path,login=false){
  const headers={Origin:origin,'Content-Type':'application/json',Cookie:'__Host-tavernaculo-age=adult'};
  if(login) Object.assign(headers,{'oai-authenticated-user-id':'buyer','oai-authenticated-user-email':'buyer@example.invalid'});
  return new Request(origin+path,{method:'POST',headers,body:JSON.stringify({id})});
}
test('exige sessão antes de abrir o meio de pagamento',async()=>{
  const response=await worker.fetch(request('/api/payments/infinitepay'),env);
  assert.equal(response.status,401);
});
test('a rejeição do provedor preserva o pedido e devolve uma referência de diagnóstico',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch', async (url,options)=>{
    const target=new URL(url);
    const args=JSON.parse(options.body);
    if(target.hostname==='api.checkout.infinitepay.io'){
      return Response.json({code:'external_checkout_not_enabled'},{status:422});
    }
    if(target.pathname.endsWith('tavernaculo_relational_database')){
      return Response.json(args.operations.map(({params})=>({results:params.length===1?
        [{id:'buyer',email:'buyer@example.invalid',profile:{},role:'cliente'}]:[],meta:{changes:0}})));
    }
    calls.push(args);
    if(args.action==='claim') return Response.json({state:'claimed',total:100,expiresAt:new Date(Date.now()+60000).toISOString()});
    if(args.action==='bind') return Response.json({state:'bound'});
    return Response.json('diagnostic-reference');
  });
  const response=await worker.fetch(request('/api/payments/infinitepay',true),env);
  assert.equal(response.status,502);
  assert.match((await response.json()).error,/diagnostic-reference/);
  assert.equal(calls[0].payload.owner,'buyer');
  assert.deepEqual(calls.at(-1).payload,{orderId:id,stage:'create_link',code:'external_checkout_not_enabled',providerStatus:422});
});
