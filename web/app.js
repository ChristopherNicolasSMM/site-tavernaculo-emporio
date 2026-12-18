const main = document.querySelector('#main');
const toast = document.querySelector('#toast');
const fmt = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const money = cents => fmt.format(cents/100);
const brands = ['Brasiliano','Valirian','S2M Bebidas','Tavernáculo'];
const categories = ['Cervejas','Outras bebidas','Gastronomia','Acessórios de bar'];
const tones = {'Brasiliano':'#526038','Valirian':'#744039','S2M Bebidas':'#755130','Tavernáculo':'#665232'};
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let store = {products:[],backgrounds:{}};
let cart;
try { cart = JSON.parse(localStorage.getItem('tavernaculo-cart')) || {}; } catch { cart = {}; }
let toastTimer;
function announce(text) {
  clearTimeout(toastTimer);
  toast.textContent=text;
  toastTimer=setTimeout(()=>toast.textContent='',3100);
}
function syncCart() {
  localStorage.setItem('tavernaculo-cart',JSON.stringify(cart));
  document.querySelector('#bag-count').textContent=Object.values(cart).reduce((n,q)=>n+q,0);
}
syncCart();
let excelLoading;
function loadCatalogExcel() {
  const loadScript = src => new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;
    script.onload=resolve;
    script.onerror=()=>reject(new Error('Não foi possível carregar o leitor de planilhas.'));
    document.head.append(script);
  });
  excelLoading??=(async()=>{
    if(!window.ExcelJS) await loadScript('/exceljs.js');
    await loadScript('/catalog-excel.js');
    return window.catalogExcel;
  })().catch(error=>{excelLoading=undefined;throw error;});
  return excelLoading;
}
async function api(path,method='GET',data) {
  const headers={};
  if(data) headers['Content-Type']='application/json';
  const response=await fetch('/api/'+path,{method,headers,body:data?JSON.stringify(data):undefined});
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error || 'Falha ao carregar.'),{status:response.status});
  return result;
}
const priceOf = p => p.promo??p.price;
function price(p) {
  if(p.price===null) return 'Preço a confirmar';
  return (p.promo===null?'':'<del>'+money(p.price)+'</del>')+money(priceOf(p));
}
const productURL = p => '/produto/'+encodeURIComponent(p.id);
function visual(p,index=0) {
  return '<div class="visual" style="--tone:'+tones[p.brand]+'">'+
    (p.photos[index]?'<img src="'+esc(p.photos[index])+'" alt="'+esc(p.name)+(p.illustrative?' — imagem ilustrativa':p.artwork?' — arte do rótulo':' — foto '+(index+1))+'" loading="lazy">'+(p.illustrative?'<span>Imagem ilustrativa</span>':p.artwork?'<span>Arte do rótulo</span>':''):
    (['Cervejas','Outras bebidas'].includes(p.category)?'<div class="bottle" aria-hidden="true"><b>✦</b></div>':'')+'<span>Foto em breve</span>')+'</div>';
}
const canBuy = p => Boolean(p && p.inStock!==false && p.price!==null);
function productBadges(p) {
  const labels = [
    ...(p.seasonal ? ['<span class="product-badge seasonal">Sazonal</span>'] : []),
    ...(p.inStock===false ? ['<span class="product-badge sold-out">Fora de estoque</span>'] : [])
  ];
  return labels.length ? '<div class="product-badges">'+labels.join('')+'</div>' : '';
}
function card(p) {
  return '<article class="card"><a href="'+productURL(p)+'" aria-label="Ver '+esc(p.name)+'">'+visual(p)+'</a><div class="card-body"><p class="eyebrow">'+esc(p.brand)+'</p>'+productBadges(p)+'<h3><a href="'+productURL(p)+'">'+esc(p.name)+'</a></h3><p class="muted">'+esc(p.style||p.category)+'</p><p class="description">'+esc(p.description.split('\n\n')[0])+'</p><div class="card-price">'+price(p)+'</div><div class="card-actions"><a class="button" href="'+productURL(p)+'">Ver detalhes</a>'+(canBuy(p)?'<button class="primary" data-add="'+esc(p.id)+'">Adicionar</button>':'')+'</div></div></article>';
}
function cards(items) {
  return items.length?items.map(card).join(''):'<p class="muted">Nenhum produto encontrado.</p>';
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-add]');
  if(!button) return;
  const id=button.dataset.add;
  const p=store.products.find(item=>item.id===id);
  if(!canBuy(p)) return;
  if((cart[id]||0)>=30) return announce('Quantidade máxima atingida.');
  cart[id]=(cart[id]||0)+1;
  syncCart();
  announce(p.name+' foi adicionado à sacola.');
});
function searchMatches(query, fields) {
  const text = norm(fields.filter(Boolean).join(' '));
  return norm(query).trim().split(/\s+/).every(word => text.includes(word));
}
const homeDefaults = {
  title:'A vitrine do Tavernáculo',
  description:'Explore bebidas artesanais de diferentes marcas e os petiscos congelados do Tavernáculo. Encontre a próxima harmonização para a sua mesa.',
  cta:'Ver catálogo'
};
function homeCover(home, preview=false) {
  return `<section class="hero home-cover">
    ${home.image ? '<img class="home-cover-image" src="'+esc(home.image)+'" alt="">' : ''}
    <div class="wrap">
      <p class="kicker">Cervejas e bebidas artesanais</p>
      <${preview?'h3':'h1'}>${esc(home.title||homeDefaults.title)}</${preview?'h3':'h1'}>
      <p>${esc(home.description||homeDefaults.description)}</p>
      <div class="actions">${preview?'<span class="button primary">'+esc(home.cta||homeDefaults.cta)+'</span>':'<a class="button primary" href="#catalogo">'+esc(home.cta||homeDefaults.cta)+'</a><a class="button" href="/mapa">Explorar mapa de sabores</a>'}</div>
    </div>
  </section>`;
}
function aboutPage() {
  document.title='Sobre o Tavernáculo';
  document.querySelector('header a[href="/sobre"]').setAttribute('aria-current','page');
  page(`<section class="home-cover about-cover">
    <img class="home-cover-image" src="/media/bg-tavernaculo" alt="">
    <div class="wrap section"><p class="kicker">Onde o rústico é sagrado</p>
      <h1>Sobre o Tavernáculo</h1>
      <p>O Tavernáculo reúne bebidas artesanais e petiscos para compartilhar à mesa. A proposta é descobrir novos sabores, conhecer quem está por trás de cada rótulo e encontrar uma boa harmonização para cada ocasião.</p>
    </div>
  </section>
  <section class="wrap section">
    <h2>As marcas da casa</h2>
    <p>Explore as cervejas da Brasiliano e da Valirian, as bebidas da S2M e a seleção de petiscos do Tavernáculo.</p>
    <div class="actions"><a class="button primary" href="/marcas">Conhecer as marcas</a><a class="button" href="/#catalogo">Ver catálogo</a></div>
  </section>`);
}
function shop() {
  const home=store.home??{};
  const featured=(home.featured??[]).map(id=>store.products.find(product=>product.id===id)).filter(Boolean);
  main.innerHTML = `${homeCover(home)}
    ${featured.length?'<section class="wrap section"><h2>Destaques</h2><div class="grid">'+cards(featured)+'</div></section>':''}
    <section id="catalogo" class="wrap section">
      <h2>Catálogo</h2>
      <div class="catalog-tools">
        <div class="catalog-search">
          <label for="catalog-query">Buscar no catálogo</label>
          <div class="search-box"><input id="catalog-query" type="search" placeholder="Ex.: Sussuarana, Valirian, IPA" autocomplete="off"></div>
          <div id="suggestions" class="suggestions" hidden></div>
        </div>
        <label>Categoria<select id="catalog-category"></select></label>
        <label>Marca<select id="catalog-brand"></select></label>
      </div>
      <label class="check stock-filter"><input type="checkbox" id="catalog-stock"> Mostrar apenas produtos em estoque</label>
      <div class="catalog-summary"><p id="count" class="muted" role="status"></p><div id="applied" class="applied"></div></div>
      <div class="grid" id="results"></div>
    </section>`;
  const input = main.querySelector('#catalog-query');
  const category = main.querySelector('#catalog-category');
  const brand = main.querySelector('#catalog-brand');
  const stock = main.querySelector('#catalog-stock');
  stock.checked = false;
  const suggestions = main.querySelector('#suggestions');
  const applied = main.querySelector('#applied');
  const controls = [input, category, brand];
  const params = new URLSearchParams(location.search);
  function options(select, items, defaultLabel) {
    select.innerHTML = '<option value="">' + defaultLabel + '</option>' + items.map(item => '<option>' + esc(item) + '</option>').join('');
  }
  options(category, categories.filter(value => store.products.some(p => p.category === value)), 'Todas as categorias');
  options(brand, brands.filter(value => store.products.some(p => p.brand === value)), 'Todas as marcas');
  input.value = params.get('q') || '';
  category.value = [...category.options].some(o => o.value === params.get('categoria')) ? params.get('categoria') : '';
  brand.value = [...brand.options].some(o => o.value === params.get('marca')) ? params.get('marca') : '';
  function update(showSuggestions = false) {
    const query = input.value.trim();
    const items = store.products.filter(p =>
      (!category.value || p.category === category.value) && (!brand.value || p.brand === brand.value) && (!stock.checked || p.inStock!==false) &&
      searchMatches(query, [p.name, p.brand, p.style, p.category, p.description, p.profile, ...(p.sensory || [])])
    );
    const nameMatches = query.length > 1 ? items.filter(p => searchMatches(query, [p.name, p.style, p.brand])).slice(0, 4) : [];
    suggestions.innerHTML = nameMatches.map(p => '<a href="' + productURL(p) + '"><strong>' + esc(p.name) + '</strong><small>' + esc(p.brand + ' · ' + (p.style || p.category)) + '</small></a>').join('');
    suggestions.hidden = !showSuggestions || !nameMatches.length;
    main.querySelector('#count').textContent = items.length + (items.length === 1 ? ' produto' : ' produtos');
    applied.innerHTML = controls.map((control, i) => control.value ? '<button type="button" data-clear="' + i + '" aria-label="Remover ' + esc(control.value) + '">' + esc(control.value) + ' <span aria-hidden="true">×</span></button>' : '').join('') + (stock.checked ? '<button type="button" data-clear-stock aria-label="Remover filtro Em estoque">Em estoque <span aria-hidden="true">×</span></button>' : '');
    main.querySelector('#results').innerHTML = items.length ? cards(items) : '<div class="empty-state"><h3>Nenhum produto encontrado</h3><p>Tente outro nome ou estilo, ou limpe os filtros para ampliar a busca.</p><button type="button" id="reset-catalog">Limpar busca e filtros</button></div>';
    const url = new URL(location.href);
    ['q','categoria','marca'].forEach((key, i) => {
      const value = controls[i].value.trim();
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    });
    if (url.href !== location.href) history.replaceState(null, '', url);
    main.querySelector('#reset-catalog')?.addEventListener('click', () => {
      controls.forEach(control => control.value = '');
      stock.checked = false;
      update();
      input.focus();
    });
  }
  input.addEventListener('input', () => update(true));
  input.addEventListener('focus', () => update(true));
  [category, brand, stock].forEach(control => control.addEventListener('change', () => update()));
  main.querySelector('.catalog-search').addEventListener('focusout', event => {
    if (!event.currentTarget.contains(event.relatedTarget)) suggestions.hidden = true;
  });
  main.querySelector('.catalog-search').addEventListener('keydown', event => {
    if (event.key === 'Escape' && !suggestions.hidden) {
      event.preventDefault();
      input.focus();
      suggestions.hidden = true;
    }
    if (event.key === 'ArrowDown' && event.target === input && !suggestions.hidden) {
      event.preventDefault();
      suggestions.querySelector('a')?.focus();
    }
    if (event.key === 'Enter' && event.target === input) {
      suggestions.hidden = true;
      main.querySelector('#count').scrollIntoView({block:'nearest'});
    }
  });
  applied.addEventListener('click', event => {
    if(event.target.closest('[data-clear-stock]')){
      stock.checked=false;
      stock.focus();
      update();
      return;
    }
    const button = event.target.closest('[data-clear]');
    if (!button) return;
    const control = controls[Number(button.dataset.clear)];
    control.value = '';
    control.focus();
    update();
  });
  update();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
function page(content) {
  main.innerHTML='<div class="wrap page"><a class="crumb" href="/#catalogo">‹ Catálogo</a>'+content+'</div>';
}
const brandPages = [
  {
    slug:'brasiliano', name:'Brasiliano', kind:'Cervejaria artesanal',
    image:'/media/bg-brasiliano', title:'Cerveja feita de raízes',
    intro:'Uma cervejaria de Ribeirão Preto que explora ingredientes brasileiros e os sabores de diferentes regiões do país.',
    sections:[
      ['Ingredientes com origem','O Saaz brasileiro da Sussuarana, a mandioca que inspira a Capibeer e a dupla de maracujá e pitaya da Maracutaya mostram caminhos diferentes para traduzir o Brasil no copo.'],
      ['Da cerveja à mesa','A linha vai de uma lager leve e seca a cervejas frutadas e de fermentação mista. Milho, peixes, queijos e petiscos regionais entram nas sugestões de harmonização de cada rótulo.']
    ]
  },
  {
    slug:'valirian', name:'Valirian', kind:'Nanocervejaria artesanal',
    image:'/media/bg-valirian', title:'Fermento & Honra',
    intro:'Cervejas artesanais de lotes limitados, com técnica cervejeira e rótulos inspirados em fantasia, RPG de mesa e tavernas medievais.',
    sections:[
      ['Da Molino à Valirian','A história começa em 2014 com a Cervejaria Molino, que encerrou suas atividades em 2020. Em 2023, a Valirian retomou essa trajetória como nanocervejaria, dando a cada receita um estilo e uma história próprios.'],
      ['A técnica e a história de cada rótulo','Maltes selecionados, água ajustada e fermentação controlada fazem parte do processo da marca. Nomes como Sangue de Druida, Guarda Real e Juramento do Aventureiro dão identidade a estilos cervejeiros distintos.']
    ]
  },
  {
    slug:'s2m-bebidas', name:'S2M Bebidas', kind:'Bebidas artesanais',
    image:'/media/bg-s2m', title:'Frutas, mel e fermentação',
    intro:'Uma marca com bebidas que vão do hidromel e da cidra aos vinhos de fruta, refrigerantes artesanais e bitters.',
    sections:[
      ['Além da cerveja','Pera, tamarindo e mel dão origem a bebidas com diferentes níveis de acidez, dulçor e intensidade. Os refrigerantes artesanais e os bitters ampliam as opções à mesa e nos coquetéis.']
    ]
  },
  {
    slug:'tavernaculo', name:'Tavernáculo', kind:'Empório e produtos autorais',
    image:'/media/bg-tavernaculo', title:'Onde o rústico é sagrado',
    intro:'Um empório de bebidas artesanais e petiscos que levam os sabores da taverna para a mesa de casa.',
    sections:[
      ['Petiscos da casa','O Bolinho de Malte Defumado aproveita o bagaço da brassagem. A linha de congelados inclui também mandioca com carne seca, rabada com milho e linguiça com queijo meia cura.']
    ]
  }
];
function brandURL(name) {
  const brand=brandPages.find(entry=>entry.name===name);
  return brand ? '/marcas/'+brand.slug : '/marcas';
}
function brandsPage(slug) {
  document.querySelector('header a[href="/marcas"]').setAttribute('aria-current','page');
  if(slug===undefined) {
    document.title='Marcas | Tavernáculo';
    main.innerHTML=`
      <section class="wrap section brands-directory">
        <h1>Marcas do empório</h1>
        <p>Conheça as cervejarias, as bebidas artesanais e os petiscos da casa.</p>
        <div class="brand-grid">${brandPages.map(brand=>`
          <article class="brand-tile">
            <a href="${brandURL(brand.name)}" class="brand-image" aria-label="Conhecer ${esc(brand.name)}">
              <img src="${brand.image}" alt="" loading="lazy">
            </a>
            <div class="brand-tile-content"><p class="eyebrow">${esc(brand.kind)}</p><h2>${esc(brand.name)}</h2><p>${esc(brand.intro)}</p>
              <a class="button" href="${brandURL(brand.name)}">Conhecer ${esc(brand.name)}</a>
            </div>
          </article>`).join('')}</div>
      </section>`;
    return;
  }
  const brand=brandPages.find(entry=>entry.slug===slug);
  if(!brand) {
    main.innerHTML='<section class="wrap section"><h1>Marca indisponível</h1><a class="button" href="/marcas">Ver todas as marcas</a></section>';
    return;
  }
  document.title=brand.name+' | Tavernáculo';
  const items=store.products.filter(p=>p.brand===brand.name);
  main.innerHTML=`
    <section class="brand-hero"><img src="${brand.image}" alt="" fetchpriority="high">
      <div class="wrap brand-hero-content"><a class="crumb" href="/marcas">‹ Todas as marcas</a>
        <p class="kicker">${esc(brand.kind)}</p><h1>${esc(brand.name)}</h1>
        <p class="brand-heading">${esc(brand.title)}</p><p>${esc(brand.intro)}</p>
        ${items.length?'<a class="button primary" href="#produtos-da-marca">Ver produtos</a>':''}
      </div>
    </section>
    <div class="wrap section">
      <div class="brand-story">${brand.sections.map(([title,body])=>`<section><h2>${esc(title)}</h2><p>${esc(body)}</p></section>`).join('')}</div>
      <section id="produtos-da-marca"><h2>Produtos no catálogo</h2><div class="grid">${cards(items)}</div></section>
    </div>`;
  if(location.hash==='#produtos-da-marca') main.querySelector('#produtos-da-marca').scrollIntoView();
}
const beerColors = [
  [0, 'Amarelo-palha', '#f5e4a0'],
  [4, 'Amarelo-palha', '#f5d75f'],
  [8, 'Dourada', '#e9aa2e'],
  [13, 'Dourada', '#d98a18'],
  [18, 'Âmbar', '#c16917'],
  [24, 'Cobre avermelhado', '#a03c18'],
  [32, 'Cobre avermelhado', '#79270f'],
  [42, 'Castanha', '#582710'],
  [60, 'Castanha escura', '#38190d'],
  [90, 'Quase preta', '#22120d']
];
function beerEbc(product) {
  if (product.category !== 'Cervejas') return null;
  if (product.ebc !== undefined) return product.ebc;
  const value = product.specs?.find(spec => spec.label.trim().toUpperCase() === 'EBC')?.val;
  const number = value?.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:EBC)?$/i)?.[1];
  return number === undefined ? null : Number(number.replace(',', '.'));
}
function beerColorBadge(ebc) {
  if (!Number.isFinite(ebc) || ebc < 0) return '';
  const upperIndex = beerColors.findIndex(stop => stop[0] > ebc);
  const low = beerColors[upperIndex < 0 ? beerColors.length - 1 : upperIndex - 1];
  const high = upperIndex < 0 ? low : beerColors[upperIndex];
  const mix = high[0] === low[0] ? 0 : (ebc - low[0]) / (high[0] - low[0]);
  const color = '#' + [1,3,5].map(index => {
    const a = parseInt(low[2].slice(index,index+2),16);
    const b = parseInt(high[2].slice(index,index+2),16);
    return Math.round(a + (b-a)*mix).toString(16).padStart(2,'0');
  }).join('');
  return `<div class="beer-color">
    <svg class="beer-glass" width="78" height="120" viewBox="0 0 80 124" aria-hidden="true">
      <defs>
        <linearGradient id="beer-shade"><stop stop-color="#210b02" stop-opacity=".65"/><stop offset=".35" stop-color="#260a02" stop-opacity=".19"/><stop offset=".77" stop-color="#ffd379" stop-opacity=".27"/><stop offset="1" stop-color="#210b02" stop-opacity=".65"/></linearGradient>
        <linearGradient id="beer-foam" x2="0" y2="1"><stop stop-color="#fff7e7"/><stop offset="1" stop-color="#d3a775"/></linearGradient>
      </defs>
      <ellipse cx="40" cy="117" rx="25" ry="4" fill="#070301" opacity=".5"/>
      <path d="M9 18 Q40 12 71 18 L61 103 Q60 114 55 115 Q40 119 25 115 Q20 114 19 103Z" fill="#f6e3ce" fill-opacity=".15" stroke="#e7cdb0" stroke-opacity=".75"/>
      <path d="M11 21 Q40 17 69 21 L59 103 Q58 109 54 110 Q40 113 26 110 Q22 109 21 103Z" fill="${color}"/>
      <path d="M11 21 Q40 17 69 21 L59 103 Q58 109 54 110 Q40 113 26 110 Q22 109 21 103Z" fill="url(#beer-shade)"/>
      <path d="M10 20 Q9 13 17 12 Q21 6 29 9 Q38 3 47 8 Q55 5 61 10 Q70 10 71 20 L69 31 Q41 36 12 31Z" fill="url(#beer-foam)"/>
      <path d="M16 23 L25 101 M65 25 L57 101 M25 112 Q40 116 55 112" fill="none" stroke="#fff2d7" stroke-opacity=".54" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M20 36 L26 76" stroke="#fff9e7" stroke-opacity=".19" stroke-width="4" stroke-linecap="round"/>
    </svg>
    <div><strong>Cor no copo</strong><span>${low[1]}</span><small>${ebc.toLocaleString('pt-BR')} EBC · estimativa</small></div>
  </div>`;
}
const sensoryAxes = ['Malte', 'Amargor', 'Dulçor', 'Frutado', 'Floral', 'Corpo'];

// Estimates inferred from the published descriptions. Null means unrated.
const sensoryProfiles = {
  'bem-te-bebi': [3, 3, null, null, 1, 2],
  sussuarana: [2, 1, null, null, 1, 2],
  'anao-da-montanha': [4, null, null, null, null, null],
  druida: [3, 1, 2, null, null, 2],
  elixir: [null, 0.5, null, 5, 2, 2],
  'festa-da-colheita': [4, null, null, null, null, null],
  'garra-de-basilisco': [null, 4, null, null, null, null],
  juramento: [2, 3, null, null, null, null],
  maracutaya: [null, null, null, 4, null, 2.5],
  nefertari: [null, null, null, 3, null, 2],
  orvalho: [null, null, null, 3, null, 2],
  'pacto-das-sombras': [4, null, null, null, null, null],
  'selo-dos-tres-reinos': [null, null, null, 3, null, null],
  tempestade: [null, null, null, 3, null, 2.5]
};

function sensoryRadar(product) {
  if (product.category !== 'Cervejas') return '';
  const scores = Object.hasOwn(sensoryProfiles, product.id)
    ? sensoryProfiles[product.id]
    : sensoryAxes.map(() => null);

  const point = (index, value) => {
    const angle = index * Math.PI / 3 - Math.PI / 2;
    const radius = 32 * value / 5;
    return [50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius];
  };
  const position = (index, value) => point(index, value).map(n => n.toFixed(3) + '%');
  const polygon = values => values.map((value, index) => position(index, value).join(' ')).join(',');
  const grid = [5, 4, 3, 2, 1].map(level => {
    const outer = polygon(sensoryAxes.map(() => level));
    const inner = polygon(sensoryAxes.map(() => level - 0.04));
    const border = outer + ',' + outer.split(',')[0] + ',' + inner.split(',').reverse().join(',') + ',' + inner.split(',').at(-1);
    return '<span class="radar-grid" style="clip-path:polygon(evenodd,' + border + ')"></span>';
  }).join('');
  const axes = sensoryAxes.map((axis, index) => {
    const [left, top] = position(index, 7);
    return '<span class="radar-axis-label" style="left:' + left + ';top:' + top + '">' + axis + '</span>';
  }).join('');
  const markers = scores.map((score, index) => {
    if (score === null) return '';
    const [left, top] = position(index, score);
    return '<span class="radar-marker" style="left:' + left + ';top:' + top + '"></span>';
  }).join('');
  const area = scores.every(score => score !== null)
    ? '<span class="radar-area" style="clip-path:polygon(' + polygon(scores) + ')"></span>'
    : '';
  const labels = sensoryAxes.map((axis, index) => {
    const score = scores[index];
    return '<li><span>' + axis + '</span><strong>' +
      (score === null ? 'Sem nota' : String(score).replace('.', ',') + '/5') + '</strong></li>';
  }).join('');

  return '<section class="sensory-profile"><h3>Perfil sensorial</h3>' +
    '<p class="muted">Intensidade de 0 a 5. Estimativa baseada na descrição da cerveja.</p>' +
    '<div class="sensory-layout"><div class="sensory-radar" aria-hidden="true">' +
    grid + area + markers + axes + '</div><ul class="sensory-scores">' + labels + '</ul></div></section>';
}

function product(id) {
  const p=store.products.find(p=>p.id===id);
  if(!p) return page('<h1>Produto indisponível</h1>');
  const bg=store.backgrounds[p.brand];
  main.classList.add('product-page');
  if(bg) main.style.setProperty('--back','url('+JSON.stringify(bg)+')');
  page('<div class="product"><div><div id="gallery">'+visual(p)+'</div>'+(p.photos.length>1?'<div class="specs"><button id="prev" aria-label="Foto anterior">‹</button><span id="photo-count" aria-live="polite">1 de '+p.photos.length+'</span><button id="next" aria-label="Próxima foto">›</button></div>':'')+'</div><div><p class="kicker"><a href="'+brandURL(p.brand)+'">'+esc(p.brand)+'</a></p>'+productBadges(p)+'<h1>'+esc(p.name)+'</h1><p class="muted">'+esc(p.style)+'</p><p>'+p.description.split('\n\n').map(esc).join('</p><p>')+'</p><div class="specs">'+(p.specs||[]).map(s=>'<span>'+esc(s.label)+' '+esc(s.val)+'</span>').join('')+'</div>'+beerColorBadge(beerEbc(p))+'<p class="totals">'+price(p)+'</p>'+(canBuy(p)?'<button class="primary" data-add="'+esc(p.id)+'">Adicionar à sacola</button>':p.inStock===false?'':'<p class="muted">Disponibilidade para pedidos em breve.</p>')+(p.category==='Gastronomia'?'<p><a class="button" href="/mapa?q='+encodeURIComponent(p.name)+'">O que beber com este petisco?</a></p>':'')+sensoryRadar(p)+(p.sensory?.length?'<h3>Notas sensoriais</h3><p class="muted">'+p.sensory.map(esc).join(' · ')+'</p>':'')+(p.pairings.length?'<h3 style="margin-top:1.5rem">Harmonizações</h3><div class="specs">'+p.pairings.map(s=>'<span>'+esc(s)+'</span>').join('')+'</div>':'')+'</div></div>');
  let index=0;
  function slide(step){
    index=(index+step+p.photos.length)%p.photos.length;
    main.querySelector('#gallery').innerHTML=visual(p,index);
    main.querySelector('#photo-count').textContent=(index+1)+' de '+p.photos.length;
  }
  if(p.photos.length>1){
    main.querySelector('#prev').onclick=()=>slide(-1);
    main.querySelector('#next').onclick=()=>slide(1);
  }
}
const pairingFamilies = [
  {id:'cerveja', label:'Cerveja', note:'Comece pela intensidade do prato. O malte pode acompanhar a tostagem, e a acidez ou a carbonatação podem refrescar entre bocados. Molho e tempero costumam pesar mais na escolha que a proteína.'},
  {id:'cidra', label:'Cidra', note:'Observe acidez, doçura, taninos e carbonatação. Uma cidra seca e viva pode acompanhar frituras e carne suína. Uma cidra mais intensa ou doce pode sustentar queijos fortes.'},
  {id:'hidromel', label:'Hidromel', note:'O mel pode aparecer mesmo em um hidromel seco. Versões secas, semissecas e doces pedem combinações diferentes. Confirme a versão antes de escolher.'},
  {id:'cachaca', label:'Cachaça', note:'A intensidade alcoólica e o tipo de madeira influenciam a escolha. Experimente uma branca leve com petiscos delicados e uma envelhecida mais encorpada com pratos tostados ou queijos intensos.'}
];
const pairingDishes = [
  {id:'petiscos', title:'Petiscos e frituras', terms:/bolinho|fritur|\bfrit[oa]s?\b|pastel|torresmo|chips|croquete|empanad/, tips:[
    ['cerveja','Pale Lager ou Witbier','Refrescância','A carbonatação faz contraste com o empanado e refresca o paladar entre as mordidas.',/pale lager|witbier/],
    ['cidra','Cidra seca e viva','Contraste','Acidez e borbulhas equilibram a sensação de gordura da fritura. Confira se a versão é seca.'],
    ['cachaca','Cachaça branca leve','Equilíbrio','Uma branca delicada mantém o sabor de petiscos como bolinho de bacalhau em evidência.',/\bbranca\b/]
  ]},
  {id:'grelhados', title:'Carnes e churrasco', terms:/churrasco|costela|rabada|carne|cordeiro|lingui|hamburg|suin|porco|grelhad/, tips:[
    ['cerveja','Amber Ale ou Irish Red Ale','Semelhança','Notas tostadas e carameladas do malte acompanham a crosta das carnes grelhadas.',/amber ale|irish red ale|kentucky common/],
    ['cidra','Cidra seca com carne suína','Contraste','A acidez refresca entre bocados, e a maçã conversa com o sabor da carne suína.'],
    ['cachaca','Cachaça envelhecida','Semelhança','Um perfil de madeira e especiarias pode acompanhar a tostagem de carnes de sabor intenso.',/envelhecid|carvalho|amburana/]
  ]},
  {id:'mar', title:'Peixes e frutos do mar', terms:/ceviche|peixe|tilapia|camarao|bacalhau|frutos do mar|moqueca|ostra|sushi/, tips:[
    ['cerveja','Witbier, Weissbier ou Pale Lager','Equilíbrio','Corpo leve preserva a delicadeza do prato. Em marinadas cítricas, procure uma cerveja com frescor ou notas de fruta.',/witbier|weissbier|pale lager|fruit beer/],
    ['hidromel','Hidromel seco e delicado','Equilíbrio','Uma versão seca e leve acompanha peixes delicados sem sobrepor os sabores.'],
    ['cachaca','Cachaça branca de perfil leve','Equilíbrio','Uma versão leve pode acompanhar peixe ou frutos do mar com pouco molho.',/\bbranca\b/]
  ]},
  {id:'queijos', title:'Queijos e tábuas', terms:/queijo|gouda|cheddar|parmesao|gorgonzola|brie|requeijao|tabua/, tips:[
    ['cerveja','Lager para queijos frescos ou Amber Ale para curados','Equilíbrio','Acompanhe a intensidade do queijo. Malte mais presente pode sustentar a maturação e a tostagem de um queijo curado.',/pale lager|amber ale|best bitter/],
    ['cidra','Cidra com acidez para queijos cremosos','Contraste','A acidez destaca o frescor entre bocados. Para queijos fortes, experimente uma cidra mais intensa.'],
    ['hidromel','Hidromel doce com queijo azul','Contraste','O dulçor do mel contrasta com o sal e a intensidade do queijo azul.'],
    ['cachaca','Cachaça envelhecida com queijo curado','Equilíbrio','Uma versão de maior corpo pode acompanhar a intensidade de um queijo bem curado.',/envelhecid|carvalho|amburana/]
  ]},
  {id:'picantes', title:'Pratos picantes', terms:/picant|apimentad|pimenta|curry|taco|mexican|moqueca/, tips:[
    ['cerveja','Witbier ou Pale Lager de baixo amargor','Equilíbrio','Quando a pimenta domina, um perfil leve e de amargor contido deixa o tempero aparecer.',/witbier|pale lager/],
    ['cidra','Cidra semisseca','Contraste','Um pouco de doçura pode suavizar a percepção da ardência. Confira o dulçor e o teor alcoólico da versão.'],
    ['hidromel','Hidromel semisseco e leve','Contraste','Um toque de mel pode acompanhar a pimenta. Prefira uma versão leve se a ardência for intensa.']
  ]},
  {id:'doces', title:'Sobremesas', terms:/sobremesa|cheesecake|chocolate|\bdoce\b|bolo(?!inho)|torta|sorvete|goiabada/, tips:[
    ['cerveja','Fruit Beer com sobremesa cítrica','Semelhança','A fruta aproxima os aromas. Com sobremesas muito doces, prefira uma bebida de dulçor suficiente para acompanhar.',/fruit beer/],
    ['cidra','Cidra mais doce com sobremesa de maçã','Semelhança','Maçã e fruta assada criam afinidade. Uma cidra muito seca pode parecer mais ácida depois de um doce intenso.'],
    ['hidromel','Hidromel doce','Semelhança','O mel pode acompanhar frutas, castanhas e sobremesas. Considere o dulçor da bebida em relação ao do prato.'],
    ['cachaca','Cachaça envelhecida com notas doces ou tostadas','Semelhança','Notas de madeira podem acompanhar banana assada, baunilha ou chocolate, conforme a intensidade dos dois.',/envelhecid|carvalho|amburana/]
  ]}
];
function pairingFamily(item) {
  const text=norm(item.name+' '+item.style);
  if(item.category==='Cervejas') return 'cerveja';
  if(/\bcidra\b|\bcider\b/.test(text)) return 'cidra';
  if(/\bhidromel\b|\bmead\b/.test(text)) return 'hidromel';
  if(/\bcachaca\b/.test(text)) return 'cachaca';
  return '';
}
function dishSuggestions(drinks,dish,selectedFamily) {
  const tips=dish.tips.filter(([id])=>!selectedFamily||id===selectedFamily);
  const matches=[];
  for(const item of drinks){
    const family=pairingFamily(item);
    if(selectedFamily && family!==selectedFamily) continue;
    const listed=item.pairings.find(food=>dish.terms.test(norm(food)));
    const rule=tips.find(([id,,,,pattern])=>pattern&&family===id&&pattern.test(norm(item.style+' '+item.name)));
    if(listed||rule) matches.push({item,listed,note:rule?.[3]||'',priority:listed&&rule?3:listed?2:1});
  }
  matches.sort((a,b)=>b.priority-a.priority||Number(b.item.inStock!==false)-Number(a.item.inStock!==false));
  return {tips,matches};
}
function map() {
  const drinks=store.products.filter(p=>['Cervejas','Outras bebidas'].includes(p.category));
  const profiles=[...new Set(drinks.map(p=>p.profile).filter(Boolean))];
  const options={
    dish:pairingDishes.map(d=>[d.id,d.title]),
    taste:profiles.map(p=>[p,p]),
    family:pairingFamilies.map(f=>[f.id,f.label])
  };
  let route='', choice='', family=null;
  main.classList.add('flavor-page');
  page(`
    <div class="flavor-intro"><h1>Mapa de sabores</h1><p>Escolha o que vai à mesa ou explore uma bebida. Veja combinações de sabores e encontre rótulos do catálogo.</p></div>
    <div class="flavor-layout">
      <section class="flavor-guide" aria-label="Descoberta guiada"><div id="guide-step"></div></section>
      <aside class="flavor-search">
        <label for="flavor-query">Buscar no mapa</label>
        <div class="search-box"><input id="flavor-query" type="search" placeholder="Ex.: rabada, ceviche ou Witbier" autocomplete="off"></div>
        <details class="pairing-basics"><summary>Como funciona a harmonização?</summary>
          <p><strong>Equilibre a intensidade.</strong> Combine pratos delicados com bebidas leves e sabores marcantes com bebidas de presença semelhante.</p>
          <p><strong>Procure semelhanças.</strong> Malte tostado e carnes grelhadas podem destacar suas notas em comum.</p>
          <p><strong>Use o contraste.</strong> Acidez e carbonatação podem refrescar depois de um bocado gorduroso.</p>
        </details>
      </aside>
    </div>
    <section id="flavor-results" class="flavor-results" hidden>
      <div class="flavor-result-head"><div><h2 id="flavor-title"></h2><p id="flavor-count" class="muted" role="status"></p></div>
        <label id="pairing-family-label" hidden>Tipo de bebida<select id="pairing-family"></select></label>
      </div>
      <div id="pairing-suggestions"></div><div id="flavor-cards"></div>
    </section>
    <details class="pairing-sources"><summary>Referências do mapa</summary>
      <ul>
        <li><a href="https://cdn.brewersassociation.org/wp-content/uploads/2019/06/Craft-Beer-and-Food-Pairing-Guide.pdf" target="_blank" rel="noopener">Brewers Association · Cerveja e comida</a></li>
        <li><a href="https://ciderassociation.z2systems.com/np/viewDocument?id=4028e4e5686fe73d01689d0dfd440249&amp;orgId=ciderassociation" target="_blank" rel="noopener">American Cider Association · Cidra e comida</a></li>
        <li><a href="https://www.bjcp.org/style/2015/mead/" target="_blank" rel="noopener">BJCP · Hidromel tradicional</a></li>
        <li><a href="https://arquivos.ufrrj.br/arquivos/202320619173b638519208d6d3c7f0e0f/aula_CACHAA.pdf" target="_blank" rel="noopener">UFRRJ · Cachaça e harmonização</a></li>
      </ul>
    </details>`);
  const guide=main.querySelector('#guide-step');
  const input=main.querySelector('#flavor-query');
  const section=main.querySelector('#flavor-results');
  const title=main.querySelector('#flavor-title');
  const select=main.querySelector('#pairing-family');
  const guidance=main.querySelector('#pairing-suggestions');
  function drawGuide(focus=false) {
    const selected=options[route]?.find(([id])=>id===choice)?.[1];
    if(!route) guide.innerHTML=`<h2 tabindex="-1">Por onde você quer começar?</h2>
      <div class="flavor-paths">
        <button data-route="dish"><strong>Combinar com um prato</strong><span>Do petisco à sobremesa</span></button>
        <button data-route="family"><strong>Explorar por bebida</strong><span>Cerveja, cidra, hidromel ou cachaça</span></button>
      </div><button class="text-button" data-route="taste">Escolher pelo sabor</button>`;
    else if(!selected) {
      const prompts={dish:'O que vai à mesa?',taste:'Qual sabor você procura?',family:'Qual bebida quer conhecer?'};
      guide.innerHTML='<button class="text-button" data-back="start">Voltar</button><h2 tabindex="-1">'+prompts[route]+'</h2><div class="flavor-options">'+
        options[route].map(([id,label])=>'<button data-choice="'+esc(id)+'">'+esc(label)+'</button>').join('')+'</div>';
    } else guide.innerHTML='<h2 tabindex="-1">'+esc(selected)+'</h2><div class="actions"><button class="text-button" data-back="choices">Trocar escolha</button><button class="text-button" data-back="start">Recomeçar</button></div>';
    if(focus) guide.querySelector('h2').focus();
  }
  function tipCards(tips) {
    return '<div class="pairing-grid">'+tips.map(([id,style,method,reason])=>`
      <article class="pairing-tip"><p class="eyebrow">${pairingFamilies.find(f=>f.id===id).label} · ${esc(method)}</p>
        <h3>${esc(style)}</h3><p>${esc(reason)}</p></article>`).join('')+'</div>';
  }
  function productResults(matches) {
    if(!matches.length) return '<p class="muted">Nenhum rótulo do catálogo para esta seleção.</p>';
    return '<ul class="flavor-list">'+matches.map(({item:p,listed,note})=>`
      <li><a href="${productURL(p)}"><div class="flavor-image">${visual(p)}</div><div>
        <span class="eyebrow">${esc(p.brand)}</span><h3>${esc(p.name)}</h3><p class="muted">${esc(p.style||p.category)}</p>
        ${listed?'<p class="flavor-reason">Combina com '+esc(listed)+'</p>':''}
        ${note?'<p class="flavor-reason">'+esc(note)+'</p>':''}${productBadges(p)}
      </div><span class="flavor-detail">Ver rótulo</span></a></li>`).join('')+'</ul>';
  }
  function recommendations() {
    const query=input.value.trim();
    const normalized=norm(query);
    const specificDish=/\b(ceviche|moqueca|sushi)\b/.test(normalized)?'mar':
      /\b(picante|apimentado|curry)\b/.test(normalized)?'picantes':
      /\b(chocolate|cheesecake|sobremesa|sorvete)\b/.test(normalized)?'doces':'';
    const dish=query?(pairingDishes.find(d=>d.id===specificDish)||pairingDishes.find(d=>d.terms.test(normalized))):
      route==='dish'?pairingDishes.find(d=>d.id===choice):null;
    const beverage=query?pairingFamilies.find(f=>normalized.split(/\s+/).includes(norm(f.label))):
      route==='family'?pairingFamilies.find(f=>f.id===choice):null;
    const familyFilter=family??(dish?.tips.some(([id])=>id===beverage?.id)?beverage.id:'');
    const active=Boolean(query||choice);
    section.hidden=!active;
    if(!active) return;
    const showFamily=Boolean(dish);
    main.querySelector('#pairing-family-label').hidden=!showFamily;
    if(showFamily){
      select.innerHTML='<option value="">Todos os tipos</option>'+pairingFamilies.filter(f=>dish.tips.some(([id])=>id===f.id)).map(f=>'<option value="'+f.id+'">'+f.label+'</option>').join('');
      select.value=familyFilter;
    }
    const direct=query?drinks.filter(p=>searchMatches(query,[p.name,p.brand,p.style,p.profile,p.description,...p.pairings,...(p.sensory||[])])):null;
    let matches=[];
    guidance.replaceChildren();
    if(dish) {
      const result=dishSuggestions(drinks,dish,familyFilter);
      const exact=new Set((direct||[]).map(p=>p.id));
      matches=result.matches.sort((a,b)=>Number(exact.has(b.item.id))-Number(exact.has(a.item.id)));
      title.textContent=query?'Harmonizações para “'+query+'”':'Harmonizações para '+dish.title.toLowerCase();
      guidance.innerHTML=tipCards(result.tips);
    } else if(beverage) {
      title.textContent=beverage.label+' à mesa';
      const tips=pairingDishes.flatMap(d=>d.tips.filter(([id])=>id===beverage.id));
      guidance.innerHTML='<p class="pairing-note">'+esc(beverage.note)+'</p>'+tipCards(tips);
      matches=drinks.filter(p=>pairingFamily(p)===beverage.id).map(item=>({item,listed:item.pairings[0]}));
    } else {
      title.textContent=query?'Resultados da busca':'Rótulos que combinam';
      matches=(direct||drinks.filter(p=>p.profile===choice)).map(item=>({item,listed:query?item.pairings.find(food=>searchMatches(query,[food])):'',note:item.profile}));
    }
    main.querySelector('#flavor-count').textContent=matches.length+(matches.length===1?' rótulo no catálogo':' rótulos no catálogo');
    main.querySelector('#flavor-cards').innerHTML=productResults(matches);
  }
  guide.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    input.value='';
    family=null;
    if(button.dataset.route){route=button.dataset.route;choice='';}
    else if(button.dataset.choice) choice=button.dataset.choice;
    else {choice='';if(button.dataset.back==='start') route='';}
    drawGuide(true);
    recommendations();
  });
  input.addEventListener('input',()=>{family=null;recommendations();});
  select.addEventListener('change',()=>{family=select.value;recommendations();});
  input.value=new URLSearchParams(location.search).get('q')||'';
  drawGuide();
  recommendations();
}
const draftKey = user => 'tavernaculo-checkout:' + user.id;
const draftId = user => localStorage.getItem(draftKey(user));

function reconcileCart(user,orders) {
  if (!user) return null;
  const order=orders.find(item=>item.id===draftId(user));
  if (!order || order.status==='pending') return order;
  if (['paid','preparing','ready','completed'].includes(order.status)) {
    const latest=JSON.parse(localStorage.getItem('tavernaculo-cart')||'{}');
    for (const item of order.items) {
      const remainder=(latest[item.id]||0)-item.quantity;
      if(remainder>0) latest[item.id]=remainder;
      else delete latest[item.id];
    }
    cart=latest;
    syncCart();
  }
  localStorage.removeItem(draftKey(user));
  return null;
}

function payButton(id,label='Pagar online') {
  return '<div><button class="primary" data-pay-order="'+esc(id)+'">'+esc(label)+'</button><p role="status"></p></div>';
}

function bindPaymentButtons() {
  main.querySelectorAll('[data-pay-order]').forEach(button=>{
    button.onclick=async ()=>{
      const status=button.nextElementSibling;
      // Open from the click so the browser keeps the payment next to this tab.
      const checkoutTab=window.open('about:blank','_blank');
      if(checkoutTab) checkoutTab.opener=null;
      button.disabled=true;
      status.textContent='Preparando pagamento…';
      try {
        const result=await api('payments/infinitepay','POST',{id:button.dataset.payOrder});
        const link=document.createElement('a');
        link.href=result.url;
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.textContent='Abrir link de pagamento';
        status.replaceChildren('Link pronto. ',link);
        if(checkoutTab && !checkoutTab.closed) checkoutTab.location.replace(result.url);
      } catch(error) {
        if(checkoutTab && !checkoutTab.closed) checkoutTab.close();
        status.textContent=error.message;
        if(error.message.startsWith('Link expirado')){
          const link=document.createElement('a');
          link.href='/pagamento?order_nsu='+encodeURIComponent(button.dataset.payOrder);
          link.textContent='Ver opções do pedido';
          status.append(' ',link);
        }
      } finally {
        button.disabled=false;
      }
    };
  });
}

function pendingCheckout(order,onlinePayment,contact) {
  const payment=contact?'<p><a class="button" target="_blank" rel="noopener" href="https://wa.me/'+esc(contact)+'?text='+encodeURIComponent('Olá! Quero combinar o pagamento do pedido '+order.id)+'">Combinar pagamento no WhatsApp</a></p>':'';
  page('<h1>Aguardando pagamento</h1><section class="panel"><p>Pedido <strong>'+esc(order.id)+'</strong></p>'+
    '<ul>'+(order.items||[]).map(item=>'<li>'+item.quantity+' × '+esc(item.name)+'</li>').join('')+'</ul>'+
    '<p class="totals">'+money(order.total)+'</p>'+(onlinePayment?payButton(order.id):'')+payment+
    '<a class="button" href="/minha-conta">Acompanhar em Minha conta</a></section>');
  bindPaymentButtons();
}

function bag(user, retainedCoupon = ""){
  const rows=Object.entries(cart).map(([id,q])=>[store.products.find(p=>p.id===id),q,id]);
  if(!rows.length) return page('<h1>Sacola</h1><p>Sua sacola está vazia.</p><a class="button primary" href="/#catalogo">Explorar catálogo</a>');
  const available=rows.every(([p])=>canBuy(p));
  let subtotal=rows.reduce((sum,[p,q])=>sum+(canBuy(p)?priceOf(p)*q:0),0);
  let delivery={fee:0};
  let orderId=user?draftId(user)||crypto.randomUUID():null;
  let discount=null;
  const requestedItems=()=>Object.entries(cart).map(([id,quantity])=>({id,quantity}));
  page('<h1>Sacola</h1><div class="row"><section class="panel"><h2>Seu pedido</h2>'+rows.map(([p,q,id])=>'<div class="cart-row"><div><strong>'+esc(p?.name||'Produto indisponível')+'</strong><br><span class="muted">'+(canBuy(p)?money(priceOf(p))+' por unidade':p?.inStock===false?'Fora de estoque. Remova para continuar.':'Remova para continuar')+'</span></div><div class="actions">'+(canBuy(p)?'<input aria-label="Quantidade de '+esc(p.name)+'" data-qty="'+esc(id)+'" type="number" value="'+q+'" min="1" max="30">':'')+'<button data-remove="'+esc(id)+'" aria-label="Remover '+esc(p?.name||'item')+'">Remover</button></div></div>').join('')+'<div class="coupon-box"><label for="coupon-code">Cupom de desconto</label><div class="coupon-controls"><input id="coupon-code" placeholder="Digite o código" maxlength="30" value="'+esc(retainedCoupon)+'"><button type="button" id="apply-coupon">Aplicar</button></div><p id="coupon-status" role="status"></p></div><p class="totals" id="subtotal"></p><p id="discount"></p></section><section class="panel"><h2>Finalizar pedido</h2>'+(user?'':'<p class="muted">Entre na sua conta para finalizar e acompanhar seu pedido.</p><a class="button" href="/minha-conta">Entrar ou criar conta</a>')+'<form id="checkout" class="stack"><label>Seu nome<input name="name" required minlength="2" autocomplete="name"></label><label>Telefone com DDD<input name="phone" type="tel" required autocomplete="tel"></label><label>Recebimento<select name="method"><option value="pickup">Retirar no Tavernáculo</option>'+(store.delivery?'<option value="delivery">Entrega local</option>':'')+'</select></label><div id="delivery" hidden><div class="stack"><label>CEP<input name="cep" inputmode="numeric" autocomplete="postal-code" placeholder="00000-000"></label><button type="button" id="quote">Simular frete</button><label>Rua, número, bairro e complemento<input name="address" autocomplete="street-address"></label></div></div><p id="freight" class="muted"></p><p class="totals" id="total"></p><label class="check"><input name="adult" type="checkbox" required> Confirmo que tenho 18 anos ou mais.</label><p class="muted">O pagamento é combinado fora do site. O Tavernáculo confirma o recebimento pelo painel.</p><button class="primary" '+(available&&user?'':'disabled')+'>Registrar pedido</button><p class="message" role="status"></p></form></section></div>');
  const form=main.querySelector('form');
  const fields=form.elements;
  const message=form.querySelector('.message');
  const couponInput=main.querySelector('#coupon-code');
  const couponStatus=main.querySelector('#coupon-status');
  const applyCoupon=main.querySelector('#apply-coupon');
  for(const field of ['name','phone','cep','address']) fields[field].value=user?.profile?.[field]||'';
  function clearCoupon(){
    discount=null;
    couponStatus.textContent='';
    applyCoupon.textContent='Aplicar';
    if (user && !draftId(user)) orderId=crypto.randomUUID();
    totals();
  }
  couponInput.oninput=clearCoupon;
  couponInput.onkeydown=event=>{
    if(event.key==='Enter'){event.preventDefault();applyCoupon.click();}
  };
  applyCoupon.onclick=async()=>{
    if(discount){couponInput.value='';clearCoupon();return;}
    const code=couponInput.value.trim();
    if(!code){couponStatus.textContent='Informe o código do cupom.';return;}
    const items=requestedItems();
    applyCoupon.disabled=true;
    try{
      const applied=await api('coupon','POST',{code,items});
      if(!couponInput.isConnected || code!==couponInput.value.trim() || JSON.stringify(items)!==JSON.stringify(requestedItems())) return;
      discount=applied.discount;
      subtotal=applied.subtotal;
      couponStatus.textContent='Cupom '+discount.code+' aplicado.';
      applyCoupon.textContent='Remover';
      if (user && !draftId(user)) orderId=crypto.randomUUID();
      totals();
    } catch(error){couponStatus.textContent=error.message;}
    finally{applyCoupon.disabled=false;}
  };
  function totals(){
    main.querySelector('#subtotal').textContent='Subtotal '+money(subtotal);
    main.querySelector('#freight').textContent=delivery?'Frete '+money(delivery.fee):'Simule o frete para ver o total.';
    main.querySelector('#discount').textContent=discount?'Desconto −'+money(discount.amount):'';
    main.querySelector('#total').textContent=delivery?'Total '+money(subtotal+delivery.fee-(discount?.amount??0)):'';
  }
  main.querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>{
    delete cart[button.dataset.remove]; syncCart(); bag(user,couponInput.value);
  });
  main.querySelectorAll('[data-qty]').forEach(input=>input.onchange=()=>{
    const q=Math.min(30,Math.max(1,Math.trunc(Number(input.value)||1)));
    input.value=q;
    cart[input.dataset.qty]=q;
    syncCart();
    subtotal=rows.reduce((sum,[p,,id])=>sum+(canBuy(p)?priceOf(p)*cart[id]:0),0);
    const reapply=Boolean(discount);
    clearCoupon();
    if(reapply) applyCoupon.click();
  });
  fields.method.onchange=()=>{
    const isDelivery=fields.method.value==='delivery';
    main.querySelector('#delivery').hidden=!isDelivery;
    fields.address.required=isDelivery; fields.cep.required=isDelivery;
    delivery=isDelivery?null:{fee:0}; if(user && !draftId(user)) orderId=crypto.randomUUID(); totals();
  };
  fields.cep.oninput=()=>{delivery=null; totals();};
  main.querySelector('#quote').onclick=async()=>{
    const cep=fields.cep.value;
    message.textContent='';
    try {
      const quote=await api('quote','POST',{method:'delivery',cep});
      if(fields.method.value==='delivery'&&fields.cep.value===cep) delivery=quote;
    } catch(error){delivery=null;message.textContent=error.message;}
    totals();
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!user){message.textContent='Entre na sua conta para continuar.';return;}
    if(!delivery){message.textContent='Simule o frete antes de finalizar.';return;}
    if(couponInput.value.trim() && !discount){message.textContent='Aplique ou limpe o código do cupom para continuar.';return;}
    const submit=form.querySelector('[type=submit], button.primary');
    submit.disabled=true; message.textContent='Registrando…';
    try {
      orderId=draftId(user)||orderId;
      localStorage.setItem(draftKey(user),orderId);
      const saved=await api('order','POST',{id:orderId,name:fields.name.value,phone:fields.phone.value,method:fields.method.value,cep:fields.cep.value,address:fields.address.value,adult:fields.adult.checked,items:requestedItems(),coupon:discount?.code,couponAmount:discount?.amount});
      pendingCheckout(saved,saved.onlinePayment,saved.contact);
    } catch(error){
      if(error.status===409 && discount) clearCoupon();
      message.textContent=error.message;submit.disabled=false;
    }
  };
  totals();
}
const statusesDate = new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
const roleNames = {cliente:'Cliente',logistica:'Logística',admin:'Administrador'};
const scopeNames = {delivery:'Entrega e frete',contact:'Contato para pagamento',backgrounds:'Fundos por marca'};
const accessNames = {none:'Sem acesso',view:'Somente visualizar',edit:'Visualizar e editar'};
function signIn(returnTo) {
  return '<a class="button primary" target="_top" href="/signin-with-chatgpt?return_to='+encodeURIComponent(returnTo)+'">Entrar com ChatGPT</a>';
}
function accountOrders(orders,statuses,onlinePayment) {
  if (!orders.length) return '<p class="muted">Os pedidos feitos com sua conta aparecerão aqui.</p><a class="button" href="/#catalogo">Explorar catálogo</a>';
  return orders.map(order=>'<details class="panel order-history"><summary><span>'+esc(statuses[order.status])+'</span> · '+esc(statusesDate.format(new Date(order.createdAt)))+' · '+money(order.total)+'</summary><p>Código <strong>'+esc(order.id)+'</strong></p><p>'+esc(order.freight.name)+(order.address?' · '+esc(order.address):'')+'</p><ul>'+order.items.map(item=>'<li>'+item.quantity+' × '+esc(item.name)+' · '+money(item.price*item.quantity)+'</li>').join('')+'</ul><p>Frete '+money(order.freight.fee)+(order.discount?' · Cupom '+esc(order.discount.code)+' −'+money(order.discount.amount):'')+'</p>'+(order.status==='pending'&&onlinePayment?payButton(order.id):'')+'</details>').join('');
}
const authForms = {
  login:['Entrar com e-mail','Entrar','current-password'],
  signup:['Criar acesso por e-mail','Criar acesso','new-password'],
  recover:['Recuperar senha','Enviar e-mail de recuperação',''],
  reset:['Alterar senha','Salvar nova senha','new-password'],
  'reset-link':['Alterar senha','Salvar nova senha','new-password'],
  'link-request':['Vincular e-mail','Enviar link de confirmação','']
};
function emailForm(action,email='',code='') {
  const [title,label,autocomplete]=authForms[action];
  return `<form class="stack" data-email-auth="${action}">
    <h2>${title}</h2>
    <label>E-mail<input name="email" type="email" autocomplete="email" maxlength="254" value="${esc(email)}" required></label>
    ${action==='reset'?'<label>Código recebido<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required></label>':''}
    ${action==='reset-link'?'<input type="hidden" name="code" value="'+esc(code)+'">':''}
    ${autocomplete?'<label>Senha<input name="password" type="password" autocomplete="'+autocomplete+'" '+(autocomplete==='new-password'?'minlength="10" ':'')+'maxlength="128" required></label><div><button type="button" data-toggle-password aria-pressed="false">Mostrar senha</button></div>':''}
    <button type="submit" class="primary">${label}</button><p class="message" role="status"></p>
  </form>`;
}
function setupEmailForms(container) {
  container.addEventListener('click',event=>{
    const button=event.target.closest('[data-toggle-password]');
    if(!button) return;
    const password=button.form.elements.password;
    const show=password.type==='password';
    password.type=show?'text':'password';
    button.textContent=show?'Ocultar senha':'Mostrar senha';
    button.setAttribute('aria-pressed',String(show));
  });
  container.addEventListener('submit',async event=>{
    const form=event.target.closest('form[data-email-auth]');
    if(!form) return;
    event.preventDefault();
    const action=form.dataset.emailAuth;
    const fields=Object.fromEntries(new FormData(form));
    const submit=form.querySelector('button[type=submit]');
    const message=form.querySelector('.message');
    submit.disabled=true;
    try {
      await api('email-auth/'+action,'POST',fields);
      if(action==='login'){location.assign('/minha-conta');return;}
      if(action==='link-request') message.textContent='Confira seu e-mail e abra o link neste mesmo navegador, com o ChatGPT conectado. O pedido expira em 15 minutos.';
      if(action==='recover'){
        form.outerHTML=emailForm('reset',fields.email);
        container.querySelector('form[data-email-auth="reset"] .message').textContent='Se o e-mail estiver cadastrado, abra o link recebido no mesmo navegador ou digite o código, se o e-mail incluir um.';
        return;
      }
      if(action==='signup') message.textContent='Confira seu e-mail para confirmar o cadastro. Depois, volte para entrar ou vincular o acesso.';
      if(action==='reset'||action==='reset-link') {
        form.outerHTML=emailForm('login',fields.email);
        container.querySelector('form[data-email-auth="login"] .message').textContent='Senha atualizada. Entre com sua nova senha.';
      }
    } catch(error){message.textContent=error.message;}
    finally{submit.disabled=false;}
  });
}
function emailEntry(initialMode) {
  const params=new URLSearchParams(location.search);
  if(location.hash.includes('access_token=')||location.hash.includes('error=')) history.replaceState(null,'',location.pathname+location.search);
  page('<h1>Minha conta</h1><section class="panel account-entry" id="email-entry"><div class="actions"><button data-mode="login">Entrar</button><button data-mode="signup">Criar conta</button><button data-mode="recover">Esqueci minha senha</button></div><div class="email-fields"></div><p>Já usou o login do ChatGPT neste site? Entre por ele para vincular seu acesso por e-mail.</p>'+signIn('/minha-conta')+'</section>');
  const container=main.querySelector('#email-entry');
  const fields=container.querySelector('.email-fields');
  function show(mode){
    const current=fields.querySelector('input[name=email]')?.value;
    fields.innerHTML=emailForm(mode,current);
    container.querySelectorAll('[data-mode]').forEach(btn=>btn.setAttribute('aria-pressed',String(mode===btn.dataset.mode)));
  }
  container.onclick=event=>{
    const button=event.target.closest('[data-mode]');
    if(button) show(button.dataset.mode);
  };
  show(initialMode??(params.get('modo')==='recuperar'?'recover':params.get('cadastro')==='1'?'signup':'login'));
  setupEmailForms(container);
}
async function myAccount() {
  const params=new URLSearchParams(location.search);
  const code=params.get('code');
  if(params.get('recuperar')==='1'){
    history.replaceState(null,'',location.pathname);
    if(code){
      page('<h1>Minha conta</h1><section class="panel account-entry" id="email-reset">'+emailForm('reset-link','',code)+'<p><a href="/minha-conta?modo=recuperar">Solicitar outro link</a></p></section>');
      setupEmailForms(main.querySelector('#email-reset'));
    } else {
      emailEntry('recover');
      announce('O link de recuperação é inválido ou expirou. Solicite outro.');
    }
    return;
  }
  let linkFeedback='';
  if(code){
    history.replaceState(null,'',location.pathname);
    try {
      await api('email-auth/link-complete','POST',{code});
      linkFeedback='O login por e-mail foi vinculado a esta conta.';
    } catch(error){linkFeedback=error.message;}
  }
  let data;
  try { data=await api('account'); }
  catch(error){
    if(error.status!==403) throw error;
    page('<h1>Acesso restrito</h1><p>'+esc(error.message)+'</p><button id="restricted-logout">Sair da conta</button>');
    main.querySelector('#restricted-logout').onclick=async()=>{
      try {
        await api('email-auth/logout','POST',{});
        location.assign('/signout-with-chatgpt?return_to=%2Fminha-conta');
      } catch(error){announce(error.message);}
    };
    return;
  }
  const user=data.user;
  if (!user && data.emailLogin){emailEntry();if(linkFeedback) announce(linkFeedback);return;}
  if (!user) return page('<h1>Minha conta</h1><section class="panel account-entry"><h2>Entre ou crie seu cadastro</h2><p>Use sua conta ChatGPT para acessar o Tavernáculo, salvar seus dados e acompanhar seus pedidos. Seu cadastro é criado no primeiro acesso.</p>'+signIn('/minha-conta')+'</section>');
  reconcileCart(user,data.orders);
  const profile=user.profile;
  const staff=user.role!=='cliente';
  page(`
    <h1>Minha conta</h1>
    ${linkFeedback?'<p class="message" role="status">'+esc(linkFeedback)+'</p>':''}
    <div class="account-actions actions">${staff?'<a class="button primary" href="/admin">Administração</a>':''}<button type="button" id="account-logout">Sair da conta</button></div>
    <div class="row account-layout">
      <section class="panel"><h2>Meus pedidos</h2>${accountOrders(data.orders,data.statuses,data.onlinePayment)}</section>
      <section class="panel"><h2>Dados cadastrais</h2><p class="muted">${esc(user.email)} · ${roleNames[user.role]}</p>
        <form id="profile" class="stack">
          <label>Nome<input name="name" autocomplete="name" value="${esc(profile.name)}" required minlength="2" maxlength="120"></label>
          <label>Telefone com DDD<input name="phone" type="tel" autocomplete="tel" value="${esc(profile.phone)}"></label>
          <label>CEP<input name="cep" inputmode="numeric" autocomplete="postal-code" value="${esc(profile.cep)}"></label>
          <label>Endereço<input name="address" autocomplete="street-address" maxlength="400" value="${esc(profile.address)}"></label>
          <button class="primary">Salvar dados</button><p class="message" role="status"></p>
        </form>
      </section>
    </div>
    ${data.emailLogin&&user.login==='chatgpt'?'<section id="account-email" class="panel stack">'+(data.linked?'<h2>Acesso por e-mail</h2><p>O login por e-mail está vinculado a esta conta.</p>':'<p>Crie e confirme seu acesso por e-mail uma vez. Depois, solicite o link que associa esse acesso à sua conta atual. <a href="/minha-conta?ativar-email=1">Criar meu acesso por e-mail</a>.</p>'+emailForm(new URLSearchParams(location.search).get('ativar-email')==='1'?'signup':'link-request',user.email))+'</section>':''}
    ${data.firstAdmin?'<details class="panel"><summary>Ativar primeira conta administrativa</summary><form id="bootstrap" class="stack"><label>Chave administrativa inicial<input name="key" type="password" required autocomplete="off"></label><button class="primary">Ativar administração</button><p class="message" role="status"></p></form></details>':''}`);
  const emailSection=main.querySelector('#account-email');
  if(emailSection) setupEmailForms(emailSection);
  main.querySelector('#account-logout').onclick=async()=>{
    try {
      await api('email-auth/logout','POST',{});
      location.assign(user.login==='chatgpt'?'/signout-with-chatgpt?return_to=%2Fminha-conta':'/minha-conta');
    } catch(error){announce(error.message);}
  };
  async function submit(form,path,complete) {
    const button=form.querySelector('button');
    const status=form.querySelector('.message');
    button.disabled=true;
    try {
      const result=await api('account/'+path,'PUT',Object.fromEntries(new FormData(form)));
      status.textContent='Dados salvos.';
      complete?.(result);
    } catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  }
  bindPaymentButtons();
  main.querySelector('#profile').onsubmit=event=>{
    event.preventDefault();
    submit(event.currentTarget,'profile');
  };
  const bootstrap=main.querySelector('#bootstrap');
  if(bootstrap) bootstrap.onsubmit=event=>{
    event.preventDefault();
    submit(event.currentTarget,'bootstrap',()=>location.assign('/minha-conta'));
  };
}

async function admin() {
  let data;
  try { data=await api('admin'); }
  catch(error) {
    if(error.status===401) return page('<h1>Administração</h1><p>Entre na sua conta para acessar o painel.</p><a class="button primary" href="/minha-conta">Minha conta</a>');
    if(error.status===403) return page('<h1>Administração</h1><p>Sua conta ainda não tem acesso ao painel.</p><a class="button" href="/minha-conta">Minha conta</a>');
    throw error;
  }
  page('<h1>Administração</h1><p class="muted">Grupo '+roleNames[data.role]+' · <a href="/minha-conta">Minha conta</a></p><div id="admin-content"></div>');
  const content=main.querySelector('#admin-content');
  let tab=new URL(location.href).searchParams.get('secao')||'orders';
  function clearInactiveEmailFilters(url,section){
    if(section==='orderEmail') return;
    for(const key of ['emailView','emailOrder','emailEvent','emailStatus','emailFrom','emailTo','emailPage']) url.searchParams.delete(key);
  }
  const adminURL=new URL(location.href);
  clearInactiveEmailFilters(adminURL,tab);
  if(adminURL.href!==location.href) history.replaceState(history.state,'',adminURL);

  const statusLabel = status => data.statuses[status];
  const actionNames={paid:'Confirmar pagamento',preparing:'Marcar em preparo',ready:'Marcar como pronto',completed:'Concluir pedido',cancelled:'Cancelar pedido'};
  function orders(items){
    return items.map(order=>'<article class="panel"><h3>'+esc(order.name)+'</h3><p class="muted">'+esc(statusesDate.format(new Date(order.createdAt)))+' · '+esc(order.id)+'</p><p><strong>'+esc(order.status==='ready'?(order.freight.name==='Retirada no Tavernáculo'?'Pronto para retirada':'Pronto para envio'):statusLabel(order.status))+'</strong> · '+money(order.total)+'</p><p>'+esc(order.phone)+' · '+esc(order.freight.name)+' '+esc(order.freight.cep||'')+(order.address?' · '+esc(order.address):'')+' · Frete '+money(order.freight.fee)+(order.discount?' · Cupom '+esc(order.discount.code)+' −'+money(order.discount.amount):'')+'</p><ul>'+order.items.map(p=>'<li>'+p.quantity+' × '+esc(p.name)+' · '+money(p.price)+'</li>').join('')+'</ul><div class="actions">'+(data.transitions[order.status]||[]).map(status=>'<button data-order="'+esc(order.id)+'" data-status="'+status+'">'+actionNames[status]+'</button>').join('')+'</div></article>').join('');
  }
  function options(list,value) {
    return list.map(item=>'<option '+(item===value?'selected':'')+'>'+esc(item)+'</option>').join('');
  }
  function productForm(p={}){
    const isBeer = (p.category ?? categories[0]) === 'Cervejas';
    const ebc = beerEbc(p);
    const colorFields = `<fieldset class="beer-color-fields" data-beer-color ${isBeer?'':'hidden disabled'}>
      <label>EBC estimado da receita<input name="ebc" type="number" min="0" max="1000" step="any" value="${esc(ebc)}"></label>
      <div data-beer-preview>${beerColorBadge(ebc)}</div>
    </fieldset>`;
    return '<form class="stack" data-product="'+esc(p.id)+'"><div class="row"><label>Nome<input name="name" required value="'+esc(p.name)+'"></label><label>Marca<select name="brand">'+options(brands,p.brand||'Tavernáculo')+'</select></label><label>Categoria<select name="category">'+options(categories,p.category)+'</select></label><label>Estilo<input name="style" value="'+esc(p.style)+'"></label><label>Perfil de sabor<input name="profile" value="'+esc(p.profile)+'"></label></div><label>Descrição<textarea name="description" rows="3" required>'+esc(p.description)+'</textarea></label><label>Harmonizações (uma por linha)<textarea name="pairings" rows="3">'+esc((p.pairings||[]).join('\n'))+'</textarea></label><label>Ficha técnica (campo: valor, um por linha)<textarea name="specs" rows="4">'+esc((p.specs||[]).map(spec=>spec.label+': '+spec.val).join('\n'))+'</textarea></label>'+colorFields+'<label>Notas sensoriais (uma por linha)<textarea name="sensory" rows="3">'+esc((p.sensory||[]).join('\n'))+'</textarea></label><label>Imagens (até oito, uma por linha, com link HTTPS)<textarea name="photos" rows="2">'+esc((p.photos||[]).join('\n'))+'</textarea></label><div class="row"><label>Preço normal em R$<input name="price" type="number" min="0" step=".01" value="'+(p.price==null?'':p.price/100)+'"></label><label>Preço promocional em R$<input name="promo" type="number" min="0" step=".01" value="'+(p.promo==null?'':p.promo/100)+'"></label></div><label class="check"><input name="illustrative" type="checkbox" '+(p.illustrative?'checked':'')+'> Identificar galeria como imagem ilustrativa</label><label class="check"><input name="artwork" type="checkbox" '+(p.artwork?'checked':'')+'> Identificar galeria como arte do rótulo</label><label class="check"><input name="active" type="checkbox" '+(p.active!==false?'checked':'')+'> Exibir no catálogo</label><label class="check"><input name="seasonal" type="checkbox" '+(p.seasonal?'checked':'')+'> Exibir selo Sazonal</label><label class="check"><input name="inStock" type="checkbox" '+(p.inStock!==false?'checked':'')+'> Em estoque</label><button class="primary">Salvar produto</button></form>';
  }
  function selectOptions(labels,current) {
    return Object.entries(labels).map(([value,label])=>'<option value="'+value+'" '+(value===current?'selected':'')+'>'+esc(label)+'</option>').join('');
  }
  function homeFields(fields) {
    return {
      title:fields.title.value, description:fields.description.value,
      cta:fields.cta.value, image:fields.image.value.trim(),
      featured:[...fields.featured.selectedOptions].map(option=>option.value)
    };
  }
  function homeSettings(){
    const home=data.home??{};
    const featured=home.featured??[];
    const items=data.products.filter(product=>!product.deleted);
    const options=items.map(product=>'<option value="'+esc(product.id)+'" '+(featured.includes(product.id)?'selected':'')+'>'+esc(product.name+' · '+product.brand)+(product.active?'':' (oculto)')+'</option>').join('');
    return `<form class="panel stack" id="home-settings">
      <h2>Página inicial</h2>
      <label>Título<input name="title" maxlength="100" value="${esc(home.title)}" placeholder="${esc(homeDefaults.title)}"></label>
      <label>Descrição<textarea name="description" rows="3" maxlength="360" placeholder="${esc(homeDefaults.description)}">${esc(home.description)}</textarea></label>
      <label>Texto do botão do catálogo<input name="cta" maxlength="40" value="${esc(home.cta)}" placeholder="${esc(homeDefaults.cta)}"></label>
      <label>Imagem de capa<input name="image" value="${esc(home.image)}" maxlength="1200" placeholder="Link HTTPS ou vazio para manter a capa padrão"></label>
      <label>Destaques (até 4 produtos)<select name="featured" multiple size="6">${options}</select></label>
      <button class="primary" type="submit">Salvar página inicial</button>
      <section aria-label="Prévia da página inicial"><h3>Prévia</h3><div data-home-preview>${homePreview(home)}</div></section>
    </form>`;
  }
  function homePreview(home) {
    const names=(home.featured??[]).map(id=>data.products.find(product=>product.id===id && product.active && !product.deleted)?.name).filter(Boolean);
    const image=/^(https:\/\/|\/media\/[a-z0-9-]+$)/i.test(home.image??'')?home.image:'';
    return homeCover({...home,image},true)+(names.length?'<p class="muted">Destaques · '+names.map(esc).join(' · ')+'</p>':'');
  }
  function settings(){
    const inputs={
      delivery:()=>'<label>Prefixo do CEP para entrega local<input name="prefix" inputmode="numeric" placeholder="Vazio mantém somente retirada" value="'+esc(data.settings.delivery?.prefix)+'"></label><label>Taxa de entrega em R$<input name="fee" type="number" min="0" step=".01" value="'+(data.settings.delivery?data.settings.delivery.fee/100:'')+'"></label>',
      contact:()=>'<label>WhatsApp para combinar pagamento<input name="contact" type="tel" placeholder="55 + DDD + número" value="'+esc(data.settings.contact)+'"></label>',
      backgrounds:()=>brands.map((brand,index)=>'<label>'+esc(brand)+'<input name="bg'+index+'" value="'+esc(data.settings.backgrounds[brand])+'" placeholder="Vazio usa o fundo padrão"></label>').join('')
    };
    return Object.entries(scopeNames).filter(([scope])=>data.permissions[scope]!=='none').map(([scope,label])=>{
      const canEdit=data.permissions[scope]==='edit';
      return '<form class="panel stack" data-scope="'+scope+'"><h3>'+label+'</h3><fieldset class="stack" '+(canEdit?'':'disabled')+'>'+inputs[scope]()+'</fieldset>'+
        (canEdit?'<button class="primary">Salvar '+label.toLowerCase()+'</button>':'<p class="muted">Somente visualização.</p>')+'</form>';
    }).join('');
  }
  const restrictionLabels={blocked:'Bloqueado',banned:'Banido'};
  function restrictionSummary(user) {
    if(!user.restriction) return 'Acesso ativo';
    return restrictionLabels[user.restriction]+(user.restrictionUntil===null?' · Permanente':' · Até '+statusesDate.format(new Date(user.restrictionUntil)));
  }
  function users(items) {
    return items.map(user=>'<form class="user-row" data-user="'+esc(user.id)+'"><div><strong>'+esc(user.name||user.email)+'</strong><br><span class="muted">'+esc(user.email)+'</span><br><span class="muted">'+esc(restrictionSummary(user))+'</span></div><label>Grupo<select name="role">'+selectOptions(roleNames,user.role)+'</select></label><div class="actions"><button>Salvar acesso</button><button type="button" data-restrict-user="'+esc(user.id)+'">Restringir acesso</button></div></form>').join('');
  }
  function restrictionForm(user) {
    const active=user.restriction;
    return `<form class="stack" data-restriction="${esc(user.id)}">
      <p>${esc(user.email)} · ${esc(restrictionSummary(user))}</p>
      ${active&&user.restrictionReason?'<p class="muted">'+esc(user.restrictionReason)+'</p>':''}
      <label>Ação<select name="kind">${selectOptions({blocked:'Bloquear',banned:'Banir',...(active?{clear:'Liberar acesso'}:{})},'blocked')}</select></label>
      <fieldset data-restriction-timing class="stack">
        <label>Prazo<select name="duration"><option value="24">24 horas</option><option value="1">1 hora</option><option value="168">7 dias</option><option value="720">30 dias</option><option value="custom">Personalizar em horas</option><option value="permanent">Permanente</option></select></label>
        <label data-restriction-hours hidden>Horas<input name="hours" type="number" min="1" max="87600" step="1" disabled></label>
        <label>Motivo interno (opcional)<textarea name="reason" rows="2" maxlength="500">${esc(user.restrictionReason)}</textarea></label>
      </fieldset>
      <button class="primary">Salvar acesso</button>
    </form>`;
  }
  function dialog(title,body){
    const modal=content.querySelector('#admin-dialog');
    modal.innerHTML='<div class="admin-dialog-heading"><h2 id="admin-dialog-title">'+esc(title)+'</h2><button type="button" data-close-dialog aria-label="Fechar janela">Fechar</button></div><p class="message" role="status" data-dialog-message></p>'+body;
    modal.showModal();
  }
  function permissions(){
    return '<form id="permissions" class="panel stack"><h2>Permissões de Logística</h2><p>O grupo pode consultar pedidos, marcar o preparo e concluir pedidos pagos. Controle abaixo o acesso às configurações da loja.</p>'+
      Object.entries(scopeNames).map(([scope,label])=>'<label>'+label+'<select name="'+scope+'">'+selectOptions(accessNames,data.logistics[scope])+'</select></label>').join('')+
      '<button class="primary">Salvar permissões</button></form>';
  }
  function couponForm(coupon={}){
    return '<form class="stack" data-coupon="'+esc(coupon.code)+'"><div class="row"><label>Código<input name="code" required minlength="2" maxlength="30" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{1,29}" '+(coupon.code?'readonly ':'')+'value="'+esc(coupon.code)+'" placeholder="Ex.: TAVERNA10"></label>'+
      '<label>Tipo<select name="kind">'+selectOptions({fixed:'Valor fixo (R$)',percent:'Percentual (%)'},coupon.kind)+'</select></label></div>'+
      '<label>Valor do desconto<input name="amount" type="number" min=".01" step=".01" '+(coupon.kind==='percent'?'max="100" ':'')+'required value="'+(coupon.amount?coupon.amount/100:'')+'"></label>'+
      '<label class="check"><input name="active" type="checkbox" '+(coupon.active===0?'':'checked')+'> Cupom ativo</label><button class="primary">'+(coupon.code?'Salvar cupom':'Criar cupom')+'</button></form>';
  }
  function coupons(items){
    return items.map(coupon=>'<details class="panel admin-record"><summary><strong>'+esc(coupon.code)+'</strong><span>'+(coupon.kind==='percent'?String(coupon.amount/100).replace('.',',')+'%':money(coupon.amount))+' · '+(coupon.active?'Ativo':'Inativo')+'</span></summary>'+couponForm(coupon)+'</details>').join('');
  }
  function backup(){
    return `<section class="panel stack">
      <h2>Backup do banco de dados</h2>
      <p>Baixe uma cópia JSON dos produtos, pedidos, contas, cupons, configurações, estoque e financeiro. O arquivo contém dados cadastrais de clientes.</p>
      <div><a class="button" href="/api/admin/backup" download>Baixar backup do banco</a></div>
    </section>
    <section class="panel stack">
      <h2>Importar e exportar catálogo</h2>
      <p>Exporte o catálogo para editar e importar de volta. Mantenha o identificador para atualizar o registro original. Sem um identificador correspondente, a busca usa a marca e o nome. Produtos ausentes no arquivo são preservados.</p>
      <div class="actions"><button type="button" data-export-excel>Exportar catálogo Excel</button><a class="button" href="/api/admin/catalog-file" download>Exportar catálogo JSON</a></div>
      <form id="catalog-import" class="stack">
        <label>Arquivo do catálogo (Excel ou JSON)<input name="file" type="file" accept=".xlsx,.json,application/json" required></label>
        <p class="muted">Até 500 produtos por arquivo. Use a aba Catálogo e preserve a coluna SKU. Preços no Excel são em reais.</p>
        <div class="actions"><button type="submit" class="primary">Analisar arquivo</button><button type="button" data-import-confirm hidden>Confirmar importação</button></div>
        <p class="message" role="status"></p><div data-import-preview></div>
      </form>
    </section>`;
  }
  function importSummary(tally){
    return tally.create+' novos · '+tally.update+' atualizações · '+tally.same+' sem alterações';
  }
  async function importFrom(form,confirm=false){
    const status=form.querySelector('.message');
    const preview=form.querySelector('[data-import-preview]');
    const confirmButton=form.querySelector('[data-import-confirm]');
    const analyze=form.querySelector('[type=submit]');
    const input=form.elements.file;
    const file=input.files[0];
    if(!file) return;
    analyze.disabled=true;
    confirmButton.disabled=true;
    input.disabled=true;
    try{
      if(file.size>740000) throw new Error('Arquivo grande demais. Divida o catálogo em arquivos menores.');
      const data=/\.xlsx$/i.test(file.name)?await (await loadCatalogExcel()).read(file):JSON.parse(await file.text());
      const result=await api('admin/catalog-file','PUT',{file:data,confirmation:confirm?form.dataset.confirmation:undefined});
      if(confirm){
        confirmButton.hidden=true;
        preview.replaceChildren();
        status.textContent='Importação concluída. '+importSummary(result.tally);
        return true;
      }
      form.dataset.confirmation=result.confirmation;
      status.textContent=importSummary(result.tally);
      const changes=result.preview.filter(item=>item.action!=='same');
      preview.innerHTML=changes.length?'<details><summary>Ver produtos que serão alterados</summary><ul>'+changes.map(item=>'<li>'+esc(item.name)+' · '+esc(item.brand)+' · '+(item.action==='create'?'Inclusão':'Atualização')+'</li>').join('')+'</ul></details>':'';
      confirmButton.hidden=!changes.length;
    } catch(error){
      confirmButton.hidden=true;
      preview.replaceChildren();
      status.textContent=error instanceof SyntaxError?'O arquivo precisa conter JSON válido.':error.message;
    } finally{
      analyze.disabled=false;
      confirmButton.disabled=false;
      input.disabled=false;
    }
  }
  let productRows=[];
  const productActions={
    'quick-product':['Edição rápida','<path d="m13 2-8 12h7l-1 8 8-12h-7z"/>'],
    'edit-product':['Ficha completa','<path d="M13 3H6v18h12V8zM13 3v5h5M9 12h6M9 16h6"/>'],
    'remove-product':['Excluir produto','<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>'],
    restore:['Restaurar produto','<path d="M4 11a8 8 0 1 1 2 6M4 5v6h6"/>']
  };
  function productAction(action,id){
    const [label,icon]=productActions[action];
    return '<button type="button" class="admin-icon-button" data-'+action+'="'+id+'" aria-label="'+label+'" data-admin-hint="'+label+'">'+
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon+'</svg></button>';
  }
  const actionHint=document.createElement('span');
  actionHint.className='admin-action-hint';
  actionHint.hidden=true;
  actionHint.setAttribute('aria-hidden','true');
  content.append(actionHint);
  function showActionHint(event){
    const button=event.target.closest('[data-admin-hint]');
    if(!button) return;
    if(!actionHint.isConnected) content.append(actionHint);
    actionHint.textContent=button.dataset.adminHint;
    actionHint.hidden=false;
    const rect=button.getBoundingClientRect();
    const width=actionHint.offsetWidth;
    actionHint.style.left=Math.max(8,Math.min(innerWidth-width-8,rect.left+(rect.width-width)/2))+'px';
    actionHint.style.top=(rect.top>actionHint.offsetHeight+8?rect.top-actionHint.offsetHeight-6:rect.bottom+6)+'px';
  }
  const hideActionHint=()=>{actionHint.hidden=true;};
  for(const event of ['pointerover','focusin']) content.addEventListener(event,showActionHint);
  for(const event of ['pointerout','focusout','pointerdown','scroll']) content.addEventListener(event,hideActionHint,true);
  function productsList(items){
    const rows=items.map(p=>{
      const id=esc(p.id);
      const state=p.deleted?'Na lixeira':!p.active?'Oculto':!p.inStock?'Fora de estoque':'Na vitrine';
      const action=p.deleted?productAction('restore',id):
        productAction('quick-product',id)+productAction('edit-product',id)+
        (p.hasOrders?'':productAction('remove-product',id));
      return '<tr><th scope="row">'+esc(p.name)+'<br><small class="muted">'+id+'</small></th><td>'+esc(p.brand)+'<br>'+
        esc(p.category)+'</td><td>'+state+'</td><td>'+(p.price===null?'A confirmar':money(p.price))+'</td><td>'+
        (p.promo===null?'—':money(p.promo))+'</td><td><div class="admin-product-actions">'+action+'</div></td></tr>';
    }).join('');
    return '<div class="stock-table-scroll" role="region" aria-label="Produtos" tabindex="0"><table class="stock-table admin-product-table">'+
      '<thead><tr><th scope="col">Produto e SKU</th><th scope="col">Marca e categoria</th><th scope="col">Situação</th>'+
      '<th scope="col">Preço</th><th scope="col">Promoção</th><th scope="col">Ações</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  }
  const pageSize=12;
  const availableStatus={all:'Incluir a lixeira',active:'Na vitrine',out:'Fora de estoque',hidden:'Ocultos',seasonal:'Sazonais',deleted:'Lixeira'};
  const productURL=new URLSearchParams(location.search);
  const initialProductStatus=productURL.get('productStatus');
  const listState={products:{q:productURL.get('productSearch')||'',
    status:Object.hasOwn(availableStatus,initialProductStatus)?initialProductStatus:'',
    brand:productURL.get('productBrand')||'',category:productURL.get('productCategory')||'',
    page:Math.max(1,Math.min(2147483647,parseInt(productURL.get('productPage'),10)||1))},
    users:{q:'',status:'',access:'',page:1},orders:{q:'',status:'pending',page:1},coupons:{q:'',status:'',page:1}};
  function saveProductURL(){
    const url=new URL(location.href);
    const state=listState.products;
    for(const [key,value] of Object.entries({productSearch:state.q,productStatus:state.status,productBrand:state.brand,
      productCategory:state.category,productPage:state.page===1?'':state.page})){
      if(value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
  }
  const orderQueues = {
    pending:'Novos', paid:'Pagos', preparing:'Em preparo', ready:'Prontos',
    completed:'Concluídos', cancelled:'Cancelados', all:'Todos'
  };
  function orderQueueTabs() {
    return '<div class="actions order-queues" role="group" aria-label="Filtrar pedidos por etapa">'+
      Object.entries(orderQueues).map(([status,label])=>{
        const selected = listState.orders.status === (status==='all'?'':status);
        return '<button type="button" data-order-queue="'+status+'" aria-pressed="'+selected+'">'+
          label+'<span data-queue-count></span></button>';
      }).join('')+'</div>';
  }
  function filters(key) {
    const state=listState[key];
    const labels={
      products:['Buscar produto','Nome, SKU, marca ou estilo','Situação','Produtos cadastrados',availableStatus],
      users:['Buscar usuário','Nome, e-mail ou telefone','Grupo','Todos os grupos',roleNames],
      orders:['Buscar pedido','Código, cliente ou telefone','Status','Todos os status',data.statuses],
      coupons:['Buscar cupom','Digite o código','Situação','Todos os cupons',{active:'Ativos',inactive:'Inativos'}]
    };
    const [label,placeholder,filterLabel,defaultLabel,values]=labels[key];
    const dropdown=(name,title,first,choices)=>'<label>'+title+'<select data-list-field="'+name+'"><option value="">'+first+'</option>'+selectOptions(choices,state[name])+'</select></label>';
    return '<section class="admin-directory"><div class="admin-filters"><label>'+label+'<input type="search" data-list-field="q" value="'+esc(state.q)+'" placeholder="'+placeholder+'"></label>'+
      (key==='orders'?'':dropdown('status',filterLabel,defaultLabel,values))+(key==='products'?dropdown('brand','Marca','Todas as marcas',Object.fromEntries(brands.map(b=>[b,b])))+
      dropdown('category','Categoria','Todas as categorias',Object.fromEntries(categories.map(c=>[c,c]))):'')+(key==='users'?dropdown('access','Acesso','Todos os acessos',{active:'Ativo',blocked:'Bloqueado',banned:'Banido'}):'')+
      '</div>'+(key==='orders'?orderQueueTabs():'')+'<p id="admin-count" class="muted" role="status"></p><div id="admin-results"></div><div id="admin-pagination" class="actions"></div></section>';
  }
  function localList(key,state) {
    if(key==='users') return data.users.filter(u=>(!state.status||u.role===state.status)&&(!state.access||(u.restriction||'active')===state.access)&&searchMatches(state.q,[u.name,u.email,u.phone]));
    return data.coupons.filter(c=>(!state.status||Boolean(c.active)===(state.status==='active'))&&searchMatches(state.q,[c.code]));
  }
  let listRequest=0;
  let searchTimer;
  async function renderList() {
    const key=tab;
    const state=listState[key];
    const request=++listRequest;
    if(!state) return;
    const results=content.querySelector('#admin-results');
    const counter=content.querySelector('#admin-count');
    const pagination=content.querySelector('#admin-pagination');
    let total,items;
    if(key==='orders') {
      counter.textContent='Buscando pedidos…';
      results.replaceChildren();pagination.replaceChildren();
      try {
        const query=new URLSearchParams({q:state.q,status:state.status,page:state.page});
        const result=await api('admin/orders?'+query);
        if(request!==listRequest) return;
        ({total,orders:items}=result);
        state.page=result.page;
        for (const button of content.querySelectorAll('[data-order-queue]')) {
          const status = button.dataset.orderQueue;
          if (['pending','paid','preparing','ready'].includes(status)) {
            button.querySelector('[data-queue-count]').textContent=' ('+(result.counts?.[status]??0)+')';
          }
        }
      } catch(error){if(request===listRequest) counter.textContent=error.message;return;}
    } else if(key==='products'){
      counter.textContent='Buscando produtos…';
      results.replaceChildren();pagination.replaceChildren();
      try{
        const result=await api('admin/products?'+new URLSearchParams(state));
        if(request!==listRequest || !results.isConnected) return;
        ({total,products:items}=result);
        productRows=items;
        state.page=result.page;
        saveProductURL();
      } catch(error){if(request===listRequest && results.isConnected) counter.textContent=error.message;return;}
    } else {
      const filtered=localList(key,state);
      total=filtered.length;
      state.page=Math.min(state.page,Math.max(1,Math.ceil(total/pageSize)));
      items=filtered.slice((state.page-1)*pageSize,state.page*pageSize);
    }
    const render={orders,products:productsList,users,coupons};
    results.innerHTML=items.length?render[key](items):'<div class="empty-state"><p>Nenhum registro encontrado.</p></div>';
    counter.textContent=total+(total===1?' registro':' registros');
    const pages=Math.ceil(total/pageSize);
    pagination.innerHTML=pages>1?'<button type="button" data-list-page="-1" '+(state.page===1?'disabled':'')+'>Anterior</button><span>Página '+state.page+' de '+pages+'</span><button type="button" data-list-page="1" '+(state.page===pages?'disabled':'')+'>Próxima</button>':'';
  }
  const movementLabels={entry:'Entrada',loss:'Perda',adjustment:'Ajuste',return:'Devolução',sale:'Venda'};
  function drawInventory(){
    const section=content.querySelector('[data-inventory]');
    const params=new URLSearchParams(location.search);
    let grid=params.get('stockGrid')==='movements'?'movements':'balances';
    let pageNumber=Math.min(2147483647,Math.max(1,parseInt(params.get('stockPage'),10)||1));
    const filterKeys={balanceSearch:'stockSearch',balanceStatus:'stockStatus',movementSearch:'movementSearch',
      movementKind:'movementKind',movementFrom:'movementFrom',movementTo:'movementTo'};
    let request=0;
    let timer;
      const options=data.products.filter(product=>!product.deleted).map(product=>
        '<option value="'+esc(product.id)+'">'+esc(product.name+' · '+product.brand)+'</option>').join('');
      section.innerHTML=`
      <p>O controle começa no primeiro movimento de cada produto. Pedidos novos reservam unidades por 24 horas e a confirmação do pagamento dá baixa. Registre devoluções de pedidos pagos quando as unidades voltarem ao estoque.</p>
      <form id="stock-movement" class="panel stack" data-id="${crypto.randomUUID()}">
        <div class="row">
          <label>Produto<select name="productId" required><option value="">Selecione</option>${options}</select></label>
          <label>Movimento<select name="kind">${selectOptions({entry:'Entrada',loss:'Perda',adjustment:'Ajuste (+/−)',return:'Devolução'},'entry')}</select></label>
          <label>Quantidade<input name="quantity" type="number" step="1" min="-100000" max="100000" required></label>
          <label>Custo unitário (R$)<input name="unitCost" type="number" step=".01" min="0" placeholder="Opcional"></label>
        </div>
        <label>Motivo ou referência<input name="reason" maxlength="200" required></label>
        <button type="submit" class="primary">Registrar movimento</button>
      </form>
      <div class="actions" aria-label="Consultas de estoque">
        <button type="button" data-stock-grid="balances">Saldos</button>
        <button type="button" data-stock-grid="movements">Movimentos</button>
      </div>
      <section class="stack" data-stock-panel="balances" aria-labelledby="stock-balances-title">
        <h3 id="stock-balances-title">Saldos</h3>
        <div class="row">
          <label>Buscar saldo<input type="search" data-stock-filter="balanceSearch" placeholder="Produto, marca ou código"></label>
          <label>Disponibilidade<select data-stock-filter="balanceStatus">
            <option value="">Todos</option><option value="available">Com saldo disponível</option>
            <option value="unavailable">Sem saldo disponível</option><option value="reserved">Com reserva</option>
          </select></label>
        </div>
        <p class="muted" role="status" data-stock-count="balance"></p>
        <div class="stock-table-scroll" role="region" aria-labelledby="stock-balances-title" tabindex="0">
          <table class="stock-table"><thead><tr><th scope="col">Produto</th><th scope="col">Disponíveis</th><th scope="col">Reservadas</th><th scope="col">Físicas</th><th scope="col">Ação</th></tr></thead>
          <tbody data-stock-rows="balance"></tbody></table>
        </div>
      </section>
      <section class="stack" data-stock-panel="movements" aria-labelledby="stock-movements-title">
        <h3 id="stock-movements-title">Histórico de movimentos</h3>
        <div class="row">
          <label>Buscar movimento<input type="search" data-stock-filter="movementSearch" placeholder="Produto, motivo ou pedido"></label>
          <label>Tipo de movimento<select data-stock-filter="movementKind"><option value="">Todos</option>${selectOptions(movementLabels,'')}</select></label>
          <label>De<input type="date" data-stock-filter="movementFrom"></label>
          <label>Até<input type="date" data-stock-filter="movementTo"></label>
        </div>
        <p class="muted" role="status" data-stock-count="movement"></p>
        <div class="stock-table-scroll" role="region" aria-labelledby="stock-movements-title" tabindex="0">
          <table class="stock-table"><thead><tr><th scope="col">Data</th><th scope="col">Produto</th><th scope="col">Tipo</th><th scope="col">Quantidade</th><th scope="col">Motivo ou referência</th><th scope="col">Pedido</th></tr></thead>
          <tbody data-stock-rows="movement"></tbody></table>
        </div>
      </section>`;

      const form=section.querySelector('#stock-movement');
      section.insertAdjacentHTML('beforeend','<div class="actions" data-stock-pagination></div>');
      form.insertAdjacentHTML('beforeend','<p class="muted" data-stock-selected hidden></p>');
      const selected=form.querySelector('[data-stock-selected]');
      const paging=section.querySelector('[data-stock-pagination]');
      const controls=Object.fromEntries([...section.querySelectorAll('[data-stock-filter]')].map(field=>[field.dataset.stockFilter,field]));
      function saveStockURL(){
        const url=new URL(location.href);
        url.searchParams.set('stockGrid',grid);
        url.searchParams.set('stockPage',pageNumber);
        for(const [name,key] of Object.entries(filterKeys)){
          const value=controls[name].value.trim();
          if(value) url.searchParams.set(key,value);
          else url.searchParams.delete(key);
        }
        history.replaceState(history.state,'',url);
      }
      async function loadStock() {
        const current=++request;
        const balances=grid==='balances';
        const panel=section.querySelector('[data-stock-panel="'+grid+'"]');
        const status=panel.querySelector('[data-stock-count]');
        const body=panel.querySelector('tbody');
        const filters=new URLSearchParams({grid,page:pageNumber,...(balances?
          {search:controls.balanceSearch.value,status:controls.balanceStatus.value}:
          {search:controls.movementSearch.value,kind:controls.movementKind.value,
           from:controls.movementFrom.value,to:controls.movementTo.value})});
        status.textContent='Carregando…';
        body.replaceChildren();
        paging.replaceChildren();
        try{
          const {rows,total}=await api('admin/inventory?'+filters);
          if(!section.isConnected || current!==request) return;
          const pages=Math.max(1,Math.ceil(total/25));
          if(pageNumber>pages){pageNumber=pages;saveStockURL();return loadStock();}
          status.textContent=total ? total+(balances?' saldos':' movimentos') : 'Nenhum resultado encontrado.';
          body.innerHTML=rows.map(item=>{
            const name=esc(item.name??item.product_id);
            if(!balances) return '<tr><td>'+esc(statusesDate.format(new Date(item.created_at)))+
              '</td><th scope="row">'+name+'</th><td>'+esc(movementLabels[item.kind]??item.kind)+'</td><td>'+esc(item.quantity)+
              '</td><td>'+esc(item.reason||'—')+'</td><td>'+esc(item.order_id||'—')+'</td></tr>';
            const launch=item.deleted?'—':'<button type="button" data-stock-launch="'+esc(item.product_id)+
              '" data-stock-available="'+esc(item.available)+'" aria-label="Lançar movimento para '+name+'">Lançar</button>';
            return '<tr><th scope="row">'+name+'</th><td>'+esc(item.available)+'</td><td>'+esc(item.reserved)+
              '</td><td>'+esc(item.quantity)+'</td><td>'+launch+'</td></tr>';
          }).join('');
          if(pages>1) paging.innerHTML='<button type="button" data-stock-step="-1" '+(pageNumber===1?'disabled':'')+
            '>Anterior</button><span>Página '+pageNumber+' de '+pages+'</span><button type="button" data-stock-step="1" '+
            (pageNumber===pages?'disabled':'')+'>Próxima</button>';
        } catch(error){if(section.isConnected && current===request) status.textContent=error.message;}
      }
      function showStockGrid(){
        for(const panel of section.querySelectorAll('[data-stock-panel]')) panel.hidden=panel.dataset.stockPanel!==grid;
        for(const button of section.querySelectorAll('[data-stock-grid]')) button.setAttribute('aria-pressed',String(button.dataset.stockGrid===grid));
        loadStock();
      }
      for(const [name,key] of Object.entries(filterKeys)){
        const field=controls[name];
        field.value=params.get(key)||'';
        field.oninput=()=>{
          pageNumber=1;
          saveStockURL();
          clearTimeout(timer);
          if(field.type==='search'){
            request++;
            paging.replaceChildren();
            timer=setTimeout(loadStock,300);
          } else loadStock();
        };
      }
      form.elements.productId.onchange=()=>{selected.hidden=true;};
      section.onclick=event=>{
        const button=event.target.closest('button');
        if(!button) return;
        if(button.dataset.stockGrid || button.dataset.stockStep){
          clearTimeout(timer);
          if(button.dataset.stockGrid){
            if(grid===button.dataset.stockGrid) {loadStock();return;}
            grid=button.dataset.stockGrid;
            pageNumber=1;
          } else pageNumber+=Number(button.dataset.stockStep);
          saveStockURL();
          showStockGrid();
        }
        if(button.dataset.stockLaunch){
          form.elements.productId.value=button.dataset.stockLaunch;
          selected.textContent='Disponível no momento: '+button.dataset.stockAvailable+' un.';
          selected.hidden=false;
          form.elements.quantity.focus({preventScroll:true});
          form.scrollIntoView({block:'start'});
        }
      };
      showStockGrid();
  }
  const financeLabels={fee:'Taxa',expense:'Despesa',tax:'Imposto',refund:'Estorno'};
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
  let financeMonth=today().slice(0,7);
  let financeRequest=0;
  const paymentFilters={all:'Todos',review:'Pendências',paid:'Confirmados',pending:'Aguardando pagamento',
    expired:'Link expirado',unlinked:'Sem cobrança online',test:'Pedidos de teste'};
  const paymentActions={test:'Marcar como teste',sale:'Remover marca de teste',reviewed:'Registrar conferência',reopened:'Reabrir conferência'};
  let paymentQuery={filter:'all',search:'',page:1};

  function paymentCard(item){
    const status=item.payment_status==='review'
      ? (item.reviewed?'Conferido pelo administrador':'Requer conferência')
      : paymentFilters[item.payment_status];
    const date=value=>value?esc(statusesDate.format(new Date(value))):'—';
    const providerMethod={pix:'Pix',credit_card:'Cartão'};
    return `<article class="panel stack">
      <h3>${esc(status)}${item.is_test?' · Teste':''}</h3>
      <p>Pedido <strong>${esc(item.id)}</strong> · ${esc(statusLabel(item.order_status))}</p>
      <p>Valor do pedido ${money(item.total_cents)} · Pago ${item.paid_cents===null?'—':money(item.paid_cents)} · ${esc(providerMethod[item.capture_method]||'Sem meio informado')}</p>
      <p>Criado ${date(item.created_at)} · Recebido ${date(item.received_at)} · Link válido até ${date(item.expires_at)}</p>
      <p>Transação ${esc(item.transaction_id||'—')} · Fatura ${esc(item.invoice_slug||'—')}</p>
      ${item.notices.length?'<ul>'+item.notices.map(n=>'<li>'+esc(n.event==='refunded'?'Aviso de estorno':'Aviso de cancelamento')+' · '+date(n.at)+'</li>').join('')+'</ul>':''}
      ${item.history.length?'<details><summary>Histórico da conferência</summary><ul>'+item.history.map(event=>'<li>'+esc(paymentActions[event.action])+' · '+date(event.created_at)+(event.note?' · '+esc(event.note):'')+'</li>').join('')+'</ul></details>':''}
      <form class="stack" data-payment-order="${esc(item.id)}">
        <label>Observação da conferência<input name="note" maxlength="500"></label>
        <div class="actions">
          <button name="action" value="${item.is_test?'sale':'test'}">${item.is_test?paymentActions.sale:paymentActions.test}</button>
          ${item.payment_status==='review'?'<button name="action" value="'+(item.reviewed?'reopened':'reviewed')+'">'+(item.reviewed?paymentActions.reopened:paymentActions.reviewed)+'</button>':''}
        </div><p role="status"></p>
      </form>
    </article>`;
  }

  async function drawPayments(){
    const panel=content.querySelector('[data-payments]');
    panel.innerHTML=`<form class="actions" data-payment-filters>
      <label>Buscar pedido ou referência<input name="search" value="${esc(paymentQuery.search)}" maxlength="150"></label>
      <label>Situação<select name="filter">${selectOptions(paymentFilters,paymentQuery.filter)}</select></label>
      <button>Filtrar</button></form><div data-payment-results aria-live="polite">Consultando pagamentos…</div>`;
    const filters=panel.querySelector('[data-payment-filters]');
    filters.onsubmit=event=>{
      event.preventDefault();
      paymentQuery={search:filters.elements.search.value.trim(),filter:filters.elements.filter.value,page:1};
      drawPayments();
    };
    const results=panel.querySelector('[data-payment-results]');
    try{
      const {rows,count}=await api('admin/payments?'+new URLSearchParams(paymentQuery));
      const pages=Math.max(1,Math.ceil(count/20));
      results.innerHTML='<p>'+count+' pedido(s) · Página '+paymentQuery.page+' de '+pages+'</p>'+
        (rows.length?rows.map(paymentCard).join(''):'<p>Nenhum pagamento encontrado.</p>')+
        '<div class="actions">'+(paymentQuery.page>1?'<button data-step="-1">Anterior</button>':'')+
        (paymentQuery.page<pages?'<button data-step="1">Próxima</button>':'')+'</div>';
      results.querySelectorAll('[data-step]').forEach(button=>button.onclick=()=>{
        paymentQuery.page+=Number(button.dataset.step);
        drawPayments();
      });
      results.querySelectorAll('[data-payment-order]').forEach(form=>form.onsubmit=async event=>{
        event.preventDefault();
        if(!event.submitter) return;
        const button=event.submitter;
        const status=form.querySelector('[role=status]');
        button.disabled=true;
        try{
          await api('admin/payments','PUT',{id:form.dataset.paymentOrder,action:button.value,note:form.elements.note.value});
          await drawPayments();
        }catch(error){
          status.textContent=error.message;
          button.disabled=false;
        }
      });
    }catch(error){results.textContent=error.message;}
  }

  async function drawFinance(){
    const section=content.querySelector('[data-finance]');
    const request=++financeRequest;
    try {
      const report=await api('admin/finance?month='+encodeURIComponent(financeMonth));
      if(!section.isConnected||request!==financeRequest) return;
      const {receipts,entries,pending,legacy}=report;
      const total=category=>entries.filter(entry=>entry.category===category&&!entry.voided_at)
        .reduce((sum,entry)=>sum+entry.amount,0);
      const charges=total('fee')+total('expense')+total('tax')+total('refund');
      const result=receipts.received-receipts.cost-charges;
      const metrics=[
        ['Vendas brutas',receipts.gross],['Descontos',-receipts.discount],['Frete recebido',receipts.freight],
        ['Estornos',-total('refund')],['Receita líquida',receipts.received-total('refund')],
        ['Custo de produtos registrado',-receipts.cost],['Taxas',-total('fee')],
        ['Impostos',-total('tax')],['Despesas',-total('expense')],['Resultado apurado',result]
      ];
      section.innerHTML=`<h2>Financeiro</h2>
      <label>Mês de referência<input type="month" data-finance-month value="${esc(financeMonth)}" min="2000-01" max="2099-12" required></label>
      <div class="row">
        <p><strong>${money(receipts.received)}</strong> recebidos no mês · ${receipts.quantity} pedidos</p>
        <p><strong>${money(pending.amount)}</strong> a receber · ${pending.quantity} pedidos em aberto</p>
        <p><strong>${money(charges)}</strong> em saídas registradas no mês</p>
      </div>
      <h3>DRE gerencial</h3>
      <p class="muted">Vendas pelo mês da confirmação do pagamento. Saídas pela data lançada.</p>
      ${receipts.incomplete?'<p><strong>Resultado parcial.</strong> '+receipts.incomplete+' pedido(s) sem custo completo de estoque.</p>':''}
      ${legacy.quantity?'<p class="muted">'+legacy.quantity+' pedido(s) histórico(s) sem data de recebimento ficaram fora do cálculo.</p>':''}
      <dl>${metrics.map(([label,value])=>'<dt>'+label+'</dt><dd>'+money(value)+'</dd>').join('')}</dl>
      <form id="finance-entry" class="panel stack" data-id="${crypto.randomUUID()}">
        <h3>Registrar saída</h3>
        <div class="row">
          <label>Categoria<select name="category">${selectOptions(financeLabels,'expense')}</select></label>
          <label>Data<input type="date" name="day" value="${esc(financeMonth===today().slice(0,7)?today():financeMonth+'-01')}" required></label>
          <label>Valor (R$)<input type="number" name="amount" min=".01" step=".01" required></label>
        </div>
        <label>Descrição ou referência do pedido<input name="description" maxlength="200" required></label>
        <button type="submit" class="primary">Registrar saída</button>
      </form>
      <h3>Lançamentos do mês</h3>
      ${entries.length?entries.map(entry=>'<article class="panel"><p>'+esc(entry.day.split('-').reverse().join('/'))+' · '+esc(financeLabels[entry.category])+' · '+money(entry.amount)+' · '+esc(entry.description)+'</p>'+
        (entry.voided_at?'<p class="muted">Anulado</p>':'<button type="button" data-void-entry="'+esc(entry.id)+'">Anular lançamento</button>')+'</article>').join(''):'<p>Nenhuma saída registrada.</p>'}`;
    } catch(error){if(section.isConnected&&request===financeRequest) section.textContent=error.message;}
  }
  const orderEmailEvents={'order-received':'Pedido recebido','payment-confirmed':'Pagamento confirmado'};
  const orderEmailStatuses={pending:'Na fila',retry:'Em retentativa',accepted:'Aceito pelo provedor',failed:'Falha definitiva'};
  function drawOrderEmailHistory(panel) {
    const urlParams=new URLSearchParams(location.search);
    const fields={order:'emailOrder',event:'emailEvent',status:'emailStatus',from:'emailFrom',to:'emailTo'};
    let page=Math.min(2147483647,Math.max(1,parseInt(urlParams.get('emailPage'),10)||1));
    let request=0;
    let timer;
    panel.innerHTML=`<div class="row">
      <label>Código do pedido<input type="search" data-email-filter="order"></label>
      <label>Evento<select data-email-filter="event"><option value="">Todos</option>${selectOptions(orderEmailEvents,'')}</select></label>
      <label>Situação<select data-email-filter="status"><option value="">Todas</option>${selectOptions(orderEmailStatuses,'')}</select></label>
      <label>De<input type="date" data-email-filter="from"></label>
      <label>Até<input type="date" data-email-filter="to"></label></div>
      <p role="status" data-email-count></p>
      <div class="stock-table-scroll" role="region" aria-label="Histórico de envios" tabindex="0">
      <table class="stock-table"><thead><tr><th scope="col">Data</th><th scope="col">Evento</th><th scope="col">Pedido</th><th scope="col">Situação</th><th scope="col">Tentativas</th><th scope="col">Ação</th></tr></thead><tbody></tbody></table></div>
      <div class="actions" data-email-pages></div>`;
    const controls=[...panel.querySelectorAll('[data-email-filter]')];
    const body=panel.querySelector('tbody');
    const paging=panel.querySelector('[data-email-pages]');
    const status=panel.querySelector('[data-email-count]');
    let rows=[];
    function syncURL(){
      const url=new URL(location.href);
      for(const field of controls){
        const key=fields[field.dataset.emailFilter];
        if(field.value.trim()) url.searchParams.set(key,field.value.trim());
        else url.searchParams.delete(key);
      }
      if(page>1) url.searchParams.set('emailPage',page);
      else url.searchParams.delete('emailPage');
      history.replaceState(history.state,'',url);
    }
    const date=value=>value?statusesDate.format(new Date(value)):'—';
    async function load(){
      const current=++request;
      const query=new URLSearchParams({page});
      for(const field of controls) query.set(field.dataset.emailFilter,field.value.trim());
      status.textContent='Buscando envios…';
      body.replaceChildren();
      paging.replaceChildren();
      try{
        const result=await api('admin/order-email/history?'+query);
        if(!panel.isConnected||current!==request) return;
        ({rows,page}=result);
        syncURL();
        const pages=Math.ceil(result.total/25);
        status.textContent=result.total?result.total+' registro(s)':'Nenhum envio encontrado.';
        body.innerHTML=rows.map((row,index)=>'<tr><td>'+esc(date(row.created_at))+'</td><th scope="row">'+
          esc(orderEmailEvents[row.event])+'</th><td>'+esc(row.order_id)+'</td><td>'+esc(orderEmailStatuses[row.status])+
          '</td><td>'+esc(row.attempts)+'</td><td><button type="button" data-email-detail="'+index+'">Detalhes</button></td></tr>').join('');
        if(pages>1) paging.innerHTML='<button type="button" data-email-step="-1" '+(page===1?'disabled':'')+
          '>Anterior</button><span>Página '+page+' de '+pages+'</span><button type="button" data-email-step="1" '+
          (page===pages?'disabled':'')+'>Próxima</button>';
      } catch(error){if(panel.isConnected&&current===request) status.textContent=error.message;}
    }
    for(const field of controls){
      field.value=urlParams.get(fields[field.dataset.emailFilter])||'';
      field.oninput=()=>{
        page=1;syncURL();clearTimeout(timer);
        if(field.type==='search'){request++;paging.replaceChildren();timer=setTimeout(load,300);}
        else load();
      };
    }
    panel.onclick=event=>{
      const button=event.target.closest('button');
      if(!button) return;
      if(button.dataset.emailStep){clearTimeout(timer);page+=Number(button.dataset.emailStep);load();}
      if(button.hasAttribute('data-email-detail')){
        const row=rows[Number(button.dataset.emailDetail)];
        if(!row) return;
        dialog(orderEmailEvents[row.event],'<dl><dt>Pedido</dt><dd>'+esc(row.order_id)+'</dd><dt>Situação</dt><dd>'+
          esc(orderEmailStatuses[row.status])+'</dd><dt>Tentativas</dt><dd>'+esc(row.attempts)+'</dd><dt>Último erro</dt><dd>'+
          esc(row.last_error||'—')+'</dd><dt>Próxima tentativa</dt><dd>'+esc(row.finished_at?'—':date(row.next_attempt_at))+
          '</dd><dt>Referência do provedor</dt><dd>'+esc(row.provider_id||'—')+'</dd></dl>');
      }
    };
    load();
  }
  async function drawOrderEmail() {
    const section=content.querySelector('[data-order-email]');
    const historyView=new URLSearchParams(location.search).get('emailView')==='history';
    section.innerHTML='<div class="actions" aria-label="Seções de e-mail"><button type="button" data-email-view="models" aria-pressed="'+
      !historyView+'">Modelos</button><button type="button" data-email-view="history" aria-pressed="'+historyView+
      '">Histórico de envios</button></div><section data-email-view-content></section>';
    section.querySelectorAll('[data-email-view]').forEach(button=>button.onclick=()=>{
      const url=new URL(location.href);
      url.searchParams.set('emailView',button.dataset.emailView);
      history.replaceState(history.state,'',url);
      drawOrderEmail();
    });
    const panel=section.querySelector('[data-email-view-content]');
    if(historyView){drawOrderEmailHistory(panel);return;}
    panel.innerHTML=`<form class="stack">
      <label>Evento<select name="event"><option value="order-received">Pedido recebido</option><option value="payment-confirmed">Pagamento confirmado</option></select></label>
      <label>Assunto<input name="subject" required maxlength="100"></label>
      <label>Mensagem em texto simples<textarea name="description" required maxlength="600" rows="3"></textarea></label>
      <div class="email-editor-grid"><label>HTML completo<textarea name="source" required maxlength="50000" rows="16" spellcheck="false"></textarea></label>
      <div class="email-preview-pane"><span>Prévia do e-mail</span><iframe sandbox="" title="Prévia do e-mail"></iframe></div></div>
      <p class="muted email-variables">Variáveis do HTML <code>{{order_id}}</code>, <code>{{total}}</code>, <code>{{account_url}}</code> e <code>{{subject}}</code>.</p>
      <div class="actions"><button name="preview" type="submit" value="preview">Atualizar prévia</button>
      <button type="submit" value="save">Salvar rascunho</button><button type="submit" value="publish">Publicar modelo</button>
      <button name="send" type="submit" value="test" disabled>Enviar teste para minha conta</button></div>
      <p data-email-config></p><p role="status" class="message"></p>
      <p data-email-published class="muted"></p>
      <div class="actions"><button type="submit" value="backup">Criar versão</button>
        <label>Versões<select name="version"></select></label>
        <button type="button" data-compare-version disabled>Comparar HTML</button>
        <button type="button" data-restore-version disabled>Restaurar rascunho</button>
      </div><div class="row" data-email-comparison hidden><label>Rascunho atual<textarea readonly rows="12" data-compare-current></textarea></label><label>Versão salva<textarea readonly rows="12" data-compare-saved></textarea></label></div>
    </form>`;
    const form=panel.querySelector('form');
    const fields=form.elements;
    const message=form.querySelector('[role="status"]');
    let configured=false;
    const compare=form.querySelector('[data-compare-version]');
    const restore=form.querySelector('[data-restore-version]');
    const comparison=form.querySelector('[data-email-comparison]');
    async function update(action,reset=false) {
      const buttons=[...form.querySelectorAll('button')];
      buttons.forEach(button=>button.disabled=true);
      fields.event.disabled=true;
      message.textContent='';
      try {
        const version=fields.version.value;
        const payload={event:fields.event.value,...(!reset&&{subject:fields.subject.value,description:fields.description.value,source:fields.source.value})};
        const model=await api('admin/order-email','POST',{...payload,version,action:action==='preview'?undefined:action});
        if(action==='compare'){
          comparison.querySelector('[data-compare-current]').value=fields.source.value;
          comparison.querySelector('[data-compare-saved]').value=model.version.draft.source||'';
          comparison.hidden=false;
          return;
        }
        if(action==='test'){
          message.textContent='O provedor aceitou o envio. Confira sua caixa de entrada.';
          return;
        }
        comparison.hidden=true;
        configured=model.configured;
        if(reset){
          fields.subject.value=model.subject;
          fields.description.value=model.description;
          fields.source.value=model.source;
        }
        fields.version.replaceChildren(...model.versions.map(item=>new Option(statusesDate.format(new Date(item.date)),item.id)));
        if(version && model.versions.some(item=>item.id===version)) fields.version.value=version;
        form.querySelector('iframe').srcdoc=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`+model.html;
        if(action==='save') message.textContent='Rascunho salvo.';
        if(action==='backup') message.textContent='Versão criada.';
        if(action==='restore') message.textContent='Versão restaurada no rascunho.';
        if(action==='publish') message.textContent='Modelo publicado para novos avisos.';
        form.querySelector('[data-email-published]').textContent=action==='publish'?'Modelo personalizado publicado.':
          model.customPublished?'Modelo personalizado ativo'+(model.publishedAt?' desde '+statusesDate.format(new Date(model.publishedAt)):'')+'.':'Modelo padrão ativo.';
        form.querySelector('[data-email-config]').textContent=configured?
          'O teste será enviado para '+model.recipient+'.':'O Resend e o remetente ainda precisam ser configurados.';
      } catch(error){message.textContent=error.message;}
      finally {
        buttons.forEach(button=>button.disabled=false);
        fields.event.disabled=false;
        fields.send.disabled=!configured;
        compare.disabled=restore.disabled=!fields.version.value;
      }
    }
    compare.onclick=()=>update('compare',true);
    restore.onclick=()=>{if(confirm('Substituir o rascunho pela versão selecionada?')) update('restore',true);};
    fields.event.onchange=()=>update('preview',true);
    form.onsubmit=event=>{event.preventDefault();event.stopPropagation();const action=event.submitter?.value;if(action!=='publish'||confirm('Usar este modelo nos próximos e-mails automáticos?')) update(action);};
    await update('preview',true);
  }
  async function compareDeveloperVersions(endpoint,current,reference) {
    const {content:previous}=await api(endpoint+'&'+new URLSearchParams({reference}));
    const field=(label,value)=>'<label>'+label+'<textarea readonly rows="16" spellcheck="false">'+esc(value)+'</textarea></label>';
    dialog('Comparar versões','<div class="row">'+field('Rascunho atual',current)+
      field(reference==='published'?'Versão publicada':'Versão de backup',previous)+'</div>');
  }
  function drawDeveloperPages(directory,openPage) {
    directory.innerHTML=`<div class="row">
      <label>Buscar página<input type="search" data-page-search placeholder="Título ou endereço"></label>
      <label>Situação<select data-page-filter><option value="">Todas</option><option value="published">Publicadas</option><option value="draft">Rascunhos</option></select></label>
      </div><p data-page-count role="status"></p><div class="stock-table-scroll" role="region" aria-label="Páginas" tabindex="0">
      <table class="stock-table"><thead><tr><th scope="col">Título</th><th scope="col">Endereço</th><th scope="col">Situação</th><th scope="col">Ação</th></tr></thead><tbody></tbody></table></div>
      <div class="actions" data-page-pagination></div>`;
    const search=directory.querySelector('[data-page-search]');
    const filter=directory.querySelector('[data-page-filter]');
    const count=directory.querySelector('[data-page-count]');
    const body=directory.querySelector('tbody');
    const paging=directory.querySelector('[data-page-pagination]');
    let page=1,request=0,timer;
    async function load(){
      const current=++request;
      count.textContent='Buscando páginas…';
      body.replaceChildren();paging.replaceChildren();
      try{
        const result=await api('admin/developer/pages?'+new URLSearchParams({q:search.value,page,status:filter.value}));
        if(!directory.isConnected||current!==request) return;
        page=result.page;
        count.textContent=result.total?result.total+' página(s)':'Nenhuma página encontrada.';
        body.innerHTML=result.rows.map(item=>'<tr><th scope="row">'+esc(item.title)+'</th><td>/paginas/'+esc(item.slug)+
          '</td><td>'+(item.published_at?'Publicada':'Rascunho')+'</td><td><button type="button" data-open-page="'+esc(item.slug)+
          '">Editar</button></td></tr>').join('');
        const pages=Math.ceil(result.total/20);
        if(pages>1) paging.innerHTML='<button type="button" data-page-step="-1" '+(page===1?'disabled':'')+
          '>Anterior</button><span>Página '+page+' de '+pages+'</span><button type="button" data-page-step="1" '+
          (page===pages?'disabled':'')+'>Próxima</button>';
      } catch(error){if(directory.isConnected&&current===request) count.textContent=error.message;}
    }
    search.oninput=()=>{page=1;request++;clearTimeout(timer);timer=setTimeout(load,300);};
    filter.onchange=()=>{page=1;clearTimeout(timer);load();};
    directory.onclick=event=>{
      const button=event.target.closest('button');
      if(button?.dataset.openPage) openPage(button.dataset.openPage);
      if(button?.dataset.pageStep){page+=Number(button.dataset.pageStep);clearTimeout(timer);load();}
    };
    load();
    return load;
  }
  async function drawDeveloperFiles(container) {
    container.innerHTML=`<div class="stack">
      <label>Buscar arquivo<input type="search" data-source-search placeholder="Nome ou caminho"></label>
      <div class="developer-tree" data-source-tree aria-label="Pastas e arquivos"></div>
      <p data-source-path class="muted"></p>
      <section data-source-editor hidden><label>Código-fonte<textarea rows="18" spellcheck="false"></textarea></label>
      <div class="actions"><button data-source-action="save">Salvar rascunho</button>
      <button data-source-action="backup">Criar versão de backup</button><button data-source-action="download">Baixar arquivo</button></div>
      <label>Versões de backup<select data-source-version></select></label>
      <div class="actions"><button data-source-action="restore">Restaurar no rascunho</button>
      <button data-source-action="compare">Comparar backup</button><button data-source-action="published">Comparar versão publicada</button></div></section>
      <p role="status"></p></div>`;
    const search=container.querySelector('[data-source-search]');
    const tree=container.querySelector('[data-source-tree]');
    const breadcrumb=container.querySelector('[data-source-path]');
    const editor=container.querySelector('[data-source-editor]');
    const field=editor.querySelector('textarea');
    const versions=editor.querySelector('[data-source-version]');
    const status=container.querySelector('[role="status"]');
    const buttons=[...editor.querySelectorAll('button')];
    let opened='';
    let original='';
    const endpoint=path=>'admin/developer/files?'+new URLSearchParams({path});
    function render(data) {
      original=field.value=data.content;
      versions.replaceChildren(...data.versions.map(item=>new Option(new Date(item.date).toLocaleString('pt-BR'),item.id)));
      for(const action of ['restore','compare']) editor.querySelector('[data-source-action="'+action+'"]').disabled=!versions.value;
      editor.hidden=false;
    }
    let paths;
    try{({files:paths}=await api('admin/developer/files'));}
    catch(error){status.textContent=error.message;return;}
    function renderTree(){
      const root={folders:new Map(),files:[]};
      const query=norm(search.value.trim());
      for(const path of paths.filter(path=>norm(path).includes(query))){
        const segments=path.split('/');
        const name=segments.pop();
        let folder=root;
        for(const part of segments){
          if(!folder.folders.has(part)) folder.folders.set(part,{folders:new Map(),files:[]});
          folder=folder.folders.get(part);
        }
        folder.files.push({name,path});
      }
      const render=folder=>[...folder.folders].map(([name,child])=>'<details '+(query?'open':'')+'><summary>'+
        esc(name)+'</summary><div>'+render(child)+'</div></details>').join('')+folder.files.map(({name,path})=>
        '<button type="button" data-open-source="'+esc(path)+'"'+(opened===path?' aria-current="true"':'')+'>'+esc(name)+'</button>').join('');
      tree.innerHTML=render(root)||'<p>Nenhum arquivo encontrado.</p>';
    }
    renderTree();
    search.oninput=renderTree;
    let opening=0;
    tree.onclick=async event=>{
      const path=event.target.closest('[data-open-source]')?.dataset.openSource;
      if(!path||path===opened) return;
      if(opened && original!==field.value && !confirm('Trocar de arquivo e descartar as alterações desta tela?')) return;
      if(field.disabled) return;
      const current=++opening;
      status.textContent='Carregando arquivo…';
      try{
        const data=await api(endpoint(path));
        if(!container.isConnected||current!==opening) return;
        opened=path;
        breadcrumb.textContent=path.split('/').join(' / ');
        render(data);
        for(const button of tree.querySelectorAll('[data-open-source]')){
          if(button.dataset.openSource===path) button.setAttribute('aria-current','true');
          else button.removeAttribute('aria-current');
        }
        status.textContent='';
      } catch(error){if(current===opening) status.textContent=error.message;}
    };
    editor.onclick=async event=>{
      const action=event.target.closest('button')?.dataset.sourceAction;
      if(!action||!opened) return;
      if(action==='download'){
        const url=URL.createObjectURL(new Blob([field.value],{type:'text/plain;charset=utf-8'}));
        const anchor=document.createElement('a');
        anchor.href=url;
        anchor.download=opened.split('/').at(-1);
        anchor.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        return;
      }
      if(action==='compare'||action==='published'){
        try{await compareDeveloperVersions(endpoint(opened),field.value,action==='published'?'published':versions.value);}
        catch(error){status.textContent=error.message;}
        return;
      }
      if(action==='restore' && (!versions.value||!confirm('Substituir o rascunho pela versão selecionada?'))) return;
      const payload={action,content:field.value,version:versions.value};
      search.disabled=field.disabled=true;
      buttons.forEach(button=>button.disabled=true);
      try{
        render(await api(endpoint(opened),'PUT',payload));
        status.textContent={save:'Rascunho salvo.',backup:'Versão de backup criada.',restore:'Versão restaurada no rascunho.'}[action];
      } catch(error){status.textContent=error.message;}
      finally{
        search.disabled=field.disabled=false;
        buttons.forEach(button=>button.disabled=false);
        for(const action of ['restore','compare']) editor.querySelector('[data-source-action="'+action+'"]').disabled=!versions.value;
      }
    };
  }
  function drawDeveloper() {
    const panel=content.querySelector('[data-developer]');
    const filesView=new URLSearchParams(location.search).get('developerView')==='files';
    const navigation='<div class="actions" aria-label="Seções do desenvolvedor"><button type="button" data-dev-view="pages" aria-pressed="'+
      !filesView+'">Páginas do site</button><button type="button" data-dev-view="files" aria-pressed="'+filesView+'">Arquivos</button></div>';
    function bindNavigation(){
      panel.querySelectorAll('[data-dev-view]').forEach(button=>button.onclick=()=>{
        const url=new URL(location.href);
        url.searchParams.set('developerView',button.dataset.devView);
        history.replaceState(history.state,'',url);
        drawDeveloper();
      });
    }
    if(filesView){
      panel.innerHTML=navigation+'<section data-developer-files></section>';
      bindNavigation();
      drawDeveloperFiles(panel.querySelector('[data-developer-files]'));
      return;
    }
    panel.innerHTML=navigation+`<section data-developer-pages></section>
      <form class="stack"><label>Endereço da página
        <input name="slug" required maxlength="60" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="ex.: politica-de-entrega"></label>
        <button type="submit">Abrir ou criar rascunho</button>
      </form>
      <section class="stack" data-page-editor hidden>
        <p data-page-state></p>
        <label>HTML<textarea rows="16" maxlength="50000" spellcheck="false"></textarea></label>
        <div class="actions">
          <button data-page-action="preview">Atualizar prévia</button>
          <button data-page-action="save">Salvar rascunho</button>
          <button data-page-action="backup">Criar versão de backup</button>
          <button data-page-action="publish">Publicar página</button>
          <button data-page-action="unpublish">Retirar do ar</button>
          <a data-page-link hidden target="_blank" rel="noopener noreferrer">Abrir página publicada</a>
        </div>
        <label>Versões de backup<select data-page-version></select></label><div class="actions"><button data-page-action="restore">Restaurar no rascunho</button>
        <button data-page-action="compare">Comparar backup</button><button data-page-action="published">Comparar versão publicada</button></div>
        <iframe sandbox="" title="Prévia da página HTML" style="width:100%;min-height:400px;border:0"></iframe>
      </section><p class="message" role="status"></p>`;
    drawDeveloperFiles(panel.querySelector('[data-developer-files]'));
    const form=panel.querySelector('form');
    const editor=panel.querySelector('[data-page-editor]');
    const field=editor.querySelector('textarea');
    const message=panel.querySelector('[role="status"]');
    const link=editor.querySelector('[data-page-link]');
    const versions=editor.querySelector('[data-page-version]');
    function renderPageVersions() {
      versions.replaceChildren(...page.versions.map(item=>new Option(new Date(item.date).toLocaleString('pt-BR'),item.id)));
    }
    const buttons=[...editor.querySelectorAll('button')];
    const sample='<!doctype html>\n<html lang="pt-BR">\n<meta charset="utf-8">\n<title>Nova página</title>\n<h1>Nova página</h1>\n<p>Escreva o conteúdo aqui.</p>\n</html>';
    let page;
    let slug;
    function preview(){
      const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
      editor.querySelector('iframe').srcdoc='<meta http-equiv="Content-Security-Policy" content="'+policy+'">'+field.value;
    }
    const endpoint=value=>'admin/developer/page?'+new URLSearchParams({slug:value});
    function controls(busy) {
      for(const control of [...form.elements,field,...buttons]) control.disabled=busy;
      if(busy || !page) return;
      editor.querySelector('[data-page-action="publish"]').disabled=!page.updatedAt||field.value!==page.html;
      editor.querySelector('[data-page-action="unpublish"]').disabled=!page.publishedAt;
      for(const action of ['restore','compare']) editor.querySelector('[data-page-action="'+action+'"]').disabled=!versions.value;
      editor.querySelector('[data-page-action="published"]').disabled=!page.publishedAt;
      link.hidden=!page.publishedAt;
      link.href=page.path;
      editor.querySelector('[data-page-state]').textContent=page.path+(page.publishedAt?' · Publicada':' · Rascunho');
    }
    field.oninput=()=>controls(false);
    async function openPage(next){
      if(page && field.value!==(page.html||sample) && !confirm('Trocar de página e descartar as alterações desta tela?')) return;
      slug=next;
      form.elements.slug.value=next;
      editor.hidden=true;
      page=null;
      controls(true);
      message.textContent='';
      try{
        page=await api(endpoint(slug));
        field.value=page.html||sample;
        renderPageVersions();
        editor.hidden=false;
        preview();
      } catch(error){ message.textContent=error.message; }
      finally { controls(false); }
    };
    form.onsubmit=event=>{event.preventDefault();event.stopPropagation();openPage(form.elements.slug.value);};
    const refreshPages=drawDeveloperPages(panel.querySelector('[data-developer-pages]'),openPage);
    editor.onclick=async event=>{
      const action=event.target.closest('button')?.dataset.pageAction;
      if(!action||!page) return;
      if(action==='preview'){preview();return;}
      if(action==='compare'||action==='published'){
        try{await compareDeveloperVersions(endpoint(slug),field.value,action==='published'?'published':versions.value);}
        catch(error){message.textContent=error.message;}
        return;
      }
      if(action==='publish' && !confirm('Publicar o rascunho em '+page.path+'?')) return;
      if(action==='restore' && (!versions.value||!confirm('Substituir o rascunho pela versão selecionada?'))) return;
      if(action==='unpublish' && !confirm('Retirar '+page.path+' do ar? O rascunho será mantido.')) return;
      controls(true);
      message.textContent='';
      try{
        page=await api(endpoint(slug),'PUT',{action,html:field.value,version:versions.value});
        renderPageVersions();
        refreshPages();
        if(action==='restore'){field.value=page.html;preview();}
        message.textContent={save:'Rascunho salvo.',backup:'Versão de backup criada.',restore:'Versão restaurada no rascunho.',publish:'Página publicada.',unpublish:'Página retirada do ar.'}[action];
      } catch(error){ message.textContent=error.message; }
      finally { controls(false); }
    };
  }
  const tabs={orders:'Pedidos',payments:'Pagamentos',orderEmail:'E-mails',products:'Produtos',inventory:'Estoque',finance:'Financeiro',home:'Página inicial',settings:'Configurações',coupons:'Cupons',users:'Usuários',permissions:'Permissões',backup:'Backup e catálogo',developer:'Desenvolvedor'};
  const adminGroups={
    Vendas:['orders','payments','finance','coupons'],
    Catálogo:['products','inventory'],
    Site:['home','orderEmail','developer'],
    Administração:['settings','users','permissions','backup']
  };
  function adminMenu(visible) {
    const previous=[...content.querySelectorAll('[data-admin-group]')];
    const expanded=new Set(previous.filter(group=>group.open).map(group=>group.dataset.adminGroup));
    const desktop=window.matchMedia('(min-width: 900px)').matches;
    const groups=Object.entries(adminGroups).map(([name,items])=>{
      const links=items.filter(id=>visible.includes(id));
      if(!links.length) return '';
      const open=links.includes(tab)||expanded.has(name)||(!previous.length&&desktop);
      return '<details data-admin-group="'+name+'" '+(open?'open':'')+'><summary>'+name+'</summary><ul>'+
        links.map(id=>'<li><button type="button" data-tab="'+id+'"'+(id===tab?' aria-current="page"':'')+
          '>'+tabs[id]+'</button></li>').join('')+'</ul></details>';
    }).join('');
    return '<nav aria-label="Seções administrativas" class="admin-menu">'+groups+'</nav>';
  }
  function draw(message=''){
    const visible=data.role==='admin'?Object.keys(tabs).filter(key=>key==='payments'?data.payments:!['inventory','finance'].includes(key)||data.inventory):['orders',...(Object.values(data.permissions).some(p=>p!=='none')?['settings']:[])];
    if(!visible.includes(tab)) tab='orders';
    clearTimeout(searchTimer);
    const body=listState[tab]?filters(tab):{home:homeSettings,settings,permissions,backup,developer:()=>'<section class="panel stack" data-developer></section>',orderEmail:()=>'<section class="panel stack" data-order-email></section>',payments:()=>'<section class="stack" data-payments></section>',finance:()=>'<section class="panel stack" data-finance>Carregando financeiro…</section>',inventory:()=>'<section class="panel stack" data-inventory>Carregando estoque…</section>'}[tab]();
    const forms={
      products:()=>'<button type="button" class="primary" data-new-product>Adicionar produto</button>',
      coupons:()=>'<details class="panel"><summary>Criar cupom</summary>'+couponForm()+'</details>'
    };
    const menu=adminMenu(visible);
    content.innerHTML='<div class="admin-layout">'+menu+'<section class="admin-main" aria-labelledby="admin-section-title">'+
      '<div class="admin-toolbar"><h2 id="admin-section-title" tabindex="-1">'+tabs[tab]+'</h2><button type="button" data-refresh>Atualizar</button></div>'+
      '<p class="message" role="status">'+esc(message)+'</p>'+(forms[tab]?.()||'')+body+
      '</section></div><dialog id="admin-dialog" aria-labelledby="admin-dialog-title"></dialog>';
    const importForm=content.querySelector('#catalog-import');
    if(importForm) importForm.elements.file.onchange=()=>{
      importForm.dataset.confirmation='';
      importForm.querySelector('.message').textContent='';
      importForm.querySelector('[data-import-preview]').replaceChildren();
      importForm.querySelector('[data-import-confirm]').hidden=true;
    };
    if(tab==='payments') drawPayments();
    else if(tab==='orderEmail') drawOrderEmail();
    else if(tab==='developer') drawDeveloper();
    else if(tab==='inventory') drawInventory();
    else if(tab==='finance') drawFinance();
    else renderList();
  }
  content.oninput=event=>{
    const field=event.target;
    if(field.form?.id==='home-settings'){
      field.form.querySelector('[data-home-preview]').innerHTML=homePreview(homeFields(field.form.elements));
      return;
    }
    if(field.matches('[data-product] [name="ebc"]')){
      field.form.querySelector('[data-beer-preview]').innerHTML=beerColorBadge(field.validity.valid?field.valueAsNumber:null);
      return;
    }
    if(field.dataset.listField!=='q') return;
    listState[tab].q=field.value;
    listState[tab].page=1;
    clearTimeout(searchTimer);
    if(tab==='orders'||tab==='products'){
      if(tab==='products') saveProductURL();
      listRequest++;
      searchTimer=setTimeout(renderList,240);
    } else renderList();
  };
  content.onchange=event=>{
    const field=event.target;
    if(field.hasAttribute('data-finance-month')&&field.value&&field.validity.valid){
      financeMonth=field.value;
      drawFinance();
      return;
    }
    if(field.dataset.listField && field.dataset.listField!=='q'){
      listState[tab][field.dataset.listField]=field.value;
      listState[tab].page=1;
      if(tab==='products') saveProductURL();
      clearTimeout(searchTimer);
      renderList();
    }
    if(field.matches('[data-product] [name="category"]')){
      const group=field.form.querySelector('[data-beer-color]');
      group.hidden=group.disabled=field.value!=='Cervejas';
    }
    const restriction=field.closest('form[data-restriction]');
    if(restriction && ['kind','duration'].includes(field.name)){
      const fields=restriction.elements;
      const clear=fields.kind.value==='clear';
      if(field.name==='kind'&&!clear) fields.duration.value=fields.kind.value==='banned'?'permanent':'24';
      const hours=fields.duration.value==='custom'&&!clear;
      const timing=restriction.querySelector('[data-restriction-timing]');
      timing.hidden=clear;
      timing.disabled=clear;
      restriction.querySelector('[data-restriction-hours]').hidden=!hours;
      fields.hours.disabled=!hours;
      fields.hours.required=hours;
    }
    if(field.matches('[data-coupon] select')) field.form.elements.amount.max=field.value==='percent'?'100':'999999.99';
  };
  async function update(path,payload){
    await api('admin/'+path,'PUT',payload);
    data=await api('admin');
    content.querySelector('#admin-dialog')?.close();
    draw('Alterações salvas.');
  }
  content.onclick=async e=>{
    const button=e.target.closest('button');
    if(!button) return;
    if(button.hasAttribute('data-close-dialog')){button.closest('dialog').close();return;}
    if(button.hasAttribute('data-new-product')){dialog('Adicionar produto',productForm());return;}
    if(button.dataset.quickProduct){
      const product=productRows.find(item=>item.id===button.dataset.quickProduct);
      if(!product) return;
      dialog('Edição rápida · '+product.name,`<form class="stack" data-quick-form="${esc(product.id)}">
        <label>Preço normal (R$)<input name="price" type="number" min="0" step=".01" value="${product.price===null?'':product.price/100}"></label>
        <label>Preço promocional (R$)<input name="promo" type="number" min="0" step=".01" value="${product.promo===null?'':product.promo/100}"></label>
        <label class="check"><input name="active" type="checkbox" ${product.active?'checked':''}> Exibir no catálogo</label>
        <button type="submit" class="primary">Salvar alterações</button></form>`);
      return;
    }
    if(button.dataset.editProduct){
      button.disabled=true;
      try{
        const product=await api('admin/products?'+new URLSearchParams({id:button.dataset.editProduct}));
        if(button.isConnected) dialog('Ficha · '+product.name,productForm(product));
      } catch(error){if(button.isConnected) announce(error.message);}
      finally{button.disabled=false;}
      return;
    }
    if(button.dataset.restrictUser){
      const user=data.users.find(item=>item.id===button.dataset.restrictUser);
      if(user) dialog('Acesso de '+(user.name||user.email),restrictionForm(user));
      return;
    }
    if(button.hasAttribute('data-import-confirm')){if(await importFrom(button.form,true)) data=await api('admin');return;}
    if(button.dataset.tab){
      if(tab===button.dataset.tab) return;
      tab=button.dataset.tab;
      const url=new URL(location.href);
      url.searchParams.set('secao',tab);
      clearInactiveEmailFilters(url,tab);
      history.replaceState(history.state,'',url);
      draw();
      content.querySelector('#admin-section-title').focus();
      return;
    }
    try{
      if(button.hasAttribute('data-export-excel')){
        button.disabled=true;
        try {
          const excel=await loadCatalogExcel();
          const {products}=await api('admin/catalog-file');
          await excel.download(products);
        } finally { button.disabled=false; }
        return;
      }
      if(button.hasAttribute('data-refresh')){data=await api('admin');draw();return;}
      if(button.dataset.orderQueue){
        const state=listState.orders;
        state.status=button.dataset.orderQueue==='all'?'':button.dataset.orderQueue;
        state.page=1;
        clearTimeout(searchTimer);
        for (const queue of content.querySelectorAll('[data-order-queue]')) {
          queue.setAttribute('aria-pressed',String(queue===button));
        }
        await renderList();
        return;
      }
      if(button.dataset.listPage){
        listState[tab].page+=Number(button.dataset.listPage);
        if(tab==='products') saveProductURL();
        await renderList();
        return;
      }
      if(button.dataset.voidEntry){
        if(!confirm('Anular este lançamento financeiro?')) return;
        button.disabled=true;
        await update('finance/void',{id:button.dataset.voidEntry});
        return;
      }
      if(button.dataset.removeProduct || button.dataset.restore){
        const restore=Boolean(button.dataset.restore);
        if(!restore&&!confirm('Excluir este produto do catálogo? Você poderá restaurá-lo pela lixeira.')) return;
        button.disabled=true;
        await update('product-removal',{id:button.dataset.restore||button.dataset.removeProduct,restore});
        return;
      }
      if(button.dataset.order){
        if(button.dataset.status==='cancelled'&&!confirm('Cancelar este pedido?')) return;
        button.disabled=true;
        await update('order',{id:button.dataset.order,status:button.dataset.status});
      }
    } catch(error){content.querySelector('.message').textContent=error.message;button.disabled=false;}
  };
  content.onsubmit=async e=>{
    e.preventDefault();
    const form=e.target;
    if(form.id==='catalog-import'){await importFrom(form);return;}
    const submit=form.querySelector('button[type=submit], button:not([type])');
    submit.disabled=true;
    const fields=form.elements;
    const amount=name=>fields[name].value===''?null:Math.round(Number(fields[name].value)*100);
    const lines=name=>fields[name].value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    try{
      if(form.hasAttribute('data-quick-form')){
        await update('product-quick',{id:form.dataset.quickForm,price:amount('price'),promo:amount('promo'),active:fields.active.checked});
      } else if(form.id==='finance-entry'){
        await update('finance/entry',{id:form.dataset.id,category:fields.category.value,day:fields.day.value,amount:amount('amount'),description:fields.description.value,source:fields.source.value});
      } else if(form.id==='stock-movement'){
        const kind=fields.kind.value;
        const quantity=fields.quantity.valueAsNumber;
        await update('inventory/movement',{id:form.dataset.id,productId:fields.productId.value,kind,quantity:kind==='loss'?-Math.abs(quantity):quantity,unitCost:amount('unitCost'),reason:fields.reason.value});
      } else if(form.id==='home-settings'){
        const payload=homeFields(fields);
        if(payload.featured.length>4) throw new Error('Selecione até quatro produtos para os destaques.');
        await update('home',payload);
      } else if(form.dataset.scope){
        const scope=form.dataset.scope;
        const payload={
          delivery:()=>({prefix:fields.prefix.value,fee:amount('fee')??0}),
          contact:()=>({contact:fields.contact.value}),
          backgrounds:()=>({backgrounds:Object.fromEntries(brands.map((brand,i)=>[brand,fields['bg'+i].value]))})
        };
        await update('settings',{scope,...payload[scope]()});
      } else if(form.id==='permissions') await update('permissions',Object.fromEntries(new FormData(form)));
      else if(form.dataset.restriction){
        const kind=fields.kind.value;
        const hours=fields.duration.value==='permanent'?null:Number(fields.duration.value==='custom'?fields.hours.value:fields.duration.value);
        await update('user-restriction',{id:form.dataset.restriction,kind,hours,reason:fields.reason.value});
      }
      else if(form.dataset.user) await update('user',{id:form.dataset.user,role:fields.role.value});
      else if(form.hasAttribute('data-coupon')) await update('coupon',{code:fields.code.value,kind:fields.kind.value,amount:amount('amount'),active:fields.active.checked,create:!form.dataset.coupon});
      else await update('product',{specs:lines('specs').map(line=>{
        const separator=line.indexOf(':');
        if(separator<1) throw new Error('Use o formato campo: valor na ficha técnica.');
        return {label:line.slice(0,separator),val:line.slice(separator+1)};
      }),sensory:lines('sensory'),id:form.dataset.product,name:fields.name.value,brand:fields.brand.value,category:fields.category.value,ebc:fields.category.value==='Cervejas'&&fields.ebc.value!==''?fields.ebc.valueAsNumber:null,style:fields.style.value,profile:fields.profile.value,description:fields.description.value,pairings:lines('pairings'),photos:lines('photos'),price:amount('price'),promo:amount('promo'),artwork:fields.artwork.checked,illustrative:fields.illustrative.checked,active:fields.active.checked,seasonal:fields.seasonal.checked,inStock:fields.inStock.checked});
    } catch(error){
      const message=form.closest('dialog')?.querySelector('[data-dialog-message]');
      if(message) message.textContent=error.message;
      else announce(error.message);
      submit.disabled=false;
    }
  };
  draw();
}
async function paymentReturn() {
  const id=new URLSearchParams(location.search).get('order_nsu')||
    new URLSearchParams(location.search).get('pedido');
  // Clear provider callback parameters. The account API supplies the real state.
  history.replaceState(null,'',id?'/pagamento?pedido='+encodeURIComponent(id):'/pagamento');
  page('<h1>Retorno do pagamento</h1><section class="panel stack"><div data-payment-state aria-live="polite">Consultando pagamento…</div>'+
    '<a class="button" href="/minha-conta">Ver meus pedidos</a></section>');
  const panel=main.querySelector('[data-payment-state]');
  const states={
    confirmed:['Pagamento confirmado','Seu pedido já aparece como pago em Minha conta.'],
    verifying:['Pagamento em verificação','Estamos aguardando a confirmação da InfinitePay.'],
    expired:['Link expirado','O pedido continua disponível no histórico.'],
    review:['Pagamento em conferência','A loja está conferindo a transação antes de liberar o pedido.'],
    cancelled:['Pedido cancelado','Consulte o histórico para verificar os detalhes.']
  };
  let timer;
  let deadline=Date.now()+45000;
  const statusButton='<p><button type="button" data-refresh-payment>Consultar novamente</button></p>';
  async function refresh(){
    clearTimeout(timer);
    if(!id){
      panel.textContent='Abra o pedido pelo histórico para consultar o pagamento.';
      return;
    }
    try{
      const result=await api('payments/infinitepay/status?'+new URLSearchParams({id}));
      reconcileCart({id:result.owner},[result]);
      const [title,description]=states[result.paymentState];
      const contact=result.contact && ['expired','review'].includes(result.paymentState)
        ? '<p><a class="button" target="_blank" rel="noopener" href="https://wa.me/'+esc(result.contact)+'?text='+encodeURIComponent('Olá! Preciso de ajuda com o pagamento do pedido '+id)+'">Falar com o Tavernáculo</a></p>'
        : '';
      panel.innerHTML='<h2>'+title+'</h2><p>'+description+'</p><p>Pedido <strong>'+esc(id)+'</strong> · '+money(result.total)+'</p>'+
        (result.canRetry?payButton(id,'Gerar novo link'):contact)+
        (['verifying','review'].includes(result.paymentState)?statusButton:'');
      bindPaymentButtons();
      if(result.paymentState==='verifying'&&Date.now()<deadline) timer=setTimeout(refresh,4000);
    }catch(error){
      panel.innerHTML='<p>'+esc(error.message)+'</p>'+(error.status===401||error.status===404?'':statusButton);
    }
    const button=panel.querySelector('[data-refresh-payment]');
    if(button) button.onclick=()=>{
      deadline=Date.now()+45000;
      refresh();
    };
  }
  window.addEventListener('pagehide',()=>clearTimeout(timer),{once:true});
  await refresh();
}

async function initialize() {
  const path=location.pathname.replace(/\/$/,'');
  try {
    if(path==='/pagamento') return await paymentReturn();
    if(path==='/admin') return await admin();
    if(path==='/minha-conta') return await myAccount();
    store=await api('catalog');
    if(path==='/sobre') aboutPage();
    else if(path==='/marcas') brandsPage();
    else if(path.startsWith('/marcas/')) brandsPage(path.slice(8));
    else if(path==='/mapa') map();
    else if(path==='/sacola') {
      const account=await api('account');
      const pending=reconcileCart(account.user,account.orders||[]);
      if(pending) return pendingCheckout(pending,account.onlinePayment,account.contact);
      bag(account.user);
    }
    else if(path.startsWith('/produto/')) product(decodeURIComponent(path.slice(9)));
    else shop();
  } catch(error) {
    page('<h1>Vitrine indisponível</h1><p>'+esc(error.message)+'</p><a class="button" href="">Tentar novamente</a>');
  }
}
initialize();
