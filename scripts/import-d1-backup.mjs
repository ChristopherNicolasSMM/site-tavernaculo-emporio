import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [, , mode, path] = process.argv;
if (!['--check', '--sql'].includes(mode) || !path) {
  console.error('Uso: node scripts/import-d1-backup.mjs --check|--sql arquivo.json');
  process.exit(1);
}
const format = {
  products: ['id', 'data'],
  settings: ['id', 'data'],
  accounts: ['id', 'email', 'role', 'profile'],
  orders: ['id', 'created_at', 'status', 'data', 'account_id'],
  coupons: ['code', 'kind', 'amount', 'active'],
  email_identities: ['provider_id', 'account_id'],
  account_restrictions: ['account_id', 'kind', 'expires_at', 'reason', 'updated_at', 'updated_by']
};
const jsonColumns = new Set(['data', 'profile']);
const schema = 'tavernaculo';
try {
  const source = JSON.parse(readFileSync(path,'utf8'));
  if (source.format !== 'tavernaculo-backup' || source.version !== 1) throw new Error('Formato de backup incompatível.');
  const sql = ['BEGIN;', 'SET LOCAL client_encoding = \'UTF8\';'];
  const totals = {};
  for (const [table, columns] of Object.entries(format)) {
    const rows = source.tables?.[table];
    if (!Array.isArray(rows)) throw new Error('Tabela ausente no backup: '+table);
    const keys = new Set();
    const normalized = rows.map((row, index) => {
      try {
        const primaryKey = row[columns[0]];
        if (typeof primaryKey!=='string' || !primaryKey || keys.has(primaryKey)) throw new Error();
        keys.add(primaryKey);
        return Object.fromEntries(columns.map(name => {
          if (!Object.hasOwn(row,name)) throw new Error();
          return [name, jsonColumns.has(name) && typeof row[name]==='string' ? JSON.parse(row[name]) : row[name]];
        }));
      } catch {
        throw new Error(table+' — registro inválido na posição '+(index+1));
      }
    });
    totals[table]=normalized.length;
    sql.push(`LOCK TABLE ${schema}.${table} IN SHARE ROW EXCLUSIVE MODE;`);
    for (let offset=0;offset<normalized.length;offset+=250) {
      const payload = Buffer.from(JSON.stringify(normalized.slice(offset,offset+250)),'utf8').toString('base64');
      const input = `convert_from(decode('${payload}', 'base64'), 'UTF8')::jsonb`;
      const values = `SELECT ${columns.map(name=>jsonColumns.has(name)
        ? "item->'" + name + "' AS " + name : 'typed.' + name).join(', ')}
FROM jsonb_array_elements(${input}) AS rows(item)
CROSS JOIN LATERAL jsonb_populate_record(NULL::${schema}.${table},item) AS typed`;
      sql.push(`INSERT INTO ${schema}.${table} (${columns.join(', ')})
${values}
ON CONFLICT (${columns[0]}) DO NOTHING;`);
      sql.push(`DO $$ BEGIN
IF EXISTS (
  SELECT 1 FROM (${values}) AS src
  LEFT JOIN ${schema}.${table} AS dst USING (${columns[0]})
  WHERE to_jsonb(src) IS DISTINCT FROM to_jsonb(dst)
) THEN RAISE EXCEPTION 'Divergência na tabela ${table}'; END IF;
END $$;`);
    }
    sql.push(`DO $$ BEGIN
IF (SELECT count(*) FROM ${schema}.${table}) <> ${normalized.length}
THEN RAISE EXCEPTION 'Contagem divergente na tabela ${table}'; END IF;
END $$;`);
  }
  sql.push('COMMIT;');
  const catalogHash=createHash('sha256').update(JSON.stringify(source.baseCatalog??[])).digest('hex');
  console.log(mode==='--sql'?sql.join('\n'):JSON.stringify({totals,catalogHash},null,2));
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
