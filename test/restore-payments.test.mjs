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
  } finally {
    await source.close();
    await target.close();
  }
});
