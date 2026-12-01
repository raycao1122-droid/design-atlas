const FAVORITE_PROPERTY = 'design-atlas.favorites.v2';
const ELEMENT_COLLECTIONS = ['cnFonts','enFonts','compositions','palettes','spaces','textures'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('DESIGN ATLAS');
}

function configValue_(field) {
  const props = PropertiesService.getScriptProperties();
  const override = props.getProperty('ATLAS_' + field.replace(/[A-Z]/g,c=>'_'+c).toUpperCase());
  const current = override || ATLAS_CONFIG[field];
  if (!current) throw new Error('Missing configuration ' + field);
  return current;
}

function readAtlasFile_(id,name,limit) {
  const file = DriveApp.getFileById(id);
  if (file.isTrashed() || file.getName() !== name || file.getSize() > limit) {
    throw new Error('Invalid, oversized or trashed source file.');
  }
  return JSON.parse(file.getBlob().getDataAsString('UTF-8'));
}

function loadCatalog_() {
  const catalog = readAtlasFile_(configValue_('catalogId'),'DESIGN-ATLAS-Catalog-v2.json',2500000);
  const extra = readAtlasFile_(configValue_('elementsId'),'DESIGN-ATLAS-Elements-v1.json',1000000);
  if (catalog.schema !== 2 || !['cases','styles','layouts','fonts'].every(key=>Array.isArray(catalog[key]))) {
    throw new Error('Unexpected core catalog format.');
  }
  if (extra.schema !== 1 || !ELEMENT_COLLECTIONS.every(key=>Array.isArray(extra[key]))) {
    throw new Error('Unexpected element registry format.');
  }
  for (const key of ELEMENT_COLLECTIONS) catalog[key]=extra[key];
  return catalog;
}

function meta_() {
  const file = id => DriveApp.getFileById(configValue_(id)).getUrl();
  return {catalogUrl:file('catalogId'),elementsUrl:file('elementsId'),taskFolderUrl:taskFolder_().getUrl()};
}

function favoritesFrom_(properties) {
  return JSON.parse(properties.getProperty(FAVORITE_PROPERTY) || '[]');
}

function getAtlasState() {
  return {
    catalog: loadCatalog_(),
    favorites: favoritesFrom_(PropertiesService.getUserProperties()),
    meta:meta_()
  };
}

function setAtlasFavorite(id, enabled) {
  if (typeof id !== 'string' || !/^[A-Z]{1,4}-?\d{1,12}$/.test(id) || typeof enabled !== 'boolean') {
    throw new Error('Invalid favorite.');
  }
  const lock = LockService.getUserLock();
  lock.waitLock(5000);
  try {
    const properties = PropertiesService.getUserProperties();
    const favorites = new Set(favoritesFrom_(properties));
    if (enabled) favorites.add(id);
    else favorites.delete(id);
    if (favorites.size > 500) throw new Error('Favorite limit reached.');
    properties.setProperty(FAVORITE_PROPERTY, JSON.stringify([...favorites]));
    return [...favorites];
  } finally {
    lock.releaseLock();
  }
}

function taskFolder_() {
  return DriveApp.getFolderById(configValue_('taskFolderId'));
}

function ensureId_(id) {
  if (typeof id !== 'string' || !AtlasRules.taskFormat.test(id)) throw new Error('Invalid task ID.');
}

function findTaskFile_(id, folder) {
  ensureId_(id);
  const files=folder.getFilesByName(id+'.json');
  return files.hasNext()?files.next():null;
}

function recordFromFile_(file) {
  const size=file.getSize();
  if (size>1500000 || size<40) throw new Error('Invalid task file size.');
  const record=JSON.parse(file.getBlob().getDataAsString('UTF-8'));
  if(record.schema!==1 || file.getName()!==record.id+'.json' || !AtlasRules.taskFormat.test(record.id)) {
    throw new Error('Task record does not match the filename.');
  }
  return record;
}

function getAtlasTask(id) {
  const file=findTaskFile_(id,taskFolder_());
  if(!file)throw new Error('找不到任务 '+id);
  return recordFromFile_(file);
}

function normalizedTask_(input,catalog) {
  if(!input || input.schema!==1)throw new Error('Invalid task schema.');
  ensureId_(input.id);
  const str=(value,max)=>typeof value==='string'&&value.length<=max;
  if(!str(input.headline,130)||!input.headline.trim()||!str(input.caption,120)||
    !['show','interior','detail','road','general'].includes(input.context)||!str(input.createdAt,30)||
    !Number.isFinite(Date.parse(input.createdAt))) throw new Error('Invalid task text or time.');
  const source=input.source;
  if(!source||!str(source.name,120)||!Number.isInteger(source.width)||!Number.isInteger(source.height)||
     source.width<1||source.height<1||source.width>50000||source.height>50000||
     !Number.isInteger(source.luma)||source.luma<0||source.luma>255||
     !['landscape','portrait','square'].includes(source.orient)||
     !['上左','上中','上右','中左','正中','中右','下左','下中','下右'].includes(source.calmZone)){
    throw new Error('Invalid photo metadata.');
  }
  if(!input.choices || !Array.isArray(input.references) || input.references.length>16 ||
    !Array.isArray(input.externalReferences)||input.externalReferences.length>4)throw new Error('Invalid task selections.');
  const choices={};
  for(const [key,collection] of AtlasRules.elements) {
    const raw=input.choices[key];
    if(!raw || typeof raw.locked!=='boolean')throw new Error('Missing slot '+key);
    if(raw.id!==null){
      if(!AtlasRules.known(catalog,raw.id,collection))throw new Error('Unknown element '+key);
      choices[key]={id:raw.id,locked:raw.locked};
    }else if(raw.locked)throw new Error('Cannot lock an unselected slot.');
  }
  const refs=input.references.map(x=>x?.id);
  if(new Set(refs).size!==refs.length||!refs.every(id=>AtlasRules.known(catalog,id,'cases')))throw new Error('Unknown or duplicate references.');
  const external=input.externalReferences.map(ref=>{
    if(!ref||!str(ref.name,120)||!ref.name.trim()||!str(ref.data,280000)||
      !/^data:image\/jpeg;base64,\/[A-Za-z0-9+/]+={0,2}$/.test(ref.data))throw new Error('Invalid reference thumbnail.');
    return {name:ref.name,data:ref.data};
  });
  const dto={headline:input.headline,caption:input.caption,context:input.context,
    photo:{name:source.name,width:source.width,height:source.height,luma:source.luma,orient:source.orient,calmZone:source.calmZone},
    choices,refIds:refs,external};
  const normalized=AtlasRules.buildTask(input.id,dto,catalog,meta_(),new Date(input.createdAt).toISOString());
  normalized.instructions=AtlasRules.prompt(normalized);
  return normalized;
}

function taskReceipt_(file,id) {
  return {id,url:file.getUrl()};
}

function saveAtlasTask(input) {
  const normalized=normalizedTask_(input,loadCatalog_());
  const folder=taskFolder_();
  const lock=LockService.getScriptLock();
  lock.waitLock(5000);
  try{
    const existing=findTaskFile_(normalized.id,folder);
    if(existing) {
      const prior=recordFromFile_(existing);
      const immutable=x=>JSON.stringify([x.createdAt,x.headline,x.caption,x.context,x.source,
        AtlasRules.elements.map(([key])=>[x.choices[key]?.id,x.choices[key]?.locked]),
        x.references.map(ref=>ref.id),x.externalReferences]);
      if(immutable(prior)!==immutable(normalized))throw new Error('Task ID is already assigned to a different record.');
      return taskReceipt_(existing,normalized.id);
    }
    const file=folder.createFile(normalized.id+'.json',JSON.stringify(normalized,null,2),'application/json');
    try{file.setDescription(JSON.stringify({createdAt:normalized.createdAt,headline:normalized.headline}));}
    catch(error){console.warn('Task saved without search metadata for '+normalized.id);}
    return taskReceipt_(file,normalized.id);
  }finally{lock.releaseLock();}
}

function searchAtlasTasks(query) {
  if(typeof query!=='string'||query.length>140)throw new Error('Invalid query.');
  const q=query.trim().toLowerCase();
  const folder=taskFolder_();
  const list=AtlasRules.taskFormat.test(q.toUpperCase())?folder.getFilesByName(q.toUpperCase()+'.json'):folder.getFiles();
  const tasks=[];
  while(list.hasNext()){
    const file=list.next();
    const id=file.getName().replace(/\.json$/,'');
    if(!AtlasRules.taskFormat.test(id))continue;
    let summary;
    try{summary=JSON.parse(file.getDescription()||'{}');}
    catch(error){summary={};}
    if(typeof summary.headline!=='string'){
      try{summary=recordFromFile_(file);}
      catch(error){continue;}
    }
    if(![id,summary.headline].join(' ').toLowerCase().includes(q))continue;
    tasks.push({id,headline:summary.headline,createdAt:summary.createdAt,url:file.getUrl()});
  }
  return tasks.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,60);
}

function archiveAtlasFeedback(id,verdict,note) {
  if(!['accepted','rejected'].includes(verdict) || typeof note!=='string' || !note.trim() || note.length>1500){
    throw new Error('Invalid verdict or feedback.');
  }
  const task=getAtlasTask(id);
  const folder=DriveApp.getFolderById(configValue_(verdict+'FolderId'));
  const timestamp=new Date().toISOString();
  const feedback={
    schema:1,taskId:id,verdict,createdAt:timestamp,headline:task.headline,note:note.trim(),
    choices:task.choices,referenceIds:task.references.map(x=>x.id)
  };
  const stem=id+'-'+verdict+'-'+Utilities.getUuid().slice(0,10);
  const file=folder.createFile(stem+'.json',JSON.stringify(feedback,null,2),'application/json');
  return {id:stem,url:file.getUrl()};
}
