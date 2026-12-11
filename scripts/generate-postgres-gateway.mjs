import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parse } from 'acorn';

const relationalReferences=process.argv.includes('--relational-references');
const orderWrites=relationalReferences||process.argv.includes('--relational-order-writes');
const catalogWrites=orderWrites||process.argv.includes('--relational-catalog-writes');
const relational=catalogWrites||process.argv.includes('--relational-reads');
const functionName=relational?'tavernaculo_relational_database':'tavernaculo_database';
const source=readFileSync('worker/index.js','utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
const hash=sql=>createHash('sha256').update(sql).digest('hex');
const ordered=Function('return '+source.match(/const orderedProductIds = (`[\s\S]+?`);/)[1])();
const backupTables=JSON.parse(source.match(/const backupTables = (\[[^\n]+\]);/)[1].replaceAll("'",'"'));
const queries=new Set(backupTables.map(table=>'SELECT * FROM '+table));
const term="id || ' ' || COALESCE(json_extract(data,'$.name'),'') || ' ' || COALESCE(json_extract(data,'$.phone'),'')";
let search=term;
for(const [chars,plain] of [['áàâãä','a'],['éèêë','e'],['íìîï','i'],['óòôõö','o'],['úùûü','u'],['ç','c']]){
  for(const char of chars+chars.toUpperCase()) search="replace("+search+",'"+char+"','"+plain+"')";
}
search='lower('+search+')';
for(const status of [false,true]){
  for(let terms=0;terms<=10;terms++){
    const conditions=[...(status?['status=?']:[]),...Array(terms).fill('instr('+search+',?)>0')];
    const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
    queries.add('SELECT COUNT(*) AS total FROM orders'+where);
    queries.add('SELECT id,status,created_at,data FROM orders'+where+' ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?');
  }
}
const generatedExpressions=new Set([
  "'SELECT * FROM '+table",
  "'SELECT COUNT(*) AS total FROM orders'+where",
  "'SELECT id,status,created_at,data FROM orders'+where+' ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?'"
]);
function scan(node) {
  if(!node || typeof node!=='object') return;
  if(node.type==='CallExpression' && node.callee.property?.name==='prepare'){
    const arg=node.arguments[0];
    if(arg.type==='Literal') queries.add(arg.value);
    else if(arg.type==='Identifier' && arg.name==='orderedProductIds') queries.add(ordered);
    else if(arg.type==='TemplateLiteral'){
      if(arg.expressions.some(expr=>expr.type!=='Identifier'||expr.name!=='orderedProductIds')) throw new Error('Consulta dinâmica sem mapeamento.');
      queries.add(arg.quasis.map(part=>part.value.cooked).join(ordered));
    } else if(!generatedExpressions.has(source.slice(arg.start,arg.end))) throw new Error('Consulta sem mapeamento.');
  }
  for(const value of Object.values(node)){
    if(Array.isArray(value)) value.forEach(scan);
    else if(value && typeof value==='object') scan(value);
  }
}
scan(ast);
function postgres(sql) {
  return sql.replaceAll(search,"translate(lower("+term+"), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')")
    .replace(' AS restrictionUntil',' AS "restrictionUntil"')
    .replace(' AS restrictionReason',' AS "restrictionReason"')
    .replace(/json_extract\(([\w.]+),'\$\.([a-zA-Z]+)'\)=(0|1)/g,(_,value,key,bit)=>`(${value}->>'${key}') IN ('${bit}','${bit==='1'?'true':'false'}')`)
    .replace(/COALESCE\(json_extract\(products.data,'\$\.deleted'\),0\)=0/g,"COALESCE(products.data->>'deleted','false') NOT IN ('true','1')")
    .replace(/json_extract\(([\w.]+),'\$\.([a-zA-Z]+)'\)/g,"($1->>'$2')")
    .replace("json_type(item.value,'$.id')='text'","jsonb_typeof(item.value->'id')='string'")
    .replace("JOIN json_each(orders.data,'$.items') AS item","CROSS JOIN LATERAL jsonb_array_elements(COALESCE(orders.data->'items','[]'::jsonb)) AS item")
    .replace('FROM json_each(?) AS requested','FROM jsonb_array_elements_text(?::jsonb) AS requested')
    .replace('FROM json_each(?) WHERE 1','FROM jsonb_array_elements(?::jsonb) AS entries(value) WHERE true')
    .replace("json_remove(data,'$.deleted')","(data-'deleted')")
    .replace("json_set(products.data,'$.deleted',json('true'))","jsonb_set(products.data,'{deleted}','true'::jsonb)")
    .replaceAll('instr(','strpos(')
    .replace(/\) WHERE id=\?\)/g,') AS linked_products WHERE id=?)');
}
const statements=[...queries].sort().map(sql=>{
  let translated=postgres(sql);
  if(relational){
    if(sql==='SELECT id, data FROM products'){
      translated='SELECT id, data FROM tavernaculo_next.catalog_api';
    } else if(sql===ordered){
      translated='SELECT DISTINCT product_id AS id FROM tavernaculo_next.order_items';
    } else if(/^SELECT (?:id,data,status,created_at|id,status,created_at,data|data,account_id|status|COUNT\(\*\) AS total) FROM orders(?: |$)/.test(sql)){
      translated=translated.replace(' FROM orders',' FROM tavernaculo_next.orders_api');
    }
  }
  let writeCall=false;
  if(catalogWrites){
    if(sql.startsWith("INSERT INTO products VALUES")){
      translated="SELECT tavernaculo_next.catalog_write('save',?,jsonb_build_array(?::jsonb))";
      writeCall=true;
    } else if(sql.startsWith("INSERT INTO products (id,data) SELECT")){
      translated="SELECT tavernaculo_next.catalog_write('import',NULL,?::jsonb)";
      writeCall=true;
    } else if(sql.startsWith("UPDATE products SET data=json_remove")){
      translated="SELECT tavernaculo_next.catalog_write('restore',?,NULL)";
      writeCall=true;
    } else if(sql.trimStart().startsWith("INSERT INTO products (id,data)")){
      translated="SELECT tavernaculo_next.catalog_write('trash',?,NULL) WHERE ?::jsonb IS NOT NULL AND ? IS NOT NULL";
      writeCall=true;
    }
  }
  if(orderWrites){
    if(sql.trimStart().startsWith('INSERT INTO orders (id,data,account_id)')){
      translated='SELECT tavernaculo_next.place_order(?,?::jsonb,?,?::jsonb,?,?::bigint)';
      writeCall=true;
    } else if(sql==='UPDATE orders SET status=? WHERE id=? AND status=?'){
      translated='SELECT tavernaculo_next.change_order_status(?,?,?)';
      writeCall=true;
    }
  }
  if(relationalReferences){
    if(sql.includes("'products', COALESCE((SELECT jsonb_agg(p) FROM products p)")){
      translated=translated.replace('FROM products p','FROM tavernaculo_next.catalog_api p')
        .replace('FROM orders o','FROM tavernaculo_next.orders_api o');
    } else if(sql.startsWith('SELECT COUNT(*) AS quantity') || sql.startsWith('SELECT status, COUNT(*) AS quantity')){
      translated=translated.replace(' FROM orders WHERE',' FROM tavernaculo_next.orders AS orders WHERE')
        .replace("SUM((data->>'total')::integer)",'SUM(total_cents)');
    }
  }
  if(/json_extract|json_each|json_type|json_remove|json_set|\binstr\(/.test(translated)) throw new Error('SQL SQLite sem tradução.');
  const read=/^\s*SELECT\b/i.test(translated);
  const returning=/\bRETURNING\b/i.test(translated);
  if (writeCall && translated.split('?').length!==sql.split('?').length) throw new Error('Argumentos da gravação relacional incompatíveis.');
  let argc=0;
  const command=translated.replaceAll('%','%%').replaceAll('?',()=>`%${++argc}$L`);
  return {id:hash(sql),read,returning,writeCall,argc,command,translated};
});
const unique=new Set(statements.map(s=>s.id));
if(unique.size!==statements.length) throw new Error('Identificador SQL duplicado.');
const cases=statements.map(({id,read,returning,writeCall,argc,command})=>
  `      WHEN '${id}' THEN
        expected := ${argc}; read_only := ${read}; returns_rows := ${returning};${catalogWrites?` write_call := ${writeCall};`:""}
        statement := $query$${command}$query$;`).join('\n');
const gateway=`-- Gerado por scripts/generate-postgres-gateway.mjs.
CREATE OR REPLACE FUNCTION public.${functionName}(operations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path = tavernaculo, pg_catalog
AS $gateway$
DECLARE
  operation jsonb;
  statement text;
  params text[];
  expected integer;
  read_only boolean;
  returns_rows boolean;${catalogWrites?'\n  write_call boolean;':''}
  rows jsonb;
  changed integer;
  results jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(operations) IS DISTINCT FROM 'array' OR jsonb_array_length(operations) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Lote de operações inválido';
  END IF;
  FOREACH operation IN ARRAY ARRAY(SELECT jsonb_array_elements(operations)) LOOP
    CASE operation->>'id'
${cases}
      ELSE RAISE EXCEPTION 'Operação não reconhecida';
    END CASE;
    IF jsonb_typeof(operation->'params') IS DISTINCT FROM 'array' OR jsonb_array_length(operation->'params') <> expected THEN
      RAISE EXCEPTION 'Argumentos inválidos';
    END IF;
    SELECT ARRAY(SELECT jsonb_array_elements_text(operation->'params')) INTO params;
    statement := format(statement, VARIADIC params);
    IF NOT read_only THEN PERFORM pg_advisory_xact_lock(1413567042); END IF;
${catalogWrites?`    IF write_call THEN
      EXECUTE statement INTO changed;
      rows := '[]'::jsonb;
    ELS`:'    '}IF read_only OR returns_rows THEN
      IF returns_rows THEN
        EXECUTE 'WITH changed AS (' || statement || ') SELECT coalesce(jsonb_agg(changed), ''[]''::jsonb) FROM changed' INTO rows;
      ELSE
        EXECUTE 'SELECT coalesce(jsonb_agg(result), ''[]''::jsonb) FROM (' || statement || ') AS result' INTO rows;
      END IF;
      changed := CASE WHEN returns_rows THEN jsonb_array_length(rows) ELSE 0 END;
    ELSE
      EXECUTE statement;
      GET DIAGNOSTICS changed = ROW_COUNT;
      rows := '[]'::jsonb;
    END IF;
    results := results || jsonb_build_array(jsonb_build_object('results', rows, 'meta', jsonb_build_object('changes', changed)));
  END LOOP;
  RETURN results;
END;
$gateway$;
REVOKE ALL ON FUNCTION public.${functionName}(jsonb) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA tavernaculo TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tavernaculo TO service_role;
GRANT EXECUTE ON FUNCTION public.${functionName}(jsonb) TO service_role;
`;
if(process.argv.includes('--statements')) console.log(JSON.stringify(statements));
else if(relational) console.log(gateway);
else writeFileSync('supabase/migrations/20261211145000_tavernaculo_backup_gateway.sql',gateway);
