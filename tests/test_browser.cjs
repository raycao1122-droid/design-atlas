const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
(async () => {
  const browser = await chromium.launch({
    ...(process.env.ATLAS_CHROMIUM ? {executablePath:process.env.ATLAS_CHROMIUM} : {}),
    args:['--no-sandbox']
  });
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1100}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const url = pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const count = async value => page.waitForFunction(v=>document.querySelector('#count').textContent===v+' 项',value);
    await page.goto(url);
    await count(200);
    assert.equal(await page.locator('.card').count(),24);
    await page.locator('#heroVisual img').evaluate(img=>img.decode());
    await page.locator('#more').click();
    assert.equal(await page.locator('.card').count(),48);
    await page.getByRole('button',{name:'汽车',exact:true}).click();
    const n = parseInt(await page.locator('#count').textContent(),10);
    assert(n>2 && n<30);
    await page.getByRole('button',{name:'全部',exact:true}).click();
    const query = page.getByRole('searchbox');
    await query.fill('Zodiaque');
    await count(1);
    await page.locator('.card .tile').click();
    assert(await page.getByRole('dialog').isVisible());
    assert.match(await page.locator('#detailInner').innerText(),/CC0/);
    assert.match(await page.getByRole('link',{name:'原作来源'}).getAttribute('href'),/artic\.edu/);
    await page.locator('#detailInner [data-save]').click();
    await page.keyboard.press('Escape');
    await page.locator('[data-view=favorites]').click();
    await count(1);
    await page.reload();
    await count(1);
    await page.locator('[data-view=styles]').click();await count(30);
    assert.equal(await page.locator('.swatches').first().locator('span').count(),3);
    await page.locator('[data-view=layouts]').click();await count(50);
    await page.locator('[data-id=T01] .tile').click();
    await page.getByLabel('主标题（换行区分标题段）').fill('试验用标题');
    assert.match(await page.locator('#detailInner .titlebox').innerText(),/试验用标题/);
    await page.locator('#detailInner input[type=file]').setInputFiles({
      name:'tiny.png',mimeType:'image/png',
      buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZXQAAAAASUVORK5CYII=','base64')});
    assert.match(await page.locator('#detailInner .preview img').getAttribute('src'),/^blob:/);
    await page.keyboard.press('Escape');
    await page.locator('[data-view=fonts]').click();await count(30);
    await page.getByLabel('中文样文').fill('对照车牌');
    assert.equal(await page.locator('.fontSample strong').first().textContent(),'对照车牌');
    await page.locator('[data-id=F01] .tile').click();
    assert.match(await page.getByRole('dialog').innerText(),/SIL/);
    await page.keyboard.press('Escape');
    await page.locator('[data-view=cases]').click();await count(200);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:path.join(__dirname,'desktop.png')});
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({path:path.join(__dirname,'mobile.png')});
    assert.deepEqual(errors,[]);
    console.log('PASS: desktop/mobile layout, all four catalogs, category filters, search, case detail and source, pagination, persisted favorites, font experiment, text controls, private local image import, no JavaScript errors.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
