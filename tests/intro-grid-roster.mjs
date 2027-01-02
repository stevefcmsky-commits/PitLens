/** Full real-browser roster acceptance; picker -> persistent storage -> reload -> motion -> hero. */
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const roster=[['fer','FERRARI',44,16],['mcl','MCLAREN',1,81],['mer','MERCEDES',63,12],['rbr','RED BULL',3,6],['amr','ASTON MARTIN',14,18],['wil','WILLIAMS',23,55],['alp','ALPINE',10,43],['haa','HAAS',87,31],['vca','RACING BULLS',41,30],['aud','AUDI',27,5],['cad','CADILLAC',11,77]]
const out=resolve('cache/intro-grid/roster');mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
p.setDefaultTimeout(90000)
const errors=[],results=[],requests=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
p.on('request',r=>{if(/\/cars\/[a-z]+\.js/.test(r.url()))requests.push(r.url())})
await p.addInitScript(()=>{
 localStorage.setItem('pitlens-audio','off')
 localStorage.setItem('pitlens-language','en')
 window.introTrace=[]
 function tick(){
  const o=document.querySelector('#opening'),l=document.querySelector('#loading'),w=document.querySelector('.team-wall')
  if(o&&l)window.introTrace.push({p:+(o.dataset.assembly||0),state:o.dataset.state,reveal:l.classList.contains('assembling'),title:w?.textContent||'',opacity:w?.style.opacity||'',number:o.querySelector('.launch-title b')?.textContent,driver:o.querySelector('.launch-title strong')?.textContent,time:performance.now()})
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
})
const url=pathToFileURL(resolve('dist/index.html')).href
async function hero(number,name){
 await p.waitForSelector('#opening[data-state=waiting]')
 await p.waitForSelector('#loading',{state:'detached'})
 assert.equal(await p.locator('.launch-title b').textContent(),String(number))
 assert.equal(await p.locator('.team-wall').textContent(),name)
 return await p.locator('.launch-title strong').textContent()
}
try{
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:150000})
 await p.waitForSelector('#loading[data-resources-ready="1"]',{state:'attached'})
 await p.keyboard.press('Escape');await hero(44,'FERRARI')
 for(const [team,name,...nums] of roster)for(const number of nums){
  await p.locator('.launch-title').click()
  const buttons=p.locator('#starting-grid button[data-entry]')
  assert.equal(await buttons.count(),22)
  const pick=p.locator(`#starting-grid button[data-entry="${team}"][data-no="${number}"]`)
  const label=await pick.getAttribute('aria-label')
  await pick.click()
  await p.waitForSelector('#starting-grid',{state:'detached'})
  const driver=await hero(number,name)
  assert.ok(label.endsWith(driver),JSON.stringify({label,driver}))
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('pitlens-garage-v1')))
  assert.deepEqual(saved,{team,number})
  requests.length=0
  await p.reload({waitUntil:'domcontentloaded',timeout:150000})
  await p.waitForSelector('#loading.assembling',{state:'attached'})
  await p.waitForFunction(()=>+document.querySelector('#opening')?.dataset.assembly>.43)
  await p.screenshot({path:resolve(out,`${team}${number}-assembly.jpg`),type:'jpeg',quality:90})
  await p.waitForFunction(()=>+document.querySelector('#opening')?.dataset.assembly>.82)
  await p.screenshot({path:resolve(out,`${team}${number}-finish.jpg`),type:'jpeg',quality:90})
  assert.equal(await hero(number,name),driver)
  await p.screenshot({path:resolve(out,`${team}${number}-hero.jpg`),type:'jpeg',quality:93})
  const trace=await p.evaluate(()=>window.introTrace)
  const active=trace.filter(x=>x.reveal&&x.state==='assembling')
  assert.ok(active.length>10)
  assert.ok(active.every(f=>f.number===String(number)&&f.title===name&&f.driver===driver))
  assert.ok(active.every((f,i)=>!i||f.p>=active[i-1].p-.001))
  const rises=active.filter(f=>f.p>.75&&f.p<.98).map(f=>+f.opacity)
  assert.ok(Math.min(...rises)<.85&&Math.max(...rises)>.3)
  assert.ok(requests.some(r=>new URL(r).pathname.endsWith('/cars/'+team+'.js')),JSON.stringify(requests))
  assert.ok(requests.every(r=>new URL(r).pathname.endsWith('/cars/'+team+'.js')),JSON.stringify(requests))
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('pitlens-garage-v1'))),{team,number})
  const data={team,number,driver,title:name,selectedAsset:requests,actualMotionSamples:active.length,risingNameSamples:rises.length,persisted:true}
  results.push(data)
  writeFileSync(resolve(out,'results.json'),JSON.stringify({results,errors},null,2))
  console.log('PASS',results.length+'/22',JSON.stringify(data))
 }
 assert.deepEqual(errors,[])
 console.log('ROSTER 22/22 PASS')
}finally{await browser.close()}
