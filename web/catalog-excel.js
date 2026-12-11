(() => {
  const columns = [
    ['id','SKU'], ['name','Nome'], ['brand','Marca'], ['category','Categoria'],
    ['style','Estilo'], ['profile','Perfil de sabor'], ['description','Descrição'],
    ['price','Preço (R$)'], ['promo','Promoção (R$)'], ['ebc','EBC estimado'],
    ['active','Visível'], ['inStock','Em estoque'], ['seasonal','Sazonal'],
    ['artwork','Arte do rótulo'], ['illustrative','Imagem ilustrativa'],
    ['pairings','Harmonizações'], ['photos','Fotos'], ['sensory','Notas sensoriais'],
    ['specs','Ficha técnica']
  ];
  const flags = new Set(['active','inStock','seasonal','artwork','illustrative']);
  const lists = new Set(['pairings','photos','sensory']);
  const lines = value => String(value??'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const isPrice = key => key==='price'||key==='promo';

  async function download(products) {
    const workbook=new ExcelJS.Workbook();
    const sheet=workbook.addWorksheet('Catálogo',{views:[{state:'frozen',ySplit:1}]});
    sheet.columns=columns.map(([key,header])=>({key,header,width:key==='description'?48:24}));
    sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:columns.length}};
    sheet.getRow(1).font={bold:true};
    for(const product of products){
      sheet.addRow(Object.fromEntries(columns.map(([key])=>{
        const value=product[key];
        if(flags.has(key)) return [key,(value??['active','inStock'].includes(key))?'Sim':'Não'];
        if(isPrice(key)) return [key,value==null?null:value/100];
        if(lists.has(key)) return [key,value?.join('\n')??''];
        if(key==='specs') return [key,value?.map(spec=>spec.label+': '+spec.val).join('\n')??''];
        return [key,value];
      })));
    }
    for(const key of ['price','promo']) sheet.getColumn(key).numFmt='0.00';
    const bytes=await workbook.xlsx.writeBuffer();
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='tavernaculo-catalogo.xlsx';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function decode(key,value) {
    if(flags.has(key)){
      const normalized=String(value??'').trim().toLowerCase();
      if(normalized==='') return undefined;
      if(['sim','true','1'].includes(normalized)) return true;
      if(['não','nao','false','0'].includes(normalized)) return false;
      throw new Error('Use Sim ou Não.');
    }
    if(isPrice(key)||key==='ebc'){
      if(value==null||String(value).trim()==='') return null;
      const raw=String(value).trim();
      if(!/^\d+(?:[.,]\d+)?$/.test(raw)) throw new Error('Informe um número válido.');
      const number=Number(raw.replace(',','.'));
      return isPrice(key)?Math.round(number*100):number;
    }
    if(lists.has(key)) return lines(value);
    if(key==='specs') return lines(value).map(line=>{
      const index=line.indexOf(':');
      if(index<1) throw new Error('Use campo: valor na ficha técnica.');
      return {label:line.slice(0,index).trim(),val:line.slice(index+1).trim()};
    });
    return String(value??'').trim();
  }

  async function read(file) {
    const workbook=new ExcelJS.Workbook();
    try { await workbook.xlsx.load(await file.arrayBuffer()); }
    catch { throw new Error('Não foi possível ler a planilha .xlsx.'); }
    const sheet=workbook.getWorksheet('Catálogo');
    if(!sheet) throw new Error('Use a aba Catálogo da planilha exportada.');
    const byHeader=new Map(columns.map(([key,header])=>[header,key]));
    const fields=new Map();
    sheet.getRow(1).eachCell((cell,index)=>{
      const key=byHeader.get(cell.text.trim());
      if(!key) return;
      if(fields.has(key)) throw new Error('Coluna duplicada: '+cell.text+'.');
      fields.set(key,index);
    });
    if(!fields.has('id')&&!['name','brand'].every(key=>fields.has(key))) {
      throw new Error('Inclua a coluna SKU ou as colunas Nome e Marca.');
    }
    const products=[];
    sheet.eachRow((row,index)=>{
      if(index===1 || ![...fields.values()].some(column=>row.getCell(column).text.trim())) return;
      if(products.length>=500) throw new Error('Divida a planilha em arquivos de até 500 produtos.');
      const product={};
      for(const [key,column] of fields){
        const {value,text}=row.getCell(column);
        try {
          if(value?.formula || value?.sharedFormula || value?.error) throw new Error('Use valores em vez de fórmulas.');
          // Um EBC vazio mantém o padrão anterior, inclusive o EBC vindo da ficha técnica.
          if(key==='ebc' && !text.trim()) continue;
          const decoded=decode(key,typeof value==='number'||typeof value==='boolean'?value:text);
          if(decoded!==undefined) product[key]=decoded;
        } catch(error) {
          throw new Error('Linha '+index+', '+columns.find(([name])=>name===key)[1]+': '+error.message);
        }
      }
      products.push(product);
    });
    return {format:'tavernaculo-catalog',version:1,products};
  }

  window.catalogExcel={download,read};
})();
