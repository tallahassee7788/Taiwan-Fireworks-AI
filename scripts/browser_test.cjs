const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch();try{for(const viewport of [{width:1280,height:900},{width:390,height:844}]){const page=await browser.newPage({viewport,acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://api.bigdatacloud.net/**',r=>r.fulfill({json:{locality:'測試'}}));await page.goto('http://127.0.0.1:8000');await page.waitForFunction(()=>document.querySelectorAll('#rows tr').length===9);await page.locator('#lat').fill('25.139313');await page.locator('#lon').fill('121.420646');await page.locator('#loadTerrain').click();await page.waitForFunction(()=>document.querySelector('#terrainStatus').textContent.includes('有效取樣'),{},{timeout:30000});await page.locator('#cancelTerrain').click();assert.match(await page.locator('#terrainStatus').textContent(),/取消/);await page.locator('#compare').click();assert.equal(await page.locator('#comparison img').count(),2);await page.locator('#f').fill('44');await page.reload();assert.equal(await page.locator('#f').inputValue(),'44');await page.locator('#exportWidth').evaluate(e=>e.value='1800');const download=page.waitForEvent('download');await page.locator('#save').click();assert.match((await download).suggestedFilename(),/1800/);assert.deepEqual(errors,[]);await page.close();console.log('PASS',viewport)}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});

;(async()=>{const browser=await chromium.launch();try{
const page=await browser.newPage();let requests=0;
page.on('request',r=>{if(r.url().includes('api.open-meteo.com'))requests++;});
await page.goto('http://127.0.0.1:8000');
await page.locator('#lat').fill('25.139313');await page.locator('#lon').fill('121.420646');
await page.waitForTimeout(1800);
const response=page.waitForResponse(r=>r.url().includes('api.open-meteo.com')&&r.ok(),{timeout:45000});
await page.locator('#refreshWeather').click();
const res=await response;const raw=await res.json();const c=raw.current;
assert.ok(c&&Number.isFinite(c.wind_speed_10m));assert.ok(Math.abs(Date.now()-Date.parse(c.time+'Z'))<=3600000);
await page.waitForFunction(()=>document.querySelector('#weatherStats').children.length===7);
assert.match(await page.locator('#photoWeatherAdvice').textContent(),/卡煙風險/);
console.log('LIVE_OPEN_METEO',JSON.stringify({http:res.status(),current:c,panel:await page.locator('#weatherStatus').textContent()}));
await page.route('https://api.open-meteo.com/**',r=>r.fulfill({status:429,body:'rate limit'}));
await page.locator('#refreshWeather').click();
await page.waitForFunction(()=>document.querySelector('#weatherStatus').textContent.includes('429'));
assert.equal(await page.locator('#weatherStats').locator('div').count(),0);
console.log('PASS simulated HTTP 429 and stale panel cleared');
await page.unroute('https://api.open-meteo.com/**');
await page.locator('#refreshWeather').click();
await page.waitForFunction(()=>document.querySelector('#weatherStats').children.length===7,{},{timeout:45000});
console.log('PASS live recovery',requests);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
