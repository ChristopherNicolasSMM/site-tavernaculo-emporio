import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {restoreSQL} from './restore-postgres-backup.mjs';
import {PGlite} from '@electric-sql/pglite';

const root=new URL("../", import.meta.url);
const {default:worker}=await import(new URL('dist/server/index.js',root));
async function migratedDatabase() {
  const database=new PGlite();
  await database.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
  for (const file of readdirSync('supabase/migrations').sort()) {
    await database.exec(readFileSync('supabase/migrations/'+file,'utf8'));
  }
  return database;
}
const source=await migratedDatabase();
const restored=await migratedDatabase();
let db=source;
const migration=execFileSync(process.execPath,['scripts/rehearse-relational-migration.mjs'],{encoding:'utf8'});
await db.exec(execFileSync(process.execPath,['scripts/rehearse-relational-migration.mjs','--full'],{encoding:'utf8'}));
const ending=readFileSync('supabase/relational/05-verify-bridge.sql','utf8');
assert.ok(migration.includes(ending));
await db.exec(migration.split(ending)[0]+'COMMIT;');
const relationalWrites=readFileSync('supabase/relational/06-catalog-writes.sql','utf8')+
  readFileSync('supabase/relational/07-order-writes.sql','utf8')+
  readFileSync('supabase/relational/08-relational-references.sql','utf8')+
  execFileSync(process.execPath,['scripts/generate-postgres-gateway.mjs','--relational-references'],{encoding:'utf8'});
await db.exec(relationalWrites);


const id='sussuarana';
const base=JSON.parse(readFileSync('catalog.json')).find(p=>p.id===id);
await db.query('INSERT INTO tavernaculo.products VALUES ($1,$2::jsonb)',[id,JSON.stringify({...base,active:true,price:2000,promo:1727})]);
await db.query("INSERT INTO tavernaculo.accounts(id,email,role) VALUES ('qa','qa@example.invalid','admin')");
let calls=0;
const originalFetch=globalThis.fetch;
const rpcFetch=async (endpoint,init)=>{
  assert.equal(endpoint.pathname,'/rest/v1/rpc/tavernaculo_relational_database');
  calls++;
  try {
    await db.exec('SET ROLE service_role');
    const {rows}=await db.query('SELECT public.tavernaculo_relational_database($1::jsonb) AS result',[JSON.stringify(JSON.parse(init.body).operations)]);
    return Response.json(rows[0].result);
  } catch(error) {
    if (!['stock_unavailable','stock_expired'].includes(error.message)) console.error(error.message);
    return Response.json({message:error.message},{status:400});
  } finally {
    await db.exec('RESET ROLE');
  }
};
globalThis.fetch=rpcFetch;
const origin='https://qa.example.invalid';
const env={TAVERN_DATABASE:'postgres',TAVERN_RELATIONAL_READS:'1',SUPABASE_URL:origin,TAVERN_SUPABASE_SERVER_KEY:'isolated-placeholder'};
async function request(path,{method='GET',body,admin=true,status=200}={}) {
  const headers={Cookie:'__Host-tavernaculo-age=adult',Origin:origin,'Content-Type':'application/json'};
  if(admin) Object.assign(headers,{'oai-authenticated-user-id':'qa','oai-authenticated-user-email':'qa@example.invalid'});
  const response=await worker.fetch(new Request(origin+path,{method,headers,body:JSON.stringify(body)}),env);
  const output=await response.json();
  assert.equal(response.status,status,path+' '+JSON.stringify(output));
  return output;
}
const put=(path,body)=>request('/api/admin/'+path,{method:'PUT',body});
const inventory=async()=> (await request('/api/admin/inventory')).balances.find(p=>p.product_id===id);
await put('inventory/movement',{id:crypto.randomUUID(),productId:id,kind:'entry',quantity:10,unitCost:800,reason:'Teste isolado'});
assert.equal((await inventory()).available,10);
const buy=async (orderId,quantity,status=201)=>request('/api/order',{method:'POST',admin:false,status,body:{id:orderId,name:'Cliente de teste',phone:'16999990000',adult:true,method:'pickup',items:[{id,quantity}]}});
const draft={...base,id:'qa-catalog-draft',name:'Produto de teste relacional',active:true,price:2300,promo:null};
await put('product',draft);
await put('product-removal',{id:draft.id,restore:false});
assert.ok(!(await request('/api/catalog')).products.some(product=>product.id===draft.id));
await put('product-removal',{id:draft.id,restore:true});
assert.ok((await request('/api/catalog')).products.some(product=>product.id===draft.id));
const paid=crypto.randomUUID();
const cancelled=crypto.randomUUID();
assert.equal((await buy(paid,2)).total,3454);
assert.equal((await buy(paid,2,200)).total,3454);
await request('/api/admin/product-removal',{method:'PUT',body:{id,restore:false},status:409});
await buy(cancelled,2);
assert.equal((await inventory()).available,6);
const rejectedOrder=crypto.randomUUID();
await buy(rejectedOrder,7,409);
const {rows:[rejected]}=await db.query(
  'SELECT EXISTS (SELECT 1 FROM tavernaculo_next.orders WHERE id=$1) AS persisted', [rejectedOrder]
);
assert.equal(rejected.persisted,false);
const exported=await request('/api/admin/catalog-file');
const {default:ExcelJS}=await import(new URL('node_modules/exceljs/excel.js',root));
globalThis.ExcelJS=ExcelJS;
globalThis.window={};
globalThis.document={createElement:()=>({click(){}})};
const {createObjectURL,revokeObjectURL}=URL;
let blob;
URL.createObjectURL=value=>{blob=value;return 'blob:qa';};
URL.revokeObjectURL=()=>{};
await import(new URL('web/catalog-excel.js',root));
await window.catalogExcel.download(exported.products);
const read=()=>window.catalogExcel.read(blob);
const complete=await read();
assert.equal(complete.products.length,exported.products.length);
const sheet=new ExcelJS.Workbook();
await sheet.xlsx.load(await blob.arrayBuffer());
const tab=sheet.getWorksheet('Catálogo');
tab.eachRow(row=>{if(row.getCell(1).value===id){row.getCell(8).value=23;row.getCell(9).value=null;}});
blob=new Blob([await sheet.xlsx.writeBuffer()]);
const file=await read();
Object.assign(URL,{createObjectURL,revokeObjectURL});
const preview=await put('catalog-file',{file});
assert.equal(preview.tally.create,0);
assert.equal(preview.preview.find(p=>p.name===base.name).action,'update');
await put('catalog-file',{file,confirmation:preview.confirmation});
const repeat=await put('catalog-file',{file});
assert.equal(repeat.tally.create,0);
assert.equal(repeat.tally.update,0);
assert.equal((await request('/api/catalog',{admin:false})).products.find(p=>p.id===id).price,2300);
await put('order',{id:cancelled,status:'cancelled'});
for (const status of ['paid','preparing','ready','completed']) await put('order',{id:paid,status});
assert.equal((await inventory()).available,8);
const month=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'America/Sao_Paulo'}).format();
const {receipts}=await request('/api/admin/finance?month='+month);
assert.equal(receipts.quantity,1);
assert.equal(receipts.received,3454);
assert.equal(receipts.cost,1600);
await put('finance/entry',{id:crypto.randomUUID(),category:'expense',day:month+'-01',amount:500,description:'Despesa de teste'});
const backup=await request('/api/admin/backup');
assert.equal(backup.version,2);
const {rows:[catalogCount]}=await db.query('SELECT count(*)::int AS quantity FROM tavernaculo_next.products');
assert.equal(backup.tables.products.length,catalogCount.quantity);
const {rows:references}=await db.query(`
  SELECT conname FROM pg_constraint WHERE confrelid IN ('tavernaculo_next.orders'::regclass,'tavernaculo_next.products'::regclass)
    AND conname LIKE '%relational%fk'
`);
assert.equal(references.length,4);
assert.equal(backup.tables.orders.length,2);
assert.equal(backup.tables.orders.find(o=>o.id===paid).data.items[0].price,1727);
assert.equal(backup.tables.receipts.length,1);
assert.equal(backup.tables.finance_entries.length,1);
const {rows:[history]}=await db.query('SELECT data FROM tavernaculo_next.orders_api WHERE id=$1',[paid]);
assert.equal(history.data.items[0].price,1727);
db=restored;
await restored.exec(restoreSQL(backup));
await assert.rejects(restored.exec(restoreSQL(backup)),/Restaure em um banco vazio/);
await restored.exec('ROLLBACK');
await restored.exec(migration);
await restored.exec(migration.split(ending)[0]+'COMMIT;');
await restored.exec(relationalWrites);
globalThis.fetch=rpcFetch;
const recovered=await request('/api/admin/backup');
for (const [table,rows] of Object.entries(backup.tables)) {
  const sorted=items=>items.map(row=>JSON.stringify(row)).sort();
  assert.deepEqual(sorted(recovered.tables[table]),sorted(rows),table);
}
assert.equal((await inventory()).available,8);
const newOrder=crypto.randomUUID();
assert.equal((await buy(newOrder,1)).total,2300);
assert.equal((await inventory()).available,7);
await put('order',{id:newOrder,status:'paid'});
assert.equal((await inventory()).quantity,7);
assert.equal((await request('/api/admin/finance?month='+month)).receipts.quantity,2);
const expiredOrder=crypto.randomUUID();
await buy(expiredOrder,1);
await db.query("UPDATE tavernaculo.stock_reservations SET expires_at=now()-interval '1 minute' WHERE order_id=$1",[expiredOrder]);
await request('/api/admin/order',{method:'PUT',body:{id:expiredOrder,status:'paid'},status:409});
const {rows:[expired]}=await db.query('SELECT status FROM tavernaculo_next.orders WHERE id=$1',[expiredOrder]);
assert.equal(expired.status,'pending');
await put('order',{id:expiredOrder,status:'cancelled'});
assert.equal((await inventory()).quantity,7);
await source.close();
await restored.close();
globalThis.fetch=originalFetch;
assert.ok(calls>0);
console.log('Worker relacional verificado em '+calls+' chamadas RPC isoladas.');
