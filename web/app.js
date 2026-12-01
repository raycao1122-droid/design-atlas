const $ = selector => document.querySelector(selector);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
const views = {
  cases: ['案例索引','CASE INDEX'],
  styles: ['风格档案','VISUAL STYLES'],
  layouts: ['标题版式','TITLE COMPOSITION'],
  fonts: ['字体实验','TYPE LAB'],
  favorites: ['收藏','SAVED REFERENCES']
};
const state = {view:'cases', query:'', category:'', shown:24, favorite:new Set(), zh:'从细节读懂车身设计', en:'BMW X5 / DESIGN STUDY', size:29, labStatus:''};
const COLLECTIONS = ['cases','styles','layouts','fonts','cnFonts','enFonts','compositions','palettes','spaces','textures'];
const safeUrl = value => {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; }
  catch { return ''; }
};
const localKey = 'design-atlas-favorites-v2';
function getSaved() {
  try { return JSON.parse(localStorage.getItem(localKey) || '[]'); }
  catch { return []; }
}
state.favorite = new Set(getSaved());
let atlas = {...JSON.parse($('#atlasData').textContent),...Object.fromEntries(Object.entries(JSON.parse($('#atlasElements').textContent)).filter(([key])=>key!=='schema'))};
let atlasMeta = JSON.parse($('#atlasMeta').textContent);
const gas = typeof google !== 'undefined' && Boolean(google.script?.run);
function server(method, args = []) {
  return new Promise((resolve, reject) => google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[method](...args));
}
const remoteFonts = new Map();
function loadFont(name, weight) {
  const key = name + ':' + weight;
  if (!remoteFonts.has(key)) {
    const link = node('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name) + ':wght@' + Number(weight) + '&display=swap';
    const result = new Promise(resolve => {
      const timer = setTimeout(() => resolve(false), 7000);
      link.onload = () => {
        clearTimeout(timer);
        document.fonts.load(Number(weight) + ' 24px "' + name.replaceAll('"','') + '"', /SC|WenKai|XiaoWei|Ma Shan/.test(name) ? '从细节读懂车身设计' : 'BMW DESIGN').then(faces => resolve(faces.length > 0)).catch(() => resolve(false));
      };
      link.onerror = () => { clearTimeout(timer); resolve(false); };
      document.head.append(link);
    });
    remoteFonts.set(key, result);
  }
  return remoteFonts.get(key);
}
function officialLink(label, url) {
  const a = node('a', label);
  a.href = safeUrl(url);
  a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}
function renderSourceImage(item, cover, eager = false) {
  const box = node('span',null,cover ? 'cover' : '');
  if (!item.image && !item.imageSource) {
    box.append(node('span',item.category + ' / 仅原作链接','placeholder'));
    return box;
  }
  const picture = node('img');
  picture.alt = item.title;
  picture.decoding = 'async';
  if (!eager) picture.loading = 'lazy';
  if (item.width > 0 && item.height > 0) {
    picture.width = item.width;
    picture.height = item.height;
  }
  const local = !gas && /^images\/[A-Z]+-\d+\.jpg$/.test(item.image || '') ? item.image : '';
  const external = safeUrl(item.imageSource);
  picture.src = local || external;
  picture.addEventListener('error', () => {
    if (local && external && picture.getAttribute('src') === local) { picture.src = external; return; }
    picture.replaceWith(node('span','图像暂不可用 · 查看来源','placeholder'));
  });
  box.append(picture);
  return box;
}
const previewObserver = new ResizeObserver(entries => entries.forEach(({target,contentRect})=>{
  target.querySelector('.titlebox').style.setProperty('--px', contentRect.width * Number(target.dataset.size) / 100 + 'px');
}));
function makePreview(item, headline = '从细节读懂\n车身设计', caption = 'BMW X5 / DESIGN STUDY', photo = '') {
  const [mode,x,y,w,size,align,angle,decoration] = item.preview;
  const frame = node('span',null,'preview' + (photo ? '' : ' blank'));
  if (photo) {
    const raw = node('img'); raw.alt = ''; raw.src = photo; frame.append(raw);
  }
  const title = node('span',null,'titlebox ' + mode + ' ' + decoration);
  for (const [varName,value] of Object.entries({x:x+'%',y:y+'%',w:w+'%',px:'16px',align,angle:angle+'deg'})) title.style.setProperty('--'+varName,value);
  if (item.id === 'T11') title.style.fontFamily = 'var(--serif)';
  if (item.id === 'T02') {
    const mask = node('span',null,'abstract-mask');
    mask.setAttribute('aria-hidden','true');
    frame.append(mask);
  }
  if (caption) title.append(node('small',caption));
  headline.split('\n').slice(0,3).forEach(line => title.append(node('strong',line)));
  frame.append(title);
  previewObserver.observe(frame);
  frame.dataset.size=size;
  return frame;
}
function fontSample(item) {
  const b = node('div', null,'fontSample');
  const cn = node('strong',state.zh || ' ');
  const latin = node('span',state.en || ' ');
  cn.style.fontFamily = '"' + item.chinese + '","Noto Sans CJK SC",sans-serif';
  latin.style.fontFamily = '"' + item.latin + '",sans-serif';
  cn.style.fontSize = state.size + 'px'; latin.style.fontSize = Math.round(state.size * .72) + 'px';
  cn.style.fontWeight = item.cnWeight; latin.style.fontWeight = item.enWeight;
  b.append(cn,latin);
  return b;
}
function fontLabControl() {
  const box = node('div',null,'lab');
  const labels = [['中文样文','zh','text'],['英文样文','en','text'],['中文字号','size','range']];
  for (const [label,key,type] of labels) {
    const field = node('label',label);
    const input = node('input');
    input.type = type; input.value = state[key];
    if (type === 'range'){input.min = 16;input.max = 42;}
    else input.maxLength = 75;
    input.oninput = () => {
      state[key] = type === 'range' ? Number(input.value) : input.value;
      document.querySelectorAll('.fontSample').forEach(old => {
        const item = atlas.fonts.find(x => x.id === old.dataset.font);
        if (!item) return;
        const next = fontSample(item); next.dataset.font = item.id; old.replaceWith(next);
      });
    };
    field.append(input); box.append(field);
  }
  return box;
}
function styleSwatches(item) {
  const b = node('div',null,'swatches');
  item.colors.forEach(color => { const s = node('span'); s.style.background = color; s.title = color; b.append(s); });
  return b;
}
function saveButton(item) {
  const isSaved = state.favorite.has(item.id);
  const b = node('button', isSaved ? '★' : '☆','save');
  b.type = 'button'; b.dataset.save = item.id;
  b.setAttribute('aria-label', (isSaved ? '取消收藏 ' : '收藏 ') + item.title);
  b.setAttribute('aria-pressed',String(isSaved));
  b.onclick = () => {
    const enabled = !state.favorite.has(item.id);
    if (enabled) state.favorite.add(item.id); else state.favorite.delete(item.id);
    try { localStorage.setItem(localKey,JSON.stringify([...state.favorite])); } catch {}
    if (gas) server('setAtlasFavorite',[item.id,enabled]).catch(() => {
      $('#dataStatus').textContent = '收藏已保存在本机 · Drive 同步失败';
    });
    $('#favCount').textContent = state.favorite.size || '';
    if (state.view === 'favorites' && !enabled) { renderCards(); return; }
    document.querySelectorAll('[data-save]').forEach(btn => {
      if (btn.dataset.save !== item.id) return;
      btn.textContent = enabled ? '★' : '☆';
      btn.setAttribute('aria-pressed',String(enabled));
      btn.setAttribute('aria-label',(enabled ? '取消收藏 ' : '收藏 ') + item.title);
    });
  };
  return b;
}
function renderCard(item) {
  const card = node('article',null,'card');
  card.dataset.id = item.id;
  const tile = node('button',null,'tile');
  tile.type='button'; tile.setAttribute('aria-label','查看 ' + item.title);
  tile.onclick = () => openDetail(item);
  if (item.kind === 'cases') tile.append(renderSourceImage(item,true));
  if (item.kind === 'styles') tile.append(styleSwatches(item));
  if (item.kind === 'layouts') tile.append(makePreview(item,item.sample));
  if (!['cases','styles','layouts','fonts'].includes(item.kind) && typeof window.atlasElementPreview==='function') tile.append(window.atlasElementPreview(item));
  if (item.kind === 'fonts') {
    const sample = fontSample(item); sample.dataset.font = item.id; tile.append(sample);
    fontQueue.observe(tile);
    tile.dataset.fontRequest = item.id;
  }
  const meta = node('div',null,'meta');
  const label = node('div');
  const h = node('h3');
  const name = node('button',item.title,'name'); name.type='button'; name.onclick=tile.onclick; h.append(name);
  label.append(h,node('p',[item.category,item.kind === 'cases' ? item.artist || item.source : item.id].filter(Boolean).join(' / ')));
  meta.append(label,saveButton(item)); card.append(tile,meta);
  return card;
}
const fontQueue = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  fontQueue.unobserve(entry.target);
  const item = atlas.fonts.find(font => font.id === entry.target.dataset.fontRequest);
  if (item) { loadFont(item.chinese,item.cnWeight); loadFont(item.latin,item.enWeight); }
}),{rootMargin:'100px'});
function fields(rows) {
  const dl = node('dl');
  for (const [k,v] of rows) {
    if (v) dl.append(node('dt',k),node('dd',String(v)));
  }
  return dl;
}
let lastFocus = null;
function openDetail(item) {
  const dialog = $('#detail');
  lastFocus = document.activeElement;
  const host = $('#detailInner');
  host.replaceChildren();
  const grid = node('div',null,'detail-grid');
  const info = node('div',null,'detail-text');
  info.append(node('p',item.category + ' / ' + item.id,'eyebrow'),node('h3',item.title),saveButton(item));
  if (item.kind === 'cases') {
    grid.append(renderSourceImage(item,true,true));
    info.append(fields([['创作者 / 年代',[item.artist,item.year].filter(Boolean).join(' · ')],['媒介',item.medium],['档案',item.source],['拆解依据',item.review],['图像授权',item.rights],['构图与色彩',item.observation],['标题与层级',item.typography],['手法转用',item.analysis]]));
    const links = node('p',null,'sources');
    for (const [label,url] of [['原作来源',item.url],['馆方记录',item.record],['权利依据',item.rightsSource]]) {
      if (safeUrl(url)) links.append(officialLink(label,url));
    }
    info.append(links);
  }
  if (item.kind === 'styles') {
    grid.append(styleSwatches(item));
    info.append(fields([['版面语法',item.method],['适用场景',item.use],['使用边界',item.avoid],['示例配色',item.colors.join(' / ')]]));
  }
  if (item.kind === 'layouts') {
    let photo = '';
    const preview = makePreview(item,item.sample);
    grid.append(preview);
    info.append(fields([['排版方法',item.method],['适用画面',item.use]]));
    const editor = node('div',null,'layout-editor'), heading = node('label','主标题（换行区分标题段）'), eyebrow = node('label','辅助文字'), imageLabel = node('label','本机照片预览');
    const textarea = node('textarea'); textarea.value=item.sample; textarea.maxLength=80; textarea.rows=3; heading.append(textarea);
    const small = node('input'); small.value='BMW X5 / DESIGN STUDY';small.maxLength=40;eyebrow.append(small);
    const file = node('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';imageLabel.append(file);
    const refresh = () => {
      const next = makePreview(item,textarea.value,small.value,photo);
      previewObserver.unobserve(grid.firstChild);
      grid.firstChild.replaceWith(next);
    };
    textarea.oninput = refresh; small.oninput = refresh;
    file.onchange = () => {
      if (photo) URL.revokeObjectURL(photo);
      photo = file.files[0] ? URL.createObjectURL(file.files[0]) : '';
      refresh();
    };
    dialog.addEventListener('close',()=>{if(photo) URL.revokeObjectURL(photo);},{once:true});
    editor.append(heading,eyebrow,imageLabel,node('p',item.id === 'T02' ? '遮挡用示意图表示。实际成片需使用车身蒙版核对文字与原图。' : '预览以等比完整显示照片。输出前请检查真实背景、保护区和缩略图。','font-note'));
    info.append(editor);
  }
  if (item.kind === 'fonts') {
    grid.append(fontSample(item));
    info.append(fields([['字重',item.cnWeight+' / '+item.enWeight],['适用方向',item.use],['搭配方法',item.method],['字体许可','SIL Open Font License 1.1']]));
    const status = node('p','加载在线字体…','font-note'); info.append(status);
    Promise.all([loadFont(item.chinese,item.cnWeight),loadFont(item.latin,item.enWeight)]).then(out => {
      status.textContent = out.every(Boolean) ? '在线字体已加载。' : '部分在线字体不可用，当前可能显示系统替代字体。';
    });
    const links = node('p',null,'sources');
    links.append(officialLink('中文许可',item.cnLicense),officialLink('英文许可',item.enLicense));info.append(links);
  }
  if (!['cases','styles','layouts','fonts'].includes(item.kind) && typeof window.atlasElementPreview==='function') {grid.append(window.atlasElementPreview(item));info.append(fields([['方法',item.method]]));if(safeUrl(item.license)){const link=node('p',null,'sources');link.append(officialLink('字体许可',item.license));info.append(link);}}
  grid.append(info);host.append(grid);dialog.showModal();
}
$('#detail').addEventListener('close',()=>{ $('#detailInner').querySelectorAll('.preview').forEach(x=>previewObserver.unobserve(x));if(lastFocus?.isConnected) lastFocus.focus(); });
function items() {
  if (state.view==='favorites') return COLLECTIONS.flatMap(key=>atlas[key]).filter(x=>state.favorite.has(x.id));
  return atlas[state.view];
}
function matches(item,query) {
  const src = [item.title,item.id,item.category,item.artist,item.year,item.source,item.method,item.use,item.analysis,item.observation,item.typography].filter(Boolean).join(' ').normalize('NFKC').toLowerCase();
  return query.normalize('NFKC').toLowerCase().split(/\s+/).every(word=>src.includes(word));
}
function renderCards() {
  const host = $('#content');
  const selected = items().filter(item=>(!state.category || item.category===state.category) && matches(item,state.query));
  const cards = node('div',null,state.view==='cases' || state.view==='favorites' ? 'masonry' : 'grid');
  fontQueue.disconnect();
  host.querySelectorAll('.preview').forEach(el=>previewObserver.unobserve(el));
  host.replaceChildren();
  if (state.view==='fonts') host.append(fontLabControl());
  $('#count').textContent = selected.length + ' 项';
  if (!selected.length) host.append(node('p',state.view==='favorites' && !state.favorite.size ? '用 ☆ 收藏案例、风格、版式或字体。' : '没有符合当前搜索和筛选的记录。','empty'));
  selected.slice(0,state.shown).forEach(item=>cards.append(renderCard(item)));
  host.append(cards);
  $('#more').hidden = selected.length <= state.shown;
}
function renderFilters() {
  const bar = $('#filters');bar.replaceChildren();
  const cats = [...new Set(items().map(x=>x.category))].filter(Boolean);
  for (const cat of ['',...cats]) {
    const b = node('button',cat || '全部');b.type='button';b.setAttribute('aria-pressed',String(state.category===cat));
    b.onclick=()=>{state.category=cat;state.shown=24;renderFilters();[...bar.children].find(x=>x.textContent===b.textContent)?.focus();renderCards();};
    bar.append(b);
  }
}
function showView() {
  const hash=location.hash.slice(1);
  const standalone=['lab','studio'].includes(hash);
  const module=standalone?hash:'library';
  state.view=standalone?hash:Object.hasOwn(views,hash)?hash:'cases';
  state.category='';state.query='';state.shown=24;$('#query').value='';
  document.querySelector('.hero').hidden=module!=='library';
  $('#subnav').hidden=module!=='library';
  $('#toolbar').hidden=standalone;
  $('#count').hidden=standalone;
  $('#more').hidden=true;
  const [title,en]=standalone?(hash==='studio'?['设计工作台','STUDIO']:['设计元素实验室','LAB']):views[state.view];
  $('#sectionTitle').textContent=title;$('#sectionEnglish').textContent=en;
  document.querySelectorAll('[data-module]').forEach(a=>a.dataset.module===module?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  document.querySelectorAll('#subnav a').forEach(a=>a.dataset.view===state.view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if (standalone && typeof window.atlasStudioRender==='function') return window.atlasStudioRender(hash);
  renderFilters();renderCards();
}
function showHero() {
  const item = atlas.cases.find(x=>x.id===atlas.hero) || atlas.cases.find(x=>x.image);
  const host = $('#heroVisual');
  host.replaceChildren();
  if (!item) return;
  const anchor = officialLink('',''+item.url);
  anchor.setAttribute('aria-label','查看首页图片来源 ' + item.title);
  anchor.append(renderSourceImage(item,false,true));host.append(anchor);
}
$('#query').oninput=event=>{state.query=event.target.value.trim();state.shown=24;renderCards();};
$('#more').onclick=()=>{state.shown+=24;renderCards();};
window.addEventListener('hashchange',showView);
$('#favCount').textContent=state.favorite.size||'';
showHero();
if (!["#studio","#lab"].includes(location.hash)) showView();
if (gas) {
  $('#dataStatus').textContent='读取 Google Drive…';
  server('getAtlasState').then(data=>{
    atlas=data.catalog;atlasMeta={...atlasMeta,...data.meta};window.atlasOnline=true;state.favorite=new Set(data.favorites);$('#favCount').textContent=state.favorite.size||'';
    $('#dataStatus').textContent='Google Drive 已连接';
    showHero();showView();
  }).catch(()=>{$('#dataStatus').textContent='Drive 不可用 · 正在显示内置资料';});
}
