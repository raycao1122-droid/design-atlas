const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const repo=path.resolve(__dirname,'..');
const proofPath=process.env.ATLAS_STUDIO_PROOF_DIR || path.join(__dirname,'studio');
const mock=require('./gas_fixture.cjs')();

(async()=>{
  const browser=await chromium.launch({...(process.env.ATLAS_CHROMIUM?{executablePath:process.env.ATLAS_CHROMIUM}:{}),args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1100}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const archive = new Map(mock.env.getAtlasState().catalog.cases.filter(x=>x.image).map(x=>[x.imageSource,path.join(repo,x.image)]));
    await page.route('https://**/*',route=>{
      const asset=archive.get(route.request().url());
      return asset?route.fulfill({path:asset,contentType:'image/jpeg'}):route.continue();
    });
    const allowable=new Set(['getAtlasState','setAtlasFavorite','saveAtlasTask','searchAtlasTasks','getAtlasTask','archiveAtlasFeedback']);
    await page.exposeFunction('atlasTestBackend',(method,args)=>{
      if(!allowable.has(method))throw Error('Invalid test bridge method');
      return mock.env[method](...args);
    });
    await page.addInitScript(()=>{
      window.google={script:{run:{withSuccessHandler(ok){
        return {withFailureHandler(fail){
          return new Proxy({}, {get:(_o, method)=>(...args)=>window.atlasTestBackend(method,args).then(ok,fail)});
        }};
      }}}};
    });
    await page.goto(pathToFileURL(path.join(repo,'index.html')).href);
    await page.waitForFunction(()=>document.querySelector('#dataStatus').textContent==='Google Drive 已连接');
    await page.locator('[data-module=lab]').click();
    await page.getByLabel('中文样文').fill('测试中文样文');
    assert.equal(await page.locator('.fontSample strong').first().textContent(),'测试中文样文');
    await page.getByLabel('设计元素',{exact:true}).selectOption('cnFonts');
    assert.equal(await page.locator('.tile').count(),5);
    assert.equal(await page.locator('.element-preview span').first().textContent(),'测试中文样文');
    await page.getByLabel('搜索元素',{exact:true}).fill('CN02');
    assert.equal(await page.locator('.tile').count(),1);
    await page.locator('[data-module=studio]').click();
    const original=process.env.ATLAS_ORIGINAL;
    assert(original,'ATLAS_ORIGINAL required');
    await page.getByLabel('原始照片').setInputFiles(original);
    await page.getByLabel('主标题',{exact:true}).fill('细看宝马 X5\n车机和辅助驾驶');
    await page.getByLabel('辅助文案',{exact:true}).fill('BMW X5 / AUTO SHOW');
    await page.waitForFunction(()=>document.querySelector('#studioStatus').textContent.includes('已读取照片'));
    const first=await page.locator('.rec-card h3').allTextContents();
    assert.equal(first.length,5);
    assert(await page.locator('.rec-card .cover img').count()>0);
    await page.locator('.rec-card .cover img').first().evaluate(img=>img.decode());
    await page.getByRole('button',{name:'换一批',exact:true}).click();
    const next=await page.locator('.rec-card h3').allTextContents();
    assert(next.some(x=>!first.includes(x)));
    const selected={style:'S01',zhFont:'CN02',enFont:'EN01',pairing:'F13',layout:'T01',composition:'C05',palette:'P01',space:'R01'};
    for(const [slot,id] of Object.entries(selected)){
      await page.locator('[data-slot='+slot+']').click();
      await page.locator('#picker input[type=search]').fill(id);
      const pick=page.locator('#picker .pick-card');
      assert.equal(await pick.count(),1);
      await pick.getByRole('button',{name:'选择',exact:true}).click();
      await page.locator('[data-lock='+slot+']').click();
      assert.equal(await page.locator('[data-lock='+slot+']').getAttribute('aria-pressed'),'true');
      assert(await page.locator('[data-slot='+slot+']').isDisabled());
    }
    await page.locator('[data-slot=texture]').click();
    await page.locator('#picker input[type=search]').fill('X02');
    await page.locator('#picker .pick-card').getByRole('button',{name:'选择',exact:true}).click();
    await page.locator('[data-slot=texture]').click();
    await page.locator('#picker input[type=search]').fill('X01');
    await page.locator('#picker .pick-card').getByRole('button',{name:'选择',exact:true}).click();
    await page.locator('[data-lock=texture]').click();
    for(const id of ['AIC-111986','LOC-98518952']){
      await page.getByRole('button',{name:'搜索和浏览案例'}).click();
      await page.locator('#picker input[type=search]').fill(id);
      await page.locator('#picker .pick-card').getByRole('button',{name:'选择',exact:true}).click();
    }
    assert.equal(await page.locator('#studioReferences .ref-chip').count(),2);
    await page.getByLabel('外部参考图').setInputFiles(path.join(repo,'images','LOC-98518952.jpg'));
    await page.waitForFunction(()=>document.querySelectorAll('#studioReferences .ref-chip').length===3);
    await page.locator('#studioReferences .ref-chip').last().getByRole('button',{name:'移除'}).click();
    await page.getByRole('button',{name:'生成任务编号',exact:true}).click();
    const designId=(await page.locator('#taskId').textContent()).trim();
    assert.match(designId,/^DA-\d{8}-[A-F0-9]{12}$/);
    assert.match(await page.locator('#taskResult').inputValue(),/S01.*锁定/);
    const delivery = page.waitForEvent('download');
    await page.getByRole('button',{name:'下载 JSON',exact:true}).click();
    const downloaded = await delivery;
    assert.equal(downloaded.suggestedFilename(),designId+'.json');
    await page.getByRole('button',{name:'保存到 Drive',exact:true}).click();
    await page.locator('#taskFile a').waitFor({state:'attached'});
    assert.match(await page.locator('#taskFile a').getAttribute('href'),/drive.google.com/);
    await page.waitForFunction(()=>document.querySelector('#studioStatus').textContent==='已保存到 Drive。');
    assert.equal(mock.folders[mock.data.taskFolderId].items.length,1);
    const saved=mock.env.getAtlasTask(designId);
    assert.equal(saved.choices.texture.id,'X01');
    assert.equal(Object.values(saved.choices).filter(x=>x.locked).length,9);
    assert.equal(saved.references.length,2);
    fs.mkdirSync(proofPath,{recursive:true});
    fs.writeFileSync(path.join(proofPath,designId+'.json'),JSON.stringify(saved,null,2)+'\n');
    fs.writeFileSync(path.join(proofPath,'task-id.txt'),designId+'\n');
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:path.join(proofPath,'studio-desktop.png')});
    await page.getByRole('button',{name:'Drive 历史任务',exact:true}).click();
    await page.getByLabel('搜索历史任务').fill(designId);
    await page.getByRole('button',{name:'检索',exact:true}).click();
    await page.locator('.history-card').getByRole('button',{name:'载入'}).click();
    assert.equal((await page.locator('#taskId').textContent()).trim(),designId);
    assert(await page.locator('[data-slot=layout]').isDisabled());
    await page.getByLabel('主标题',{exact:true}).fill('修改为新的工作任务');
    assert.equal(await page.locator('#taskId').textContent(),'');
    await page.getByRole('button',{name:'生成任务编号',exact:true}).click();
    assert.notEqual((await page.locator('#taskId').textContent()).trim(),designId);
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.screenshot({path:path.join(proofPath,'studio-mobile.png')});
    assert.deepEqual(errors,[]);
    console.log('PASS: Lab live fonts; source photo features; rule recommendations and rebatching; nine locked elements; independent search, preview, replacement and external reference; real case lookup; task instruction, JSON download, Apps Script save and history restore (Drive test double); mobile layout.');
    console.log('Browser test task ID:',designId);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
