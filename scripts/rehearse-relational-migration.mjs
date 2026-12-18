import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const catalog = JSON.parse(read('catalog.json'));
if (!Array.isArray(catalog) || !catalog.length) throw new Error('Catálogo base inválido.');
const rows = catalog.map(product => ({
  id: product.id,
  data: { photos: [], ...product, price: null, promo: null, active: true }
}));
const full = process.argv.includes('--full');
const payload = Buffer.from(JSON.stringify(rows)).toString('base64');

console.log([
  'BEGIN ISOLATION LEVEL REPEATABLE READ;',
  "SET LOCAL lock_timeout = '3s';",
  'CREATE TEMP TABLE catalog_seed (id text PRIMARY KEY, data jsonb NOT NULL) ON COMMIT DROP;',
  `INSERT INTO catalog_seed SELECT id, data FROM jsonb_populate_recordset(NULL::catalog_seed, convert_from(decode('${payload}', 'base64'), 'UTF8')::jsonb);`,
  ...(full ? [read('supabase/relational/09-snapshot.sql')] : []),
  ...['01-schema.sql', '02-copy.sql', '03-verify.sql', '04-bridge.sql'].map(file => read('supabase/relational/' + file)),
  ...(full ? ['06-catalog-writes.sql', '07-order-writes.sql', '08-relational-references.sql']
    .map(file => read('supabase/relational/' + file)) : []),
  execFileSync(process.execPath, ['scripts/generate-postgres-gateway.mjs', full ? '--relational-references' : '--relational-reads'], {cwd:root, encoding:'utf8'}),
  ...(full ? ['SAVEPOINT legacy_gateway_check;'] : []),
  read('supabase/relational/05-verify-bridge.sql'),
  ...(full ? ['ROLLBACK TO SAVEPOINT legacy_gateway_check;', 'SAVEPOINT cutover_check;',
    read('supabase/relational/10-verify-cutover.sql'), 'ROLLBACK TO SAVEPOINT cutover_check;'] : []),
  'ROLLBACK;'
].join('\n'));
