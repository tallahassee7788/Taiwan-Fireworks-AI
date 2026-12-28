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
await check('22 second timeout',async()=>{mode='timeout';let before=count;await page.evaluate(()=>loadWeather(true));assert.equal(count-before,3);assert.match(await page.locator('#weatherStatus').textContent(),/暫時無法取得/);assert.equal(await page.locator('#weatherStats').locator('div').count(),0)});
await check('GPS denied simulated',async()=>{await page.evaluate(()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(ok,err)=>err({code:1}),watchPosition:()=>1,clearWatch:()=>{}}})});await page.locator('#gps').click();assert.match(await page.locator('#status').textContent(),/拒絕/);assert.equal(await page.locator('#gps').isEnabled(),true)});
await check('GPS error 2 retry simulated',async()=>{await page.evaluate(()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(ok,err)=>err({code:2}),watchPosition:(ok)=>{setTimeout(()=>ok({coords:{latitude:25.14,longitude:121.42,accuracy:10,altitude:null}}),10);return 1},clearWatch:()=>{}}})});await page.locator('#gps').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('定位成功'));assert.equal(await page.locator('#gps').isEnabled(),true)});
await check('production endpoint',async()=>{const p=await browser.newPage();try{p.on('pageerror',e=>console.log('PRODUCTION_PAGE_ERROR',e.message));p.on('requestfailed',r=>console.log('PRODUCTION_REQUEST_FAILED',r.url(),r.failure()));p.on('response',r=>{if(r.url().includes('open-meteo'))console.log('PRODUCTION_API_HTTP',r.status(),r.url())});let res=await p.goto('https://tallahassee7788.github.io/Taiwan-Fireworks-AI/?acceptance='+Date.now());assert.equal(res.status(),200);await p.locator('#lat').fill('25.139313');await p.locator('#lon').fill('121.420646');await p.waitForTimeout(1800);for(let attempt=1;attempt<=3;attempt++){await p.locator('#refreshWeather').click();try{await p.waitForFunction(()=>document.querySelector('#weatherStats').children.length===7&&/^Open-Meteo 模型：/.test(document.querySelector('#weatherStatus').textContent),{},{timeout:90000});break}catch(e){console.log('PRODUCTION_ATTEMPT_FAILED',attempt,await p.locator('#weatherStatus').textContent());if(attempt===3)throw e;await p.waitForTimeout(5000)}}const proof=await p.evaluate(()=>{const key=Number(document.getElementById('lat').value).toFixed(5)+','+Number(document.getElementById('lon').value).toFixed(5);const v=weatherCache.get(key).v.stations[0];return {v,status:document.getElementById('weatherStatus').textContent,values:[...document.querySelectorAll('#weatherStats b')].map(x=>x.textContent),expected:[v.weather,v.temp+' °C',v.humidity+' %',v.rain+' mm',v.speed+' m/s',v.gust+' m/s',windDirectionText(v.dir,v.speed)],time:new Date(v.time).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})}});assert.deepEqual(proof.values,proof.expected);assert.ok(proof.status.includes(proof.time));assert.ok(Date.now()-Date.parse(proof.v.time)<=3600000);console.log('PASS PRODUCTION VALUES',JSON.stringify(proof));console.log('LIVE_PRODUCTION',await p.locator('#weatherStatus').textContent())}catch(e){console.log('PRODUCTION_DIAGNOSTIC',await p.locator('#weatherStatus').textContent().catch(()=>''),await p.locator('#lat').inputValue().catch(()=>''),await p.locator('#lon').inputValue().catch(()=>''));throw e}finally{await p.close()}});
}finally{await browser.close()}assert.deepEqual(failures,[]);})().catch(e=>{console.error(e);process.exit(1)});

;(async()=>{const browser=await chromium.launch();try{const p=await browser.newPage();await p.goto('http://127.0.0.1:8000');await p.locator('#lat').fill('25.139313');await p.locator('#lon').fill('121.420646');await p.waitForTimeout(1800);await p.locator('#windPanel').evaluate(e=>e.open=true);await p.waitForFunction(()=>document.querySelectorAll('.windMarker').length===10,{},{timeout:100000});console.log('PASS LIVE WIND RENDER',await p.locator('#windStatus').textContent());await p.evaluate(()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(ok,err)=>err({code:3}),watchPosition:()=>1,clearWatch:()=>{}}})});await p.locator('#gps').click();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('定位失敗'),{},{timeout:50000});assert.equal(await p.locator('#gps').isEnabled(),true);await p.locator('#lat').fill('25.15');await p.locator('#lon').fill('121.43');assert.equal(await p.locator('#lat').inputValue(),'25.15');assert.equal(await p.locator('#lon').inputValue(),'121.43');console.log('PASS GPS simulated final timeout and manual coordinates');}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});

;(async()=>{const browser=await chromium.launch();try{const p=await browser.newPage();await p.goto('http://127.0.0.1:8000');const results=await p.evaluate(()=>{for(const [latId,lonId] of platformFieldPairs){document.getElementById(latId).value=25;document.getElementById(lonId).value=121;}for(const [id,v] of Object.entries({lat:25.1,lon:121}))document.getElementById(id).value=v;return [[0.5,0,'偏高'],[3,180,'高'],[3,0,'低'],[3,90,'中'],[3,999,'未知']].map(([speed,dir,expected])=>{photoWeatherAdvice({speed,dir});return {expected,actual:document.getElementById('photoWeatherAdvice').textContent}})});for(const r of results)assert.ok(r.actual.startsWith('卡煙風險：'+r.expected),JSON.stringify(r));console.log('PASS SMOKE SCENARIOS',JSON.stringify(results));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});

;(async()=>{const browser=await chromium.launch();try{
for(const mode of ['network','http500','badjson','incomplete']){
 const p=await browser.newPage();const forbidden=[];p.on('request',r=>{if(/cwa\.gov\.tw|cwb\.gov\.tw|\/wind\.json(?:\?|$)/i.test(r.url()))forbidden.push(r.url())});
 await p.route('**/main/data/scene.json*',r=>mode==='network'?r.abort():mode==='http500'?r.fulfill({status:500}):mode==='badjson'?r.fulfill({body:'invalid json'}):r.fulfill({json:{water:[],buildings:[],roads:[]}}));
 await p.goto('http://127.0.0.1:8000');
 await p.waitForFunction(()=>document.querySelector('#sceneStatus').textContent.includes('本站備援')&&sceneData?.buildings?.length>0,{},{timeout:45000});
 const proof=await p.evaluate(()=>{draw();return {water:sceneData.water.length,buildings:sceneData.buildings.length,roads:sceneData.roads.length,canvas:[...document.querySelectorAll('canvas')].map(c=>[c.width,c.height])}});
 assert.ok(proof.water>=108&&proof.buildings>=2588&&proof.roads>=1491);assert.ok(proof.canvas.some(c=>c[0]>0&&c[1]>0));assert.deepEqual(forbidden,[]);
 console.log('PASS GEOGRAPHIC BROWSER FALLBACK',mode,JSON.stringify(proof));await p.close();
}
const p=await browser.newPage();const forbidden=[];p.on('request',r=>{if(/cwa\.gov\.tw|cwb\.gov\.tw|\/wind\.json(?:\?|$)/i.test(r.url()))forbidden.push(r.url())});await p.goto('https://tallahassee7788.github.io/Taiwan-Fireworks-AI/?networkaudit='+Date.now());await p.locator('#lat').fill('25.139313');await p.locator('#lon').fill('121.420646');await p.locator('#refreshWeather').click();await p.waitForTimeout(25000);assert.deepEqual(forbidden,[]);console.log('PASS NO CWA OR WIND JSON production network audit');await p.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});

;(async()=>{const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});try{
const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8000/')?r.continue():r.abort());
await p.goto('http://127.0.0.1:8000');await p.waitForFunction(()=>document.querySelectorAll('#rows tr').length===9);
const expected=[[25.172655,121.422314],[25.171747,121.425118],[25.170349,121.427666],[25.168341,121.429663],[25.167174,121.432348],[25.165847,121.434942],[25.164412,121.437466],[25.162664,121.439739],[25.160723,121.441814]].reverse();
const get=()=>p.evaluate(()=>getPlatformPoints());
assert.deepEqual(await get(),expected);
const proof=await p.evaluate(()=>{const q=getPlatformPoints();return {distances:q.slice(1).map((x,i)=>geo(...q[i],...x)[0]),center:platformCenterPoint(),span:document.getElementById('platformSpan').textContent}});
assert.ok(proof.distances.every(d=>Math.abs(d-300)<2));assert.deepEqual(proof.center,expected[4]);assert.match(proof.span,/船列累計長度/);
await p.evaluate(()=>{document.getElementById('lat').value='25.139313';document.getElementById('lon').value='121.420646';draw()});
const rows=await p.evaluate(()=>[...document.querySelectorAll('#rows tr')].map(t=>[...t.cells].map(c=>c.textContent)));
assert.equal(rows.length,9);
const expectedRows=await p.evaluate(()=>getPlatformPoints().map((x,i)=>{let [d,b]=geo(n('lat'),n('lon'),...x);return [String(9-i),d.toFixed(0),deg(b)]}));
assert.deepEqual(rows,expectedRows);
await p.evaluate(()=>{localStorage.setItem(storageKey,JSON.stringify({la:'25.165653',lo:'121.438991',lb:'25.172250',lp:'121.423689',f:'44',panX:'12'}))});await p.reload();assert.deepEqual(await get(),expected);assert.equal(await p.locator('#f').inputValue(),'44');assert.equal(await p.locator('#panX').inputValue(),'12');
await p.evaluate(()=>{localStorage.setItem(storageKey,JSON.stringify({la:'25.16',lo:'121.44',lb:'25.17',lp:'121.42',f:'55'}))});await p.reload();
let custom=await get();assert.deepEqual(custom[0],[25.16,121.44]);assert.deepEqual(custom[8],[25.17,121.42]);assert.deepEqual(custom[4],[25.165,121.43]);
await p.locator('#resetPlatforms').evaluate(e=>e.click());assert.deepEqual(await get(),expected);assert.equal(await p.locator('#f').inputValue(),'55');
await p.evaluate(()=>{let e=document.getElementById('p5Lat');e.value='25.167';e.dispatchEvent(new Event('change'))});assert.equal((await get())[4][0],25.167);await p.reload();assert.equal((await get())[4][0],25.167);
await p.evaluate(()=>{let e=document.getElementById('p5Lat');e.value='';e.dispatchEvent(new Event('change'))});assert.equal(await get(),null);assert.match(await p.locator('#platformSpan').textContent(),/請輸入有效座標/);
await p.locator('#resetPlatforms').evaluate(e=>e.click());assert.deepEqual(await get(),expected);assert.deepEqual(errors,[]);console.log('PASS PLATFORM CURVE',JSON.stringify(proof));await p.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
