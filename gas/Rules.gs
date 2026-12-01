var AtlasRules = (() => {
  const elements = [
    ['style','styles','整体视觉风格'],['zhFont','cnFonts','中文字体'],['enFont','enFonts','英文字体'],
    ['pairing','fonts','中英文字体搭配'],['layout','layouts','标题排版'],['composition','compositions','画面构图'],
    ['palette','palettes','色彩搭配'],['space','spaces','图文空间关系'],['texture','textures','材质与视觉质感']
  ];
  const taskFormat = /^DA-\d{8}-[A-F0-9]{12}$/;
  const known = (catalog,id,collection) => (catalog[collection] || []).find(x=>x.id===id);
  const recommend = (catalog,input,batch) => {
    const title=(input.headline || '').trim();
    const features=input.photo || {};
    const categories = {
      show:['汽车','国际平面','时尚'],interior:['建筑','汽车','时尚'],
      detail:['建筑','时尚','艺术'],road:['运动','电影舞台','艺术'],
      general:['国际平面','艺术','时尚']
    };
    const primary=categories[input.context] || categories.general;
    const wordRules = [
      [/加速|赛道|驾驶|运动|刹车|转向|操控|速度/,'运动',3],
      [/车机|空间|结构|辅助|尺寸|技术|交互|设计/,'建筑',3],
      [/豪华|质感|材质|优雅|皮革|高级|线条/,'时尚',3],
      [/夜|光影|电影|纪实|街景/,'电影舞台',3],
      [/现场|展车|车展|宝马|车型|BMW/i,'汽车',2]
    ];
    const styles = catalog.styles.map(item=>{
      let score=0;
      const reasons=[];
      if (primary.includes(item.category)){
        score+=4-primary.indexOf(item.category);
        reasons.push('符合「'+item.category+'」的题材标签');
      }
      for(const [pattern,tag,weight] of wordRules) {
        if(item.category===tag && pattern.test(title)) {
          score+=weight;
          reasons.push('匹配标题关键词');
        }
      }
      if(features.orient==='landscape' && /画册|手稿|杂志|拼接|建筑/.test(item.title)){
        score+=2;reasons.push('横图可在竖幅内完整放置');
      }
      if(features.luma<105 && /纪实电影|电影负空间|歌剧|单色/.test(item.title)){
        score+=3;reasons.push('照片整体偏暗');
      }
      if(features.calmZone?.startsWith('上') && /杂志|留白|招贴/.test(item.title)){
        score+=2;reasons.push('图像上方亮度较平稳，可试标题');
      }
      if(title.length>15 && /网格|杂志|目录|画册/.test(item.title)){
        score+=2;reasons.push('长标题适合分栏或双行');
      }
      return {item,score,reasons};
    }).sort((a,b)=>b.score-a.score || a.item.id.localeCompare(b.item.id));
    const size=5;
    const start=(batch*size)%styles.length;
    const selected = styles.slice(start,start+size);
    const casePool=(input.refIds || []).map(id=>known(catalog,id,'cases')).filter(Boolean);
    for(const option of selected){
      if(!option.reasons.length) option.reasons.push('用于拓宽本批候选');
      const same=catalog.cases.filter(x=>x.category===option.item.category);
      const ranked=same.filter(x=>Boolean(x.image)).concat(same.filter(x=>!x.image));
      const index=Number(option.item.id.slice(1));
      option.references=[...new Map([...casePool.slice(0,1),ranked[index%Math.max(1,ranked.length)],ranked[(index+1)%Math.max(1,ranked.length)]].filter(Boolean).map(x=>[x.id,x])).values()].slice(0,2);
    }
    return selected;
  };
  function buildTask(id,draft,catalog,meta,date) {
    const choices={};
    for(const [key,collection,label] of elements){
      const current=draft.choices[key] || {};
      const item=known(catalog,current.id,collection);
      choices[key]=item?{id:item.id,label,title:item.title,locked:Boolean(current.locked)}:
        {id:null,label,title:null,locked:false,delegate:true};
    }
    return {
      schema:1,id,createdAt:date,headline:draft.headline.trim(),caption:draft.caption.trim(),
      context:draft.context,source:draft.photo,
      choices,references:draft.refIds.map(id=>known(catalog,id,'cases')).filter(Boolean).map(item=>({id:item.id,title:item.title,url:item.url,record:item.record,rights:item.rights})),
      externalReferences:draft.external.map(({name,data})=>({name,data})),
      resources:{catalog:meta.catalogUrl||'',elements:meta.elementsUrl||'',taskFolder:meta.taskFolderUrl||''},
      instructionVersion:'studio-v1'
    };
  }
  function prompt(task){
    const lines=[
      'DESIGN ATLAS 设计任务 '+task.id,
      '主标题：'+task.headline,
      '辅助文案：'+(task.caption || '留空'),
      '原图：'+(task.source?.name || '在当前对话上传')+'。请使用我在 ChatGPT 上传的原图。默认 9:16，保留照片与真实车辆细节。',
      '请先实际读取 Google Drive 的任务 JSON、选中元素的设计档案和下面的参考案例。来源打不开时先尝试馆方记录。若关键参考仍无法读取，说明缺项并补足经核验的参考之后再设计。',
      '锁定项按所选编号执行，未锁定的选项可因画面需要调整且须说明。未选项由 ChatGPT 在研究后决定。',
      '独立中英文字体优先于搭配预设中的相应字体。在导出前检查标题、车型、车牌和 180×320 缩略图。'
    ];
    for(const [key,,label] of elements){
      const x=task.choices[key];
      lines.push('- '+label+'：'+(x.id ? x.id+' '+x.title+(x.locked?'（锁定）':'（可调整）'):'由 ChatGPT 设计'));
    }
    const references=task.references.map(x=>'- '+x.id+' '+x.title+' '+x.url);
    if(references.length) lines.push('选定参考案例',...references);
    else lines.push('参考案例：从相关风格、版式和主体的官方来源选取并实际核验。');
    if(task.externalReferences.length)lines.push('外部参考：'+task.externalReferences.map(x=>x.name).join('、')+'，图像载于任务 JSON。');
    if(task.resources.catalog)lines.push('核心档案 '+task.resources.catalog);
    if(task.resources.elements)lines.push('元素档案 '+task.resources.elements);
    if(task.resources.taskFolder)lines.push('任务目录 '+task.resources.taskFolder);
    return lines.join('\n');
  }
  return {elements,taskFormat,known,recommend,buildTask,prompt};
})();
