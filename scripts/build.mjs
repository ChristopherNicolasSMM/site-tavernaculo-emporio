import { readFile, mkdir, writeFile, readdir } from 'node:fs/promises';
const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const data = async file => (await readFile(new URL('../assets/' + file + '.webp', import.meta.url))).toString('base64');
const files = await readdir(new URL('../assets/', import.meta.url));
const entries = await Promise.all(files.filter(file => file.endsWith('.webp')).map(async file => {
  const name = file.slice(0, -5);
  return [name, await data(name)];
}));
const web = {};
for (const file of ['index.html', 'style.css', 'app.js', 'catalog-excel.js']) web[file] = await read('web/' + file);
web['exceljs.js'] = await read('node_modules/exceljs/dist/exceljs.min.js');
await mkdir('dist/server', {recursive: true});
await mkdir('dist/.openai', {recursive: true});
const source = 'const catalog = ' + await read('catalog.json') + ';\nconst images = ' + JSON.stringify(Object.fromEntries(entries)) + ';\nconst web = ' + JSON.stringify(web) + ';\n';
const infinitePaySource = await read('worker/infinitepay.mjs');
const orderEmailSource = await read('worker/order-email.mjs');
await writeFile('dist/server/index.js', source + infinitePaySource + '\n' + orderEmailSource + '\n' + await read('worker/index.js'));
await writeFile('dist/.openai/hosting.json', await read('.openai/hosting.json'));
