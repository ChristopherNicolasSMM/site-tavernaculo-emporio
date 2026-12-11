import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const tables = [
  'accounts', 'products', 'settings', 'coupons', 'email_identities',
  'account_restrictions', 'orders', 'inventory', 'stock_reservations',
  'stock_movements', 'receipts', 'finance_entries'
];

export function restoreSQL(backup) {
  if (backup?.format !== 'tavernaculo-backup' || backup.version !== 2 ||
      Object.keys(backup.tables ?? {}).length !== tables.length ||
      !tables.every(table => Array.isArray(backup.tables[table]) &&
        backup.tables[table].every(row => row && typeof row === 'object' && !Array.isArray(row)))) {
    throw new Error('Use um backup PostgreSQL completo do Tavernáculo no formato 2.');
  }
  const qualified = tables.map(table => 'tavernaculo.' + table);
  const payload = Buffer.from(JSON.stringify(backup.tables)).toString('base64');
  const occupied = [...qualified, 'tavernaculo.email_link_requests']
    .map(table => `EXISTS (SELECT 1 FROM ${table})`).join(' OR ');
  return [
    'BEGIN;',
    "SET LOCAL lock_timeout = '5s';",
    `LOCK TABLE ${qualified.join(', ')}, tavernaculo.email_link_requests IN ACCESS EXCLUSIVE MODE;`,
    `DO $$ BEGIN
      IF to_regnamespace('tavernaculo_next') IS NOT NULL OR ${occupied} THEN
        RAISE EXCEPTION 'Restaure em um banco vazio com as migrações originais e sem o esquema relacional';
      END IF;
    END $$;`,
    // The backup contains the final balances and movements. Replaying a
    // movement's tally trigger would change the balance for a second time.
    'ALTER TABLE tavernaculo.stock_movements DISABLE TRIGGER tally_inventory;',
    'ALTER TABLE tavernaculo.orders DISABLE TRIGGER reserve_inventory;',
    'CREATE TEMP TABLE backup_rows (data jsonb NOT NULL) ON COMMIT DROP;',
    `INSERT INTO backup_rows VALUES (convert_from(decode('${payload}', 'base64'), 'UTF8')::jsonb);`,
    ...tables.map((table, index) =>
      `INSERT INTO ${qualified[index]} SELECT row.* FROM backup_rows,
        LATERAL jsonb_populate_recordset(NULL::${qualified[index]}, data->'${table}') AS row;`),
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
