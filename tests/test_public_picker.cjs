const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

(async () => {
  const root = path.resolve(__dirname, '..');
  const temp = mkdtempSync(path.join(tmpdir(), 'design-atlas-'));
  const html = path.join(temp, 'index.html');
  let browser;
  try {
    execFileSync('python3', [path.join(root, 'public_build.py'), html]);
    browser = await chromium.launch({headless: true});
    const context = await browser.newContext({viewport:{width:390,height:844}, permissions:['clipboard-read','clipboard-write']});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://atlas-test.example/**', route => {
      const pathname = new URL(route.request().url()).pathname;
      return route.fulfill({path:pathname === '/' ? html : path.join(root, pathname), contentType:pathname === '/' ? 'text/html; charset=utf-8' : 'image/jpeg'});
    });
    await page.goto('https://atlas-test.example/#studio');
    assert.equal(await page.locator('.card').count(), 30);
    assert.equal(await page.locator('input[type=file]').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    const firstImg = page.locator('.card img').first();
    await firstImg.evaluate(img => img.decode());
    assert(await firstImg.evaluate(img => img.naturalWidth > 0));
    await page.locator('#search').fill('S08');
    assert.equal(await page.locator('.card').count(), 1);
    assert.equal(await page.locator('h2').textContent(), '极简技术手稿');
    const button = page.getByRole('button', {name:'复制风格参考：极简技术手稿'});
    await button.click();
    await page.getByText('已复制，回到 ChatGPT 粘贴即可').waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /DESIGN ATLAS S08｜极简技术手稿/);
    assert.match(copied, /做法：细线引出两个真实结构点/);
    assert.match(copied, /https:\/\/www.artic.edu\/artworks\/104408/);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value:{writeText:() => Promise.reject(new Error('blocked'))}}));
    await button.click();
    assert(await page.locator('#ref-S08').isVisible());
    assert.equal(await page.locator('#ref-S08').inputValue(), copied);
    assert(await page.locator('#ref-S08').evaluate(el => el.selectionEnd === el.value.length));
    await page.locator('#search').fill('no-results-here');
    assert.match(await page.locator('#count').textContent(), /^没有匹配/);
    await page.locator('#search').fill('');
    await page.locator('#category').selectOption('汽车');
    assert(await page.locator('.card').count() >= 2);
    assert((await page.locator('.meta').allTextContents()).every(s=>s.includes('汽车')));
    assert.deepEqual(errors, []);
    console.log('30 styles, mobile layout, images, filtering, clipboard, and fallback passed.');
  } finally {
    await browser?.close();
    rmSync(temp,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exit(1);});
