import assert from 'node:assert/strict';
import { build } from 'vite';
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
// Build only the tiny fixture in memory: no app dev server, dependency scan,
// global Vite plugins, dependency install or additional dist directory.
const root=process.cwd();
const fixture='tests/fixtures/dvi-cinematic/index.html';
const built=await build({configFile:false,root,publicDir:false,base:'/',
  css:{postcss:{plugins:[]}},esbuild:{jsx:'automatic'},resolve:{alias:{'@':path.join(root,'src')},dedupe:['react','react-dom']},
  build:{write:false,minify:false,sourcemap:false,reportCompressedSize:false,
    rollupOptions:{input:path.join(root,fixture)}}});
const outputs=new Map();
for(const result of Array.isArray(built)?built:[built])for(const entry of result.output){
  outputs.set('/'+entry.fileName,entry.type==='chunk'?entry.code:entry.source);
}
assert.ok(outputs.has('/'+fixture),'Fixture HTML missing from Vite build');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://127.0.0.1').pathname;
    let data=outputs.get(pathname);
    if(data===undefined && /^\/assets\/dvi-(cinematic|journey)\/[a-zA-Z0-9_.-]+$/.test(pathname)){
      data=await readFile(path.join(root,'public',pathname.slice(1)));
    }
    if(data===undefined){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(pathname)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch(err){res.writeHead(err.code==='ENOENT'?404:500);res.end();}
});
let browser;
let url;
async function openFixture(page){
  page.on('pageerror',e=>console.error('Fixture page error:',e.message));
  page.on('requestfailed',r=>console.error('Fixture request:',r.url(),r.failure()?.errorText));
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  assert.ok(response?.ok(),'Fixture HTTP load failed');
  await page.locator('#start').waitFor({state:'visible',timeout:60000});
}
try {
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  url='http://127.0.0.1:'+server.address().port+'/'+fixture;
  console.log('PASS: Isolated browser fixture bundled in memory');
  browser = await chromium.launch(process.env.DVI_BROWSER_CHANNEL ? {channel:process.env.DVI_BROWSER_CHANNEL} : {});
  for(const [width,height] of [[1366,768],[390,844]]){
    const page=await browser.newPage({viewport:{width,height}});
    await openFixture(page);
    await page.locator('#start').click();
    const arrival=page.locator('[data-airport-popup=arrival]');
    await arrival.waitFor({state:'visible',timeout:5000});
    assert.match(await arrival.innerText(),/Terminal 2/);
    const card=await arrival.boundingBox();
    assert.ok(card&&card.x>=0&&card.y>=0&&card.x+card.width<=width+1&&card.y+card.height<=height+1,'arrival popup clipped');
    const car=page.locator('.dvi-cinema-rolling-car');
    await car.waitFor({state:'visible',timeout:5000});
    await car.evaluate(async el=>{await el.decode();});
    const bounds=await car.boundingBox();
    const strip=await page.locator('.dvi-cinema-scene').boundingBox();
    assert.ok(bounds&&strip&&Math.abs(bounds.x+bounds.width/2-width/2)<2&&Math.abs(strip.width-width)<2,'car not centered/full width');
    const info=await car.evaluate(el=>({naturalWidth:el.naturalWidth,naturalHeight:el.naturalHeight,ratio:el.clientWidth/el.clientHeight}));
    assert.ok(Math.abs(info.naturalWidth/info.naturalHeight/8-533/198)<.04,'wrong sprite atlas');
    assert.ok(Math.abs(info.ratio-533/198)<.08,'wheel frames stretched');
    await page.evaluate(()=>document.getAnimations().forEach(a=>a.pause()));
    async function frame(ms){return await car.evaluate((el,ms)=>{const a=el.getAnimations().find(a=>a.animationName==='dvi-v7-rolling-car');if(!a)throw Error('Missing wheel animation');a.currentTime=ms;return getComputedStyle(el).objectPosition;},ms);}
    const wheelClip={x:Math.floor(bounds.x+bounds.width*.12),y:Math.floor(bounds.y+bounds.height*.65),width:Math.max(1,Math.floor(bounds.width*.18)),height:Math.max(1,Math.floor(bounds.height*.33))};
    const positions=new Set();const samples=new Set();
    for(let i=0;i<8;i++){positions.add(await frame(i*90+5));samples.add((await page.screenshot({clip:wheelClip})).toString('base64'));}
    assert.equal(positions.size,8,'all eight wheel positions must render');assert.ok(samples.size>=2,'wheel pixels did not change');
    await page.locator('#ready').evaluate(el=>el.click());
    const departure=page.locator('[data-airport-popup=departure]');
    await departure.waitFor({state:'visible',timeout:6000});assert.match(await departure.innerText(),/Madurai Airport/);
    const dep=await departure.boundingBox();assert.ok(dep&&dep.x>=0&&dep.y>=0&&dep.x+dep.width<=width+1,'departure popup clipped');
    await page.getByRole('dialog').waitFor({state:'hidden',timeout:6000});
    await page.close();console.log(`PASS: real browser ${width}x${height}, full width, centered car, eight wheel positions and airport notices`);
  }
  const reduced=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:844}});
  await reduced.route('**/v6-plane.webp',route=>route.abort());
  await openFixture(reduced);
  await reduced.locator('#start').click();
  await reduced.locator('[data-airport-popup=arrival]').waitFor();
  await reduced.locator('#ready').evaluate(el=>el.click());
  await reduced.locator('[data-airport-popup=departure]').waitFor();
  const fallback=reduced.locator('.dvi-cinema-plane img[src*="dvi-journey/dvi-plane.png"]');
  await fallback.waitFor({state:'visible'});await fallback.evaluate(async el=>{await el.decode();if(!el.naturalWidth)throw Error('Fallback image failed');});
  await reduced.getByRole('dialog').waitFor({state:'hidden',timeout:5000});
  console.log('PASS: static reduced-motion notices and aircraft image fallback');
}finally{try{await browser?.close();}finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}}
