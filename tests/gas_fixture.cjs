const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture() {
  const atlas = path.resolve(__dirname,'..');
  const catalog = fs.readFileSync(path.join(atlas,'deliverables','DESIGN-ATLAS-Catalog-v2.json'),'utf8');
  const elements = fs.readFileSync(path.join(atlas,'deliverables','DESIGN-ATLAS-Elements-v1.json'),'utf8');
  const data = Object.fromEntries(['catalogId','elementsId','taskFolderId','acceptedFolderId','rejectedFolderId'].map(key => [key,'test-'+key]));
  const saved = new Map();
  const config = new Map(Object.entries(data).map(([key,value]) => ['ATLAS_'+key.replace(/[A-Z]/g,letter=>'_'+letter).toUpperCase(),value]));
  const folders = {};
  const store = map => ({ getProperty: key => map.get(key), setProperty: (key,value) => map.set(key,value) });
  const lockStatus = {};
  const guards = key => ({waitLock(){if(lockStatus[key])throw Error('Lock already held.');lockStatus[key]=true;},
    releaseLock(){if(!lockStatus[key])throw Error('Lock not held.');lockStatus[key]=false;}});
  function file(id,name,contents) {
    return {
      id,name,contents,description:'',
      isTrashed:()=>false,
      getName(){return this.name;},
      getUrl(){return 'https://drive.google.com/file/d/'+id+'/view';},
      getSize(){return Buffer.byteLength(this.contents);},
      getBlob(){return {getDataAsString:encoding=>{if(encoding!=='UTF-8')throw Error('Invalid charset');return this.contents;}};},
      getDescription(){return this.description;},
      setDescription(description){this.description=description;}
    };
  }
  function iterator(array){let i=0;return {next:()=>array[i++],hasNext:()=>i<array.length};}
  for(const key of ['taskFolderId','acceptedFolderId','rejectedFolderId']){
    const id=data[key], items=[];
    folders[id]={items,getUrl:()=> 'https://drive.google.com/drive/folders/'+id,
      createFile(name,json,mime){if(mime!=='application/json')throw Error('Incorrect MIME.');const x=file('simulated-'+id+'-'+items.length,name,json);items.push(x);return x;},
      getFilesByName:name=>iterator(items.filter(x=>x.name===name)),getFiles:()=>iterator(items.slice())};
  }
  const core=file(data.catalogId,'DESIGN-ATLAS-Catalog-v2.json',catalog);
  const extra=file(data.elementsId,'DESIGN-ATLAS-Elements-v1.json',elements);
  const env=vm.createContext({
    DriveApp:{getFileById(id){if(id===core.id)return core;if(id===extra.id)return extra;throw Error('Unknown Drive file.');},
      getFolderById(id){if(!folders[id])throw Error('Unknown Drive folder.');return folders[id];}},
    HtmlService:{createHtmlOutputFromFile(name){if(name!=='Index')throw Error('Wrong entry');return {setTitle:title=>title};}},
    PropertiesService:{getScriptProperties:()=>store(config),getUserProperties:()=>store(saved)},
    LockService:{getUserLock:()=>guards('user'),getScriptLock:()=>guards('script')},
    Utilities:{getUuid:()=> '22a0f1da-506c-4444-8888-f012a38d0bbb'},
    console
  });
  for(const filename of ['Config.gs','Rules.gs','Code.gs']){
    vm.runInContext(fs.readFileSync(path.join(atlas,'gas',filename),'utf8'),env,{filename});
  }
  return {env,core,extra,folders,data,lockStatus};
}
module.exports=fixture;
