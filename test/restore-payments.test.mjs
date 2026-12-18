import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { restoreSQL } from '../scripts/restore-postgres-backup.mjs';

const relationalRoot = process.env.TAVERN_RELATIONAL_SOURCE;

test('restaura o Pix confirmado e mantém uma única baixa e um único recebimento', {
  skip: !relationalRoot && 'Informe o caminho do repositório com as migrações relacionais originais.'
}, async () => {
  const baselineRoot = resolve(relationalRoot);
  const migration = execFileSync(process.execPath,['scripts/rehearse-relational-migration.mjs'],{cwd:baselineRoot,encoding:'utf8'});
  const ending = readFileSync(resolve(baselineRoot,'supabase/relational/05-verify-bridge.sql'),'utf8');
  assert.ok(migration.includes(ending));
  const extensions = ['06-catalog-writes.sql','07-order-writes.sql','08-relational-references.sql']
    .map(file=>readFileSync(resolve(baselineRoot,'supabase/relational',file),'utf8')).join('\n');
  const payments = ['11-infinitepay.sql','12-infinitepay-webhooks.sql','14-retry-unissued-infinitepay-link.sql',
    '15-admin-payments.sql','16-infinitepay-status.sql','17-infinitepay-backup.sql','18-order-email.sql']
    .map(file=>readFileSync(new URL('../supabase/relational/'+file,import.meta.url),'utf8')).join('\n');
  async function setup(db) {
    await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
    const migrations = new URL('../supabase/migrations/',import.meta.url);
    for(const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file,migrations),'utf8'));
    await db.exec(migration.split(ending)[0]+'COMMIT;');
    await db.exec(extensions+payments);
  }

  const source=new PGlite();
  const target=new PGlite();
  const id='00000000-0000-4000-8000-000000000001';
  const reference={id,transaction:'teste-pix',slug:'teste-fatura',paidCents:1800,method:'pix'};
  try {
    await setup(source);
    await setup(target);
    await source.exec(`
      INSERT INTO tavernaculo.accounts(id,email,role) VALUES ('qa','qa@example.invalid','admin');
      INSERT INTO tavernaculo.inventory(product_id,quantity,unit_cost) VALUES ('sussuarana',10,800);
    `);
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
