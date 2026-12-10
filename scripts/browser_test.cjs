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

;(async()=>{const browser=await chromium.launch();const page=await browser.newPage();const failures=[];async function check(name,fn){try{await fn();console.log('PASS NEXT',name)}catch(e){failures.push(name);console.error('FAIL NEXT',name,e.message)}}
try{await page.goto('http://127.0.0.1:8000');await page.locator('#lat').fill('25.139313');await page.locator('#lon').fill('121.420646');await page.waitForTimeout(1800);
await check('live wind grid',async()=>{let v=await page.evaluate(()=>fetchPublicWeather(25.139313,121.420646,AbortSignal.timeout(22000),true));assert.equal(v.stations.length,10);console.log('LIVE_GRID',JSON.stringify(v));});
let count=0,mode='fresh';await page.route('https://api.open-meteo.com/**',async r=>{count++;if(mode==='500')return r.fulfill({status:500});if(mode==='timeout')return;let time=new Date(Date.now()-(mode==='old'?7200000:0)).toISOString().slice(0,16);return r.fulfill({json:{current:{time,temperature_2m:20,relative_humidity_2m:80,precipitation:0,weather_code:0,wind_speed_10m:2,wind_direction_10m:90,wind_gusts_10m:3}}})});
await check('cache and concurrent requests simulated',async()=>{await page.evaluate(()=>loadWeather(true));let before=count;await page.evaluate(()=>Promise.all([loadWeather(),loadWeather()]));assert.equal(count,before);await page.evaluate(()=>Promise.all([loadWeather(true),loadWeather(true)]));assert.equal(count,before+1)});
await check('30 minute scheduler simulated clock',async()=>{let before=count;await page.evaluate(()=>{autoWeatherLast=Date.now()-1800001;refreshWeatherOnSchedule()});await page.waitForFunction(()=>weatherPending===null);assert.equal(count,before+1)});
await check('background return simulated event',async()=>{let before=count;await page.evaluate(()=>{autoWeatherLast=Date.now()-1800001;Object.defineProperty(document,'hidden',{configurable:true,value:true});refreshWeatherOnSchedule()});assert.equal(count,before);await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))});await page.waitForFunction(()=>weatherPending===null);assert.equal(count,before+1)});
await check('coordinate change',async()=>{let before=count;await page.locator('#lat').fill('25.15');await page.waitForTimeout(2500);assert.ok(count>before)});
await check('stale data rejection',async()=>{mode='old';await page.evaluate(()=>loadWeather(true));assert.equal(await page.locator('#weatherStats').locator('div').count(),0);assert.match(await page.locator('#photoWeatherAdvice').textContent(),/無新鮮/)});
await check('HTTP 500',async()=>{mode='500';await page.evaluate(()=>loadWeather(true));assert.match(await page.locator('#weatherStatus').textContent(),/500/)});
await check('22 second timeout',async()=>{mode='timeout';await page.evaluate(()=>loadWeather(true));assert.match(await page.locator('#weatherStatus').textContent(),/暫時無法取得/);assert.equal(await page.locator('#weatherStats').locator('div').count(),0)});
await check('GPS denied simulated',async()=>{await page.evaluate(()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(ok,err)=>err({code:1}),watchPosition:()=>1,clearWatch:()=>{}}})});await page.locator('#gps').click();assert.match(await page.locator('#status').textContent(),/拒絕/);assert.equal(await page.locator('#gps').isEnabled(),true)});
await check('GPS error 2 retry simulated',async()=>{await page.evaluate(()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(ok,err)=>err({code:2}),watchPosition:(ok)=>{setTimeout(()=>ok({coords:{latitude:25.14,longitude:121.42,accuracy:10,altitude:null}}),10);return 1},clearWatch:()=>{}}})});await page.locator('#gps').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('定位成功'));assert.equal(await page.locator('#gps').isEnabled(),true)});
await check('production endpoint',async()=>{const p=await browser.newPage();try{p.on('pageerror',e=>console.log('PRODUCTION_PAGE_ERROR',e.message));p.on('requestfailed',r=>console.log('PRODUCTION_REQUEST_FAILED',r.url(),r.failure()));p.on('response',r=>{if(r.url().includes('open-meteo'))console.log('PRODUCTION_API_HTTP',r.status(),r.url())});let res=await p.goto('https://tallahassee7788.github.io/Taiwan-Fireworks-AI/?acceptance='+Date.now());assert.equal(res.status(),200);await p.locator('#lat').fill('25.139313');await p.locator('#lon').fill('121.420646');await p.waitForTimeout(1800);await p.locator('#refreshWeather').click();await p.waitForFunction(()=>document.querySelector('#weatherStats').children.length===7,{},{timeout:45000});console.log('LIVE_PRODUCTION',await p.locator('#weatherStatus').textContent())}catch(e){console.log('PRODUCTION_DIAGNOSTIC',await p.locator('#weatherStatus').textContent().catch(()=>''),await p.locator('#lat').inputValue().catch(()=>''),await p.locator('#lon').inputValue().catch(()=>''));throw e}finally{await p.close()}});
}finally{await browser.close()}assert.deepEqual(failures,[]);})().catch(e=>{console.error(e);process.exit(1)});
