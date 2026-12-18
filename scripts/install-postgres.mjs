import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const base = readdirSync('supabase/migrations').filter(file => /_(store|inventory|finance)\.sql$/.test(file)).sort();
const extensions = readdirSync('supabase/relational').filter(file => /^(?:1[1-9]|[2-9][0-9])-.*\.sql$/.test(file)).sort();
const rehearsal = execFileSync(process.execPath, ['scripts/rehearse-relational-migration.mjs', '--full'], {encoding:'utf8'});
const begin = 'BEGIN ISOLATION LEVEL REPEATABLE READ;\n';
if (!rehearsal.startsWith(begin) || !/\nROLLBACK;\s*$/.test(rehearsal)) {
  throw new Error('O ensaio relacional não tem os limites de transação esperados.');
}

const relationalSchema = rehearsal.slice(begin.length).replace(/\nROLLBACK;\s*$/, '');
process.stdout.write([
  begin,
  ...base.map(file => read('supabase/migrations/'+file)),
  relationalSchema,
  ...extensions.map(file => read('supabase/relational/'+file)),
  'COMMIT;\n'
].join('\n'));
