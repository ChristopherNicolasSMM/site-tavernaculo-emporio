import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const baseTables = [
  'accounts', 'products', 'settings', 'coupons', 'email_identities',
  'account_restrictions', 'orders', 'inventory', 'stock_reservations',
  'stock_movements', 'receipts', 'finance_entries'
];

const paymentTables = ['infinitepay_payments', 'infinitepay_notices', 'payment_admin_actions'];

export function restoreSQL(backup) {
  const relational = backup?.version === 3;
  const tables = relational ? [...baseTables, ...paymentTables] : baseTables;
  if (backup?.format !== 'tavernaculo-backup' || ![2,3].includes(backup.version) ||
      Object.keys(backup.tables ?? {}).length !== tables.length ||
      !tables.every(table => Array.isArray(backup.tables[table]) &&
        backup.tables[table].every(row => row && typeof row === 'object' && !Array.isArray(row)))) {
    throw new Error('Use um backup PostgreSQL completo do Tavernáculo no formato 2 ou 3.');
  }
  const qualified = tables.map(table => (paymentTables.includes(table) ? 'tavernaculo_next.' : 'tavernaculo.') + table);
  const payload = Buffer.from(JSON.stringify(backup.tables)).toString('base64');
  const occupied = [...qualified, 'tavernaculo.email_link_requests']
    .map(table => `EXISTS (SELECT 1 FROM ${table})`).join(' OR ');
  return [
    'BEGIN;',
    "SET LOCAL tavernaculo.restore = 'on';",
    "SET LOCAL lock_timeout = '5s';",
    `LOCK TABLE ${qualified.join(', ')}, tavernaculo.email_link_requests IN ACCESS EXCLUSIVE MODE;`,
    `DO $$ BEGIN
      IF ${relational ? "to_regnamespace('tavernaculo_next') IS NULL OR EXISTS (SELECT 1 FROM tavernaculo_next.orders)" : "to_regnamespace('tavernaculo_next') IS NOT NULL"} OR ${occupied} THEN
        RAISE EXCEPTION 'Restaure em um banco separado e vazio preparado para o formato do backup';
      END IF;
    END $$;`,
    // The backup contains the final balances and movements. Replaying a
    // movement's tally trigger would change the balance for a second time.
    'ALTER TABLE tavernaculo.stock_movements DISABLE TRIGGER tally_inventory;',
    'ALTER TABLE tavernaculo.orders DISABLE TRIGGER reserve_inventory;',
    'CREATE TEMP TABLE backup_rows (data jsonb NOT NULL) ON COMMIT DROP;',
    `INSERT INTO backup_rows VALUES (convert_from(decode('${payload}', 'base64'), 'UTF8')::jsonb);`,
    ...tables.map((table, index) =>
      `INSERT INTO ${qualified[index]}${table==='payment_admin_actions'?' OVERRIDING SYSTEM VALUE':''} SELECT row.* FROM backup_rows,
        LATERAL jsonb_populate_recordset(NULL::${qualified[index]}, data->'${table}') AS row;`),
    ...(relational ? [`SELECT setval(
      pg_get_serial_sequence('tavernaculo_next.payment_admin_actions','id'),
      coalesce(max(id),1),max(id) IS NOT NULL) FROM tavernaculo_next.payment_admin_actions;`] : []),
    'ALTER TABLE tavernaculo.stock_movements ENABLE TRIGGER tally_inventory;',
    'ALTER TABLE tavernaculo.orders ENABLE TRIGGER reserve_inventory;',
    'COMMIT;'
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) throw new Error('Uso: node scripts/restore-postgres-backup.mjs backup.json');
  console.log(restoreSQL(JSON.parse(readFileSync(file, 'utf8'))));
}
