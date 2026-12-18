import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { restoreSQL } from '../scripts/restore-postgres-backup.mjs';

test('instala o banco, restaura um Pix e mantém uma única baixa e um único recebimento', async () => {
  const cwd=fileURLToPath(new URL('../',import.meta.url));
  const install=execFileSync(process.execPath,['scripts/install-postgres.mjs'],{cwd,encoding:'utf8'});
  async function setup(db) {
    await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
    await db.exec(install);
  }

  const source=new PGlite();
  const target=new PGlite();
  const id='00000000-0000-4000-8000-000000000001';
  const reference={id,transaction:'teste-pix',slug:'teste-fatura',paidCents:1800,method:'pix'};
  try {
    await setup(source);
    await setup(target);
    const {rows:[empty]}=await target.query(`SELECT
      (SELECT count(*)::int FROM tavernaculo_next.orders) AS orders,
      (SELECT count(*)::int FROM tavernaculo.inventory) AS inventory,
      (SELECT count(*)::int FROM tavernaculo_next.products) AS products`);
    assert.equal(empty.orders,0);
    assert.equal(empty.inventory,0);
    assert.ok(empty.products>0);
    await source.exec(`
      INSERT INTO tavernaculo.accounts(id,email,role) VALUES ('qa','qa@example.invalid','admin');
      INSERT INTO tavernaculo.inventory(product_id,quantity,unit_cost) VALUES ('sussuarana',10,800);
    `);
    await source.exec(`INSERT INTO tavernaculo.settings VALUES
      ('order_email_published:order-received','{"source":"<h1>{{order_id}}</h1>"}')`);
    const order={name:'Teste',phone:'',address:'',items:[{id:'sussuarana',name:'Sussuarana',quantity:1,price:1800}],
      freight:{name:'Retirada',fee:0},subtotal:1800,discount:null,total:1800};
    await source.query("SELECT tavernaculo_next.place_order($1,$2::jsonb,'qa','[\"sussuarana\"]',NULL,0)",[id,order]);
    await source.query("SELECT public.tavernaculo_infinitepay('claim',$1::jsonb)",[{id,owner:'qa'}]);
    await source.query("SELECT public.tavernaculo_infinitepay('confirm',$1::jsonb)",[reference]);
    await source.query("SELECT public.tavernaculo_infinitepay_notice('refunded',$1::jsonb)",[reference]);
    await source.query("SELECT public.tavernaculo_admin_payments('test',$1::jsonb)",[{id,actor:'qa'}]);
    await source.query("SELECT public.tavernaculo_admin_payments('reviewed',$1::jsonb)",[{id,actor:'qa',note:'Conferido'}]);

    const claim="SELECT public.tavernaculo_order_email('claim','{}') AS jobs";
    const {rows:[{jobs}]}=await source.query(claim);
    assert.equal(jobs.find(job=>job.event==='order-received').template.source,'<h1>{{order_id}}</h1>');
    assert.deepEqual(jobs.map(job=>job.event).sort(),['order-received','payment-confirmed']);
    assert.deepEqual((await source.query(claim)).rows[0].jobs,[]);
    const job=jobs.find(job=>job.event==='order-received');
    await source.query("SELECT public.tavernaculo_order_email('settle',$1::jsonb)",[
      {orderId:id,event:job.event,attempt:job.attempts,error:'provider_http_503',retry:true}
    ]);
    assert.deepEqual((await source.query(claim)).rows[0].jobs,[]);
    await source.query("UPDATE tavernaculo_next.order_email_queue SET next_attempt_at=now() WHERE event='order-received'");
    const {rows:[{jobs:retryJobs}]}=await source.query(claim);
    assert.equal(retryJobs.length,1);
    assert.equal(retryJobs[0].attempts,2);
    await source.query("SELECT public.tavernaculo_order_email('settle',$1::jsonb)",[
      {orderId:id,event:job.event,attempt:2,providerId:'email-teste'}
    ]);
    assert.deepEqual((await source.query(claim)).rows[0].jobs,[]);

    const emailHistory=async filters=>(await source.query(
      "SELECT public.tavernaculo_order_email_history('list',$1::jsonb) AS result",[filters])).rows[0].result;
    const accepted=await emailHistory({status:'accepted',order:id.slice(0,12),page:50});
    assert.equal(accepted.total,1);
    assert.equal(accepted.page,1);
    assert.equal(accepted.rows[0].attempts,2);
    assert.equal(accepted.rows[0].provider_id,'email-teste');
    assert.equal(Object.hasOwn(accepted.rows[0],'recipient'),false);

    const exportSql="SELECT public.tavernaculo_relational_backup('export','{}') AS tables";
    const {rows:[backup]}=await source.query(exportSql);
    await target.exec(restoreSQL({format:'tavernaculo-backup',version:3,...backup}));
    assert.deepEqual((await target.query(claim)).rows[0].jobs,[]);
    const {rows:[restored]}=await target.query(exportSql);
    for(const table of Object.keys(backup.tables)){
      const sorted=rows=>rows.map(row=>JSON.stringify(row)).sort();
      assert.deepEqual(sorted(restored.tables[table]),sorted(backup.tables[table]),table);
    }

    const {rows:[retry]}=await target.query("SELECT public.tavernaculo_infinitepay('confirm',$1::jsonb) AS result",[reference]);
    assert.equal(retry.result.state,'applied');
    const {rows:[totals]}=await target.query(`SELECT
      (SELECT count(*)::int FROM tavernaculo.receipts WHERE order_id=$1) AS receipts,
      (SELECT count(*)::int FROM tavernaculo.stock_movements WHERE order_id=$1 AND kind='sale') AS sales,
      (SELECT quantity FROM tavernaculo.inventory WHERE product_id='sussuarana') AS stock`,[id]);
    assert.deepEqual(totals,{receipts:1,sales:1,stock:9});
    await target.query("SELECT public.tavernaculo_admin_payments('sale',$1::jsonb)",[{id,actor:'qa'}]);
    const {rows:[audit]}=await target.query('SELECT count(*)::int AS count FROM tavernaculo_next.payment_admin_actions');
    assert.equal(audit.count,3);
    await target.exec(`INSERT INTO tavernaculo.stock_movements
      (id,product_id,kind,quantity,reason,created_at)
      SELECT gen_random_uuid(),'sussuarana','entry',1,
        CASE WHEN n=0 THEN 'Lote histórico' ELSE 'Reposição' END,
        '2026-01-01 02:30:00+00'::timestamptz+n*interval '1 hour'
      FROM generate_series(0,60) n`);
    const inventory=async (grid,filters={})=>(await target.query(
      'SELECT public.tavernaculo_inventory_grid($1,$2::jsonb) AS result',[grid,filters])).rows[0].result;
    const first=await inventory('movements',{kind:'entry'});
    const third=await inventory('movements',{kind:'entry',page:3});
    assert.equal(first.total,61);
    assert.equal(first.rows.length,25);
    assert.equal(third.rows.length,11);
    assert.equal(third.rows.at(-1).reason,'Lote histórico');
    const matches=await inventory('movements',{search:'sussuarana historico',from:'2025-12-31',to:'2025-12-31'});
    assert.equal(matches.total,1);
    assert.equal(matches.rows[0].reason,'Lote histórico');
    const balance=await inventory('balances',{status:'available',search:'sussuarana'});
    assert.equal(balance.rows[0].available,70);
    const products=async(action,payload)=>(await target.query(
      'SELECT public.tavernaculo_admin_products($1,$2::jsonb) AS result',[action,payload])).rows[0].result;
    const listing=await products('list',{q:'sussuarana',page:100,category:'Cervejas'});
    assert.equal(listing.total,1);
    assert.equal(listing.page,1);
    assert.equal(listing.products[0].hasOrders,true);
    assert.equal(await products('detail',{id:'nao-existe'}),null);
    assert.deepEqual(await products('quick',{id:'sussuarana',price:2400,promo:2100,active:false}),{ok:true});
    const updated=await products('detail',{id:'sussuarana'});
    assert.equal(updated.price,2400);
    assert.equal(updated.active,false);
    const previous=await target.query('SELECT sold_unit_price_cents FROM tavernaculo_next.order_items WHERE order_id=$1',[id]);
    assert.equal(previous.rows[0].sold_unit_price_cents,1800);
    await target.exec(`INSERT INTO tavernaculo.settings VALUES
      ('custom_page_draft:entrega','{"html":"<title>Política de entrega</title>"}'),
      ('custom_page_public:entrega','{"html":"<title>Entrega</title>","updatedAt":"2026-12-18T12:00:00Z"}'),
      ('custom_page_draft:retirada','{"html":"<title>Horários de retirada</title>"}')`);
    const pages=async payload=>(await target.query(
      "SELECT public.tavernaculo_developer_pages('list',$1::jsonb) AS result",[payload])).rows[0].result;
    const published=await pages({q:'política',status:'published',page:50});
    assert.equal(published.total,1);
    assert.equal(published.page,1);
    assert.equal(published.rows[0].slug,'entrega');
    assert.equal(Object.hasOwn(published.rows[0],'html'),false);
    assert.equal((await pages({status:'draft'})).rows[0].slug,'retirada');
  } finally {
    await source.close();
    await target.close();
  }
});
