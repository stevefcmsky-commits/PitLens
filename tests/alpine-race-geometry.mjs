import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import {mkdirSync} from 'node:fs';import assert from 'node:assert/strict';
const u=pathToFileURL(resolve('dist/index.html'));
const b=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']});const errors=[];
mkdirSync('cache/alpine-review',{recursive:true});
try{
 const p=await b.newPage({viewport:{width:1600,height:900},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())});await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'));
 for(const driver of [10,43]){
  for(const pose of driver===10?['hero','front','side','top','rear']:['hero','front','rear']){
   u.hash='alp/studio?driver='+driver+'&lang=en&view='+pose;await p.goto(u.href,{waitUntil:'domcontentloaded',timeout:60000});await p.waitForSelector('#loading',{state:'detached',timeout:45000});await p.waitForSelector('body:not(.busy)');await p.waitForTimeout(400);
   await p.waitForFunction(n=>document.querySelector('[data-car="alp"][aria-pressed=true] .identity b')?.textContent===String(n),driver);
   await p.screenshot({path:'cache/alpine-review/'+(driver===10?'after':'colapinto')+'-'+pose+'.png'});
  }
  u.hash='alp/parts/nose?solo=1&driver='+driver+'&lang=en';await p.goto(u.href,{waitUntil:'domcontentloaded'});await p.waitForSelector('#loading',{state:'detached',timeout:45000});await p.waitForSelector('body:not(.busy)'); await p.waitForTimeout(450);await p.screenshot({path:'cache/alpine-review/nose-'+driver+'.png'});
  u.hash='alp/lab/build?built=0.1&driver='+driver+'&lang=en';await p.goto(u.href,{waitUntil:'domcontentloaded'});await p.waitForSelector('#loading',{state:'detached',timeout:45000});await p.waitForSelector('body:not(.busy)');await p.waitForSelector('.build-list [data-value="2"][aria-pressed=true]');await p.click('[data-act="fit"]');await p.waitForSelector('.build-list [data-value="2"]:disabled',{timeout:30000}); console.log('assembled power unit',driver);
  await p.screenshot({path:'cache/alpine-review/build-'+driver+'.png'});
 }
 await p.close();
 for(const driver of [10,43]){
  const page=await b.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(n=>{localStorage.setItem('pitlens-audio','off');localStorage.setItem('pitlens-garage-v1',JSON.stringify({team:'alp',number:n}));},driver);
  u.hash='';const req=[];page.on('request',r=>{if(r.url().includes('cars/'))req.push(r.url())});await page.goto(u.href,{waitUntil:'domcontentloaded'});await page.waitForSelector('#opening[data-state=waiting]',{timeout:60000});assert.ok(req.some(r=>r.includes('alp.js')));assert.ok(req.filter(r=>/cars\/[a-z]+\.js/.test(r)).every(r=>r.includes('alp.js')));
  const title=await page.locator('.launch-title').textContent();assert.match(title,/A526/i);assert.ok(title.includes(String(driver)));assert.match(await page.locator('.team-wall').textContent(),/ALPINE/i);await page.screenshot({path:'cache/alpine-review/intro-'+driver+'.png'}); console.log('intro',driver,title);
  await page.close();
 }
 assert.deepEqual(errors,[]);console.log('two drivers, component inspection, assembly, matching intro and no GL errors passed')
}finally{await b.close()}


