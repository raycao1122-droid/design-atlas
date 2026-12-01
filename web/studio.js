(() => {
  const studio = {headline:'',caption:'',context:'show',photo:null,photoUrl:'',choices:{},batch:0,refIds:[],external:[],task:null,tab:'edit',testMessage:''};
  const tool = (label,handler,cls='action') => {
    const b=node('button',label,cls);b.type='button';b.onclick=handler;return b;
  };
  const status = (msg) => {const out=$('#studioStatus');if(out)out.textContent=msg;};
  const changed = () => {
    studio.task=null;
    if($('#taskId'))$('#taskId').textContent='';
    if($('#taskResult'))$('#taskResult').value='';
    $('#taskFile')?.replaceChildren();
  };
  const getChoices = key => (atlas[key]||[]);
  const lookup=(id,key)=>AtlasRules.known(atlas,id,key);
  const selected= (slot) => {
    const config=AtlasRules.elements.find(x=>x[0]===slot);
    return lookup(studio.choices[slot]?.id,config[1]);
  };
  const uiFields=[['车展实拍','show'],['座舱体验','interior'],['细节特写','detail'],['道路 / 运动','road'],['一般视觉','general']];
  let labType='fonts', labQuery='', finder='', historyCache=[];
  const localPrefix='design-atlas-task:';
  function releasePreviews(host){
    host.querySelectorAll('.preview').forEach(el=>previewObserver.unobserve(el));
  }
  function localTasks(){
    try {return Object.keys(localStorage).filter(x=>x.startsWith(localPrefix)).map(key=>JSON.parse(localStorage.getItem(key))).filter(Boolean);}
    catch{return [];}
  }
  function id(){
    const date=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Shanghai'}).format(new Date()).replaceAll('-','');
    const suffix=[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
    return 'DA-'+date+'-'+suffix;
  }
  async function readImage(file,reference){
    if(!file || !/^image\/(png|jpeg|webp|avif)$/.test(file.type) || file.size>30_000_000)throw Error('请选择 30 MB 以内的 JPG、PNG、WEBP 或 AVIF。');
    const url=URL.createObjectURL(file);
    try{
      const im=new Image();im.src=url;await im.decode();
      if(!im.naturalWidth||!im.naturalHeight)throw Error('图片尺寸无效。');
      const width=im.naturalWidth,height=im.naturalHeight;
      const canvas=node('canvas');
      if(reference){
        const scale=Math.min(1,640/Math.max(width,height));
        canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
        const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
        let quality=.82;let data=canvas.toDataURL('image/jpeg',quality);
        while(data.length>280000&&quality>.32){quality-=.1;data=canvas.toDataURL('image/jpeg',quality);}
        if(data.length>280000)throw Error('参考图太大。');
        URL.revokeObjectURL(url);
        return {name:file.name.slice(0,120),data};
      }
      canvas.width=36;canvas.height=36;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,36,36);
      const pixels=ctx.getImageData(0,0,36,36).data;
      const count=new Array(9).fill(0),sum=new Array(9).fill(0),square=new Array(9).fill(0);
      for(let i=0;i<1296;i++){
        const x=i%36,y=Math.floor(i/36), bin=Math.floor(y/12)*3+Math.floor(x/12);
        const luma=(pixels[i*4]*.2126+pixels[i*4+1]*.7152+pixels[i*4+2]*.0722);
        sum[bin]+=luma;square[bin]+=luma*luma;count[bin]++;
      }
      const variation=sum.map((value,i)=>square[i]/count[i]-(value/count[i])**2);
      const zone=['上左','上中','上右','中左','正中','中右','下左','下中','下右'][variation.indexOf(Math.min(...variation))];
      return {url,source:{name:file.name.slice(0,120),width,height,orient:width/height>1.12?'landscape':width/height<.89?'portrait':'square',luma:Math.round(sum.reduce((a,b)=>a+b,0)/1296),calmZone:zone}};
    }catch(error){URL.revokeObjectURL(url);throw error;}
  }
  function row(label,input){
    if(!input.hasAttribute('aria-label'))input.setAttribute('aria-label',label);
    const field=node('label',label,'studio-field');field.append(input);return field;
  }
  function previewGlyph(item){
    const box=node('div',null,'element-preview');
    if(item.kind==='palettes'||item.kind==='styles')return styleSwatches(item);
    if(item.kind==='layouts')return makePreview(item,item.sample);
    if(item.kind==='fonts')return fontSample(item);
    if(item.kind==='cnFonts'||item.kind==='enFonts'){
      const chinese=item.kind==='cnFonts';
      const sample=node('span',chinese?(state.zh||'从细节读懂设计'):(state.en||'BMW X5 / DESIGN'));
      const weight=item.weights.at(-1);
      sample.style.fontFamily='"'+item.title+'", var(--'+(chinese?'sans':'serif')+')';
      sample.style.fontWeight=weight;
      box.append(sample);loadFont(item.title,weight);return box;
    }
    box.classList.add('diagram',item.previewKey);
    box.append(node('span','图','demo-visual'),node('span','标题','demo-title'));
    return box;
  }
  window.atlasElementPreview=previewGlyph;
  function filterList(list,query){
    const words=query.trim().toLowerCase().split(/\s+/);
    return list.filter(x=>words.every(w=>[x.id,x.title,x.category,x.method,x.use,x.analysis,x.artist].filter(Boolean).join(' ').toLowerCase().includes(w)));
  }
  function lab(){
    const host=$('#content');releasePreviews(host);host.replaceChildren();
    const controls=node('div',null,'lab-tools');
    const select=node('select');
    for(const [,collection,label] of AtlasRules.elements){
      const opt=node('option',label);opt.value=collection;opt.selected=collection===labType;select.append(opt);
    }
    select.onchange=()=>{labType=select.value;labQuery='';lab();};
    const search=node('input');search.type='search';search.placeholder='编码、名称或手法';search.value=labQuery;
    controls.append(row('设计元素',select),row('搜索元素',search));host.append(controls);
    if(['fonts','cnFonts','enFonts'].includes(labType)){
      const form=fontLabControl();
      form.addEventListener('input',()=>{
        if(labType==='fonts')return;
        for(const card of host.querySelectorAll('[data-font-id]')){
          const item=lookup(card.dataset.fontId,labType);
          if(item)card.replaceChildren(previewGlyph(item));
        }
      });
      host.append(form);
    }
    const result=node('div',null,'grid');host.append(result);
    function render(){
      releasePreviews(result);result.replaceChildren();
      const found=filterList(getChoices(labType),labQuery);
      if(!found.length){result.append(node('p','没有符合条件的设计元素。','empty'));return;}
      for(const item of found){
        const card=renderCard(item);
        if(['cnFonts','enFonts'].includes(item.kind))card.querySelector('.tile').dataset.fontId=item.id;
        result.append(card);
      }
    }
    search.oninput=()=>{labQuery=search.value;render();};
    render();
  }
  function mainPreview(){
    const work=$('#studioPreview');
    if(!work)return;
    releasePreviews(work);work.replaceChildren();
    const composition=selected('composition'), layout=selected('layout') || getChoices('layouts')[0], space=selected('space');
    const layoutCopy={...layout,preview:[...layout.preview]};
    if(composition){
      const offsets={right:[51,15,40],left:[9,13,44],bottom:[8,73,84],top:[8,8,84],center:[12,15,76],corner:[55,10,36],contain:[8,12,84],two:[8,10,73],diagonal:[12,15,75],frame:[10,12,80],motion:[46,16,45],sequence:[8,13,78]};
      const tuple=offsets[composition.previewKey];
      if(tuple){layoutCopy.preview[1]=tuple[0];layoutCopy.preview[2]=tuple[1];layoutCopy.preview[3]=tuple[2];}
    }
    if(space?.previewKey==='perspective')layoutCopy.preview[6]=-8;
    if(space?.previewKey==='screen')layoutCopy.preview[0]='screen';
    const photo=studio.photoUrl;
    const preview=makePreview(layoutCopy,studio.headline||layoutCopy.sample,studio.caption||'BMW X5 / 车身研究',photo);
    const title=preview.querySelector('.titlebox');
    if(composition)preview.classList.add('composition-'+composition.previewKey);
    const style=selected('style'),palette=selected('palette')||style;
    if(palette) {
      title.style.setProperty('--atlasAccent',palette.colors[2]);
      if(!photo) preview.style.backgroundColor=palette.colors[0];
    }
    if(style && /时装|编辑|衬线/.test(style.title))title.style.fontFamily='var(--serif)';
    const pairing=selected('pairing'), zh=selected('zhFont'),en=selected('enFont');
    if(zh||pairing){
      const family=zh?.title||pairing.chinese,weight=zh?.weights.at(-1)||pairing.cnWeight;
      title.style.fontFamily='"'+family+'",var(--sans)';title.style.fontWeight=weight;loadFont(family,weight);
    }
    const latin=title.querySelector('small');
    if(en||pairing){
      const family=en?.title||pairing.latin,weight=en?.weights.at(-1)||pairing.enWeight;
      const useLatin=el=>{el.style.fontFamily='"'+family+'",var(--sans)';el.style.fontWeight=weight;};
      if(latin)useLatin(latin);
      for(const line of title.querySelectorAll('strong')){
        const parts=line.textContent.split(/([A-Za-z0-9][A-Za-z0-9 ./-]*)/g);
        if(parts.length===1)continue;
        line.replaceChildren(...parts.map((part,index)=>{
          if(index%2===0)return document.createTextNode(part);
          const span=node('span',part);useLatin(span);return span;
        }));
      }
      loadFont(family,weight);
    }
    if(space?.previewKey==='front')title.classList.add('band');
    if(space?.previewKey==='leaders')title.classList.add('corner');
    const texture=selected('texture');
    if(texture)title.classList.add('texture-'+texture.previewKey);
    work.append(preview);
    const note=space?.previewKey==='behind'?'蒙版遮挡由实际设计阶段执行。':'照片按原比例显示。';
    work.append(node('p',note,'font-note'));
  }
  function showPicker(collection,slot=null){
    const current=slot?studio.choices[slot]:null;
    if(current?.locked){status('该元素已锁定，解锁后才能替换。');return;}
    const d=$('#picker'), host=$('#pickerInner');
    releasePreviews(host);host.replaceChildren();
    const field=AtlasRules.elements.find(x=>x[1]===collection);
    host.append(node('h2',field?.[2]||'参考案例'));
    const search=node('input');search.type='search';search.placeholder='搜索编号、名称或设计手法';search.setAttribute('aria-label','搜索'+(field?.[2]||'参考案例'));
    const result=node('div',null,'picker-grid');
    host.append(row('搜索',search),result);
    const categories=node('select');categories.setAttribute('aria-label','筛选案例领域');
    if(collection==='cases'){
      for(const cat of ['',...new Set(atlas.cases.map(x=>x.category))]){
        const opt=node('option',cat||'所有领域');opt.value=cat;categories.append(opt);
      }
      host.insertBefore(row('领域',categories),result);
    }else{
      host.insertBefore(tool('由 ChatGPT 设计',()=>{
        delete studio.choices[slot];changed();d.close();refreshChoices();
      }),result);
    }
    function render(){
      releasePreviews(result);result.replaceChildren();
      const items=filterList(getChoices(collection),search.value).filter(x=>!categories.value||x.category===categories.value);
      for(const item of items.slice(0,60)){
        const entry=node('article',null,'pick-card');
        if(collection==='cases')entry.append(renderSourceImage(item,true));
        else entry.append(previewGlyph(item));
        entry.append(node('strong',item.id+'  '+item.title));
        if(item.method)entry.append(node('span',item.method));
        const controls=node('div',null,'inline-actions');
        const checked=collection==='cases'?studio.refIds.includes(item.id):current?.id===item.id;
        controls.append(tool(checked?'已选':'选择',()=>{
          if(collection==='cases') {
            if(!studio.refIds.includes(item.id)){if(studio.refIds.length>=16){status('最多选择 16 个案例。');return;}studio.refIds.push(item.id);}
          }else studio.choices[slot]={id:item.id,locked:false};
          changed();d.close();refreshChoices();showReferences();
        }),saveButton(item));
        if(collection==='cases')controls.append(officialLink('原作',item.url));
        entry.append(controls);result.append(entry);
      }
      if(items.length>60)result.append(node('p','显示前 60 项。请输入关键词或用领域筛选缩小范围。','font-note'));
      if(!items.length)result.append(node('p','没有符合条件的结果。','empty'));
    }
    search.oninput=render;categories.onchange=render;
    render();d.showModal();search.focus();
  }
  $('#picker').addEventListener('close',() => releasePreviews($('#pickerInner')));
  function refreshChoices(){
    const host=$('#studioChoices');if(!host)return;
    host.replaceChildren();
    for(const [slot,collection,label] of AtlasRules.elements){
      const choice=studio.choices[slot], item=selected(slot);
      const area=node('article',null,'choice-card');
      area.append(node('h3',label),node('p',item?item.id+' · '+item.title:'由 ChatGPT 设计'));
      const buttons=node('div',null,'inline-actions');
      const change=tool(item?'替换':'选择',()=>showPicker(collection,slot));change.dataset.slot=slot;change.disabled=Boolean(choice?.locked);
      const lock=tool(choice?.locked?'解锁':'锁定',()=>{
        if(!choice?.id)return;
        choice.locked=!choice.locked;changed();refreshChoices();
      });
      lock.disabled=!item;lock.dataset.lock=slot;lock.setAttribute('aria-pressed',String(Boolean(choice?.locked)));
      buttons.append(change,lock);
      if(item)buttons.append(tool('预览',()=>openDetail(item)));
      area.append(buttons);host.append(area);
    }
    mainPreview();
  }
  function showReferences(){
    const host=$('#studioReferences');if(!host)return;
    host.replaceChildren();
    for(const id of studio.refIds){
      const item=lookup(id,'cases');
      if(!item)continue;
      const chip=node('div',null,'ref-chip');chip.append(officialLink(id+' · '+item.title,item.url),tool('移除',()=>{studio.refIds=studio.refIds.filter(x=>x!==id);changed();showReferences();}));host.append(chip);
    }
    for(const ref of studio.external){
      const chip=node('div',null,'ref-chip');
      const img=node('img');img.src=ref.data;img.alt='';
      chip.append(img,node('span',ref.name),tool('移除',()=>{studio.external=studio.external.filter(x=>x!==ref);changed();showReferences();}));host.append(chip);
    }
  }
  function showRecommendations(){
    const target=$('#studioRecommendations');if(!target)return;
    target.replaceChildren();
    if(!studio.photo&&!studio.headline.trim()){
      target.append(node('p','加入照片和标题后可查看规则匹配结果。','font-note'));return;
    }
    for(const option of AtlasRules.recommend(atlas,studio,studio.batch)){
      const el=node('article',null,'rec-card');
      el.append(previewGlyph(option.item),node('h3',option.item.id+' · '+option.item.title),
        node('p',option.reasons.join(' · '),'font-note'));
      const use=tool('选择风格',()=>{
        if(studio.choices.style?.locked){status('整体风格已锁定。');return;}
        studio.choices.style={id:option.item.id,locked:false};changed();refreshChoices();
      });
      el.append(use);
      const cases=node('div',null,'rec-cases');
      for(const item of option.references){
        const link=tool(item.id+' · '+item.title,()=>openDetail(item),'ref-title');
        link.prepend(renderSourceImage(item,true));
        const controls=node('div',null,'inline-actions');
        controls.append(tool('加入参考',()=>{
          if(studio.refIds.length>=16){status('最多选择 16 个案例。');return;}
          if(!studio.refIds.includes(item.id)){studio.refIds.push(item.id);changed();showReferences();}
        }),saveButton(item));
        const entry=node('div');entry.append(link,controls);cases.append(entry);
      }
      el.append(cases);target.append(el);
    }
  }
  function taskText(task){
    return JSON.stringify({...task,instructions:AtlasRules.prompt(task)},null,2);
  }
  function generate(){
    if(!studio.headline.trim()){status('请先填写主标题。');return null;}
    if(!studio.photo){status('请先加入原始照片。');return null;}
    if(!studio.task){
      studio.task=AtlasRules.buildTask(id(),studio,atlas,atlasMeta,new Date().toISOString());
      studio.task.instructions=AtlasRules.prompt(studio.task);
    }
    const field=$('#taskResult');const code=$('#taskId');
    if(field&&code){field.value=studio.task.instructions;code.textContent=studio.task.id;}
    return studio.task;
  }
  function download(content,name,type){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const link=node('a');link.href=url;link.download=name;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),500);
  }
  function showTaskOutput(host){
    const block=node('div',null,'studio-output');
    const title=node('h3','设计任务');
    const idLine=node('p',studio.task?.id||'','task-id');idLine.id='taskId';
    const taskResult=node('textarea');taskResult.id='taskResult';taskResult.readOnly=true;taskResult.rows=9;
    taskResult.value=studio.task?.instructions||'';
    const actions=node('div',null,'inline-actions');
    actions.append(tool('生成任务编号',()=>{if(generate())status('任务已生成，可复制、下载或保存。');}),
      tool('复制指令',async()=>{
        const task=generate();if(!task)return;
        try{await navigator.clipboard.writeText(task.instructions);status('已复制完整指令。');}
        catch{taskResult.focus();taskResult.select();status('已选中指令，可使用系统复制。');}
      }),
      tool('下载 JSON',()=>{const task=generate();if(task)download(taskText(task),task.id+'.json','application/json');}),
      tool(window.atlasOnline?'保存到 Drive':'保存到本机',async (event)=>{
        const task=generate();if(!task)return;
        const button=event.currentTarget;button.disabled=true;
        try{
          if(window.atlasOnline){
            const result=await server('saveAtlasTask',[task]);
            status('已保存到 Drive。');
            const line=$('#taskFile');
            if(line)line.replaceChildren(officialLink('打开 Drive 任务文件',result.url));
          }else{
            localStorage.setItem(localPrefix+task.id,taskText(task));status('已保存到当前浏览器。下载 JSON 可带到其他设备。');
          }
        }catch(error){status('保存失败。'+(error?.message||''));}
        finally{button.disabled=false;}
      }));
    const file=node('div');file.id='taskFile';
    block.append(title,idLine,actions,row('可复制执行指令',taskResult),file);
    host.append(block);
  }
  function editor(host){
    const cols=node('div',null,'studio-cols');
    const controls=node('div',null,'studio-controls');
    const side=node('aside',null,'studio-side');
    const preview=node('div');preview.id='studioPreview';
    side.append(node('h3','9:16 组合预览'),preview);
    const source=node('input');source.type='file';source.accept='image/png,image/jpeg,image/webp,image/avif';
    const photoMeta=node('p',studio.photo?[studio.photo.name,studio.photo.width+'×'+studio.photo.height].join(' · '):'','font-note');
    source.onchange=async()=>{
      if(!source.files[0])return;
      try{
        const result=await readImage(source.files[0],false);
        if(studio.photoUrl)URL.revokeObjectURL(studio.photoUrl);
        studio.photo=result.source;studio.photoUrl=result.url;studio.batch=0;changed();
        photoMeta.textContent=studio.photo.name+' · '+studio.photo.width+'×'+studio.photo.height;
        mainPreview();showRecommendations();status('已读取照片尺寸、亮度与留白线索。');
      }catch(error){status(error.message);}
    };
    const title=node('textarea');title.value=studio.headline;title.rows=2;title.maxLength=130;
    title.oninput=()=>{studio.headline=title.value;studio.batch=0;changed();mainPreview();showRecommendations();};
    const caption=node('input');caption.value=studio.caption;caption.maxLength=120;
    caption.oninput=()=>{studio.caption=caption.value;changed();mainPreview();};
    const type=node('select');
    for(const [label,val] of uiFields){const option=node('option',label);option.value=val;option.selected=val===studio.context;type.append(option);}
    type.onchange=()=>{studio.context=type.value;studio.batch=0;changed();showRecommendations();};
    controls.append(row('原始照片',source),photoMeta,row('主标题',title),row('辅助文案',caption),row('素材场景',type));
    cols.append(controls,side);host.append(cols);
    const recHeader=node('div',null,'studio-subhead');
    recHeader.append(node('h3','风格推荐'),tool('换一批',()=>{studio.batch++;showRecommendations();}),tool('搜索或浏览风格',()=>showPicker('styles','style')));
    const rec=node('div',null,'recommendations');rec.id='studioRecommendations';
    host.append(recHeader,node('p','依据题材标签、标题词、照片比例、亮度和留白评分。','font-note'),rec);
    const refsHeader=node('div',null,'studio-subhead');
    refsHeader.append(node('h3','参考案例'),tool('搜索和浏览案例',()=>showPicker('cases')));
    const files=node('input');files.type='file';files.multiple=true;files.accept='image/png,image/jpeg,image/webp,image/avif';
    files.onchange=async()=>{
      try{
        if(studio.external.length+files.files.length>4)throw Error('一个任务最多 4 张外部参考图。');
        const additions=await Promise.all([...files.files].map(img=>readImage(img,true)));
        studio.external.push(...additions);changed();showReferences();
        status('已加入参考缩略图。保存任务时，缩略图会随任务 JSON 保存。');
      }catch(error){status(error.message);}
      files.value='';
    };
    refsHeader.append(row('外部参考图',files));
    const references=node('div',null,'ref-list');references.id='studioReferences';
    const choices=node('div',null,'choice-grid');choices.id='studioChoices';
    host.append(refsHeader,references,node('h3','设计元素'),choices);
    showTaskOutput(host);refreshChoices();showReferences();showRecommendations();
  }
  function useTask(task){
    if(studio.photoUrl)URL.revokeObjectURL(studio.photoUrl);
    studio.photoUrl='';studio.photo=task.source;
    studio.headline=task.headline;studio.caption=task.caption;studio.context=task.context;
    studio.choices=Object.fromEntries(Object.entries(task.choices).filter(([,x])=>x.id).map(([key,x])=>[key,{id:x.id,locked:x.locked}]));
    studio.refIds=task.references.map(x=>x.id);studio.external=task.externalReferences;studio.task=task;
    studio.tab='edit';renderStudio();status('已载入 '+task.id+'。可重新选取同一原图查看组合预览。');
  }
  function history(host){
    const input=node('input');input.type='search';input.value=finder;input.placeholder='任务编号或标题关键词';
    const results=node('div',null,'history-list');
    const button=tool('检索',refresh);
    input.onkeydown=e=>{if(e.key==='Enter')refresh();};
    host.append(row('搜索历史任务',input),button,results);
    refresh();
    async function refresh(){
      finder=input.value.trim();
      button.disabled=true;
      results.replaceChildren(node('p','读取中…','font-note'));
      try{
        if(window.atlasOnline)historyCache=await server('searchAtlasTasks',[finder]);
        else historyCache=localTasks().filter(t=>[t.id,t.headline].join(' ').toLowerCase().includes(finder.toLowerCase())).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
        results.replaceChildren();
        for(const item of historyCache){
          const card=node('article',null,'history-card');
          card.append(node('strong',item.id),node('p',item.headline));
          const actions=node('div',null,'inline-actions');
          actions.append(tool('载入',async()=>{
            try{useTask(window.atlasOnline?await server('getAtlasTask',[item.id]):item);}
            catch(error){status('读取失败。'+(error?.message||''));}
          }));
          if(window.atlasOnline){
            if(item.url)actions.append(officialLink('Drive 文件',item.url));
            actions.append(tool('归档反馈',()=>feedback(item,card)));
          }
          card.append(actions);results.append(card);
        }
        if(!historyCache.length)results.append(node('p','没有匹配的设计任务。','empty'));
      }catch(error){results.replaceChildren(node('p','历史读取失败。'+(error?.message||''),'empty'));}
      finally{button.disabled=false;}
    }
  }
  function feedback(item,card){
    card.querySelector('.feedback')?.remove();
    const editor=node('div',null,'feedback');
    const select=node('select');for(const [value,display] of [['accepted','认可'],['rejected','否定']]){
      const option=node('option',display);option.value=value;select.append(option);
    }
    const note=node('textarea');note.placeholder='记录有效做法或需要更改的地方';note.maxLength=1500;
    const submit=tool('写入反馈记录',async()=>{
      if(!note.value.trim()){status('请填写认可或否定的具体原因。');return;}
      submit.disabled=true;
      try{await server('archiveAtlasFeedback',[item.id,select.value,note.value.trim()]);status('反馈已写入对应 Drive 目录。');editor.remove();}
      catch(error){status('反馈保存失败。'+(error?.message||''));}
      finally{submit.disabled=false;}
    });
    editor.append(row('反馈结论',select),row('设计观察',note),submit);card.append(editor);
  }
  function renderStudio(){
    const host=$('#content');releasePreviews(host);host.replaceChildren();
    const tabs=node('div',null,'studio-tabs');
    const editorTab=tool('新任务 / 编辑',()=>{studio.tab='edit';renderStudio();});
    const historyTab=tool(window.atlasOnline?'Drive 历史任务':'本机历史任务',()=>{studio.tab='history';renderStudio();});
    editorTab.setAttribute('aria-pressed',String(studio.tab==='edit'));
    historyTab.setAttribute('aria-pressed',String(studio.tab==='history'));
    tabs.append(editorTab,historyTab);
    const message=node('p','','studio-status');message.id='studioStatus';message.setAttribute('aria-live','polite');
    host.append(tabs,message);
    if(studio.tab==='edit')editor(host);else history(host);
  }
  window.atlasStudioRender=hash=>hash==='lab'?lab():renderStudio();
  if(['#lab','#studio'].includes(location.hash))showView();
})();
