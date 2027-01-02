/** Verify the rebuilt Haas in the actual browser, both driver variants and
 * the selected-car live assembly, then component isolation and fitting. */
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
import sharp from 'sharp'
const out=resolve('cache/haas-preview');mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
const errors=[],requested=[]
p.setDefaultTimeout(90000)
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
p.on('request',r=>{if(/\/cars\/[a-z]+\.js/.test(r.url()))requested.push(r.url())})
await p.addInitScript(()=>{localStorage.setItem('pitlens-audio','off');localStorage.setItem('pitlens-language','en')})
const url=pathToFileURL(resolve('dist/index.html')).href
async function hero(no,name){
 await p.waitForSelector('#opening[data-state=waiting]')
 await p.waitForSelector('#loading',{state:'detached'})
 assert.equal(await p.locator('.launch-title b').textContent(),String(no))
 assert.equal(await p.locator('.team-wall').textContent(),name)
}
try{
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:150000})
 await p.waitForSelector('#loading[data-resources-ready="1"]',{state:'attached'})
 await p.keyboard.press('Escape');await hero(44,'FERRARI')
 for(const no of [87,31]){
  await p.locator('.launch-title').click()
  assert.equal(await p.locator('#starting-grid button[data-entry]').count(),22)
  await p.locator('#starting-grid button[data-entry=haa][data-no="'+no+'"]').click()
  await p.waitForSelector('#starting-grid',{state:'detached'})
  await hero(no,'HAAS')
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('pitlens-garage-v1'))),{team:'haa',number:no})
  requested.length=0
  await p.reload({waitUntil:'domcontentloaded',timeout:150000})
  await p.waitForSelector('#loading.assembling',{state:'attached'})
  await p.waitForFunction(()=>+document.querySelector('#opening')?.dataset.assembly>.43)
  await p.screenshot({path:resolve(out,no+'-during.png')})
  await p.waitForFunction(()=>+document.querySelector('#opening')?.dataset.assembly>.82)
  await p.screenshot({path:resolve(out,no+'-assembled.png')})
  await hero(no,'HAAS')
  await p.screenshot({path:resolve(out,no+'-hero.png')})
  assert.ok(requested.some(r=>r.endsWith('/cars/haa.js')))
  assert.ok(requested.every(r=>r.endsWith('/cars/haa.js')))
  console.log('Actual picker + full live intro + matching hero:',no)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
const {p:q,go,act,done}=await setup('haa/parts/chassis?solo=1&split=90&layer=locators&only=1&driver=87&lang=en',[resolve('dist/index.html'),'msedge',out])
try{
 for(const no of [87,31]){
  await go('haa/parts/chassis?solo=1&split=90&layer=locators&only=1&driver='+no+'&lang=en')
  await q.waitForSelector('[data-layer=locators][aria-pressed=true]')
  await q.waitForFunction(no=>document.querySelector('[data-car=haa][aria-pressed=true] .identity b')?.textContent===String(no),no)
  const png=await q.screenshot({path:resolve(out,no+'-internal.png')})
  assert.ok((await sharp(png).stats()).channels[0].stdev>8)
 }
 await go('haa/lab/build?built=0.1&driver=31&lang=en')
 await q.waitForSelector('.build-list [data-value="2"][aria-pressed=true]')
 await act('fit')
 await q.waitForFunction(()=>document.querySelector('.assembly-status small')?.textContent.includes('Subassembly'))
 await q.waitForSelector('.build-list [data-value="2"]:disabled',{timeout:30000})
 await q.waitForSelector('.build-list [data-value="3"][aria-pressed=true]')
 await q.screenshot({path:resolve(out,'31-fitted.png')})
 console.log('Both driver names/numbers + actual locator cutaway + power-unit fitting verified.')
}finally{await done()}
