import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const base=pathToFileURL(resolve('dist/index.html')).href
const out=resolve('cache/tour-picker');mkdirSync(out,{recursive:true})
const result=[]
async function check(viewport,mobile,lang){
 const p=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
 p.setDefaultTimeout(90000);const errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 const mode=viewport.width+'x'+viewport.height+'-'+lang, shot=async name=>{await p.waitForTimeout(350);await p.screenshot({path:resolve(out,mode+'-'+name+'.png')})}
 const chapter=async n=>{await p.waitForSelector(`#tour [data-chapter="${n}"][aria-current=step]`);await p.waitForFunction(n=>Math.abs(+document.querySelector('#tour input').value-n)<.001,n)}
 const bounds=async()=>assert.deepEqual(await p.evaluate(()=>{
  const head=document.querySelector('#tour header').getBoundingClientRect()
  const els=[...document.querySelectorAll('#tour header> *')].map(e=>({name:e.className||e.dataset.tour,rect:e.getBoundingClientRect()}))
  return els.filter((e,i)=>e.rect.right>head.right+2||e.rect.left<head.left-2||(i>0&&e.rect.left<els[i-1].rect.right-1)).map(e=>e.name)
 }),[])
 async function picker(expected){
  await p.click('[data-tour=choose]')
  await p.waitForSelector('#starting-grid[open]')
  assert.equal(await p.locator('#starting-grid button[data-entry]').count(),22)
  assert.deepEqual(await p.locator('#starting-grid button[data-entry] b').evaluateAll(nums=>nums.filter(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length!==1}).map(el=>el.textContent)),[])
  assert.equal(await p.locator('#starting-grid button[aria-pressed=true]').getAttribute('data-no'),String(expected))
  assert.equal(await p.locator('#tour [data-tour=play]').getAttribute('aria-pressed'),'false')
 }
 async function pick(team,num,model,selectedChapter,datum){
  await p.click(`#starting-grid button[data-entry="${team}"][data-no="${num}"]`)
  await p.waitForSelector('#starting-grid',{state:'detached'})
  await chapter(selectedChapter)
  assert.equal(await p.locator('#tour .tour-car-model').textContent(),model)
  assert.equal(await p.locator('#tour .tour-car-identity b').textContent(),'#'+num)
  assert.ok((await p.getAttribute('[data-tour=choose]','aria-label')).includes('#'+num))
  assert.ok((await p.getAttribute('#viewer','aria-label')).includes(model))
  if(datum)assert.ok((await p.locator('#tour dd').textContent()).includes(datum))
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('pitlens-garage-v1'))),{team,number:num})
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-tour')),'choose')
  assert.equal(await p.evaluate(()=>localStorage.getItem('pitlens-audio')),'off')
  await bounds()
 }
 try{
  await p.goto(base+'#amr/studio?tour=1&lang='+lang,{waitUntil:'domcontentloaded',timeout:150000})
  await p.waitForSelector('#loading',{state:'detached'});await chapter(0);await bounds()
  assert.equal(await p.locator('#tour h2').textContent(),'AMR26')
  await shot('before')
  await p.click('[data-chapter="3"]');await chapter(3)
  await picker(14);await shot('picker')
  // Switching manufacturers must change the physical model and chapter datum.
  await pick('fer',16,'SF-26',3,'Ferrari');await shot('engine')
  await p.click('[data-chapter="2"]');await chapter(2)
  assert.ok((await p.locator('#tour dd').textContent()).includes('#16'))
  await picker(16);await pick('fer',44,'SF-26',2,'#44');await shot('teammate')
  // Escape dismisses just the modal rather than the technical tour.
  await picker(44);await p.keyboard.press('Escape')
  await p.waitForSelector('#starting-grid',{state:'detached'});await chapter(2)
  // Choose while autoplay runs: playback pauses and held chapter is kept.
  await p.click('[data-tour=play]');await p.waitForSelector('[data-tour=play][aria-pressed=true]')
  await picker(44)
  await p.keyboard.press('Escape');await p.waitForSelector('#starting-grid',{state:'detached'})
  assert.equal(await p.locator('[data-tour=play]').getAttribute('aria-pressed'),'false')
  await p.click('[data-chapter="4"]');await chapter(4)
  await picker(44);await pick('rbr',6,'RB22',4);await shot('rear-wing')
  await p.click('[data-tour=share]')
  const url=await p.inputValue('#share-url');assert.ok(url.includes('rbr/studio?'))
  const q=new URLSearchParams(url.split('?').at(-1));assert.equal(q.get('tour'),'5');assert.equal(q.get('driver'),'6')
  await p.click('[data-do=dismiss]')
  await p.click('[data-tour=exit]');await p.waitForSelector('#tour',{state:'detached'})
  assert.ok((await p.getAttribute('#viewer','aria-label')).includes('RB22'))
  assert.equal(await p.locator('[inert]').count(),0)
  assert.deepEqual(errors,[])
  result.push({viewport,lang,mobile,roster:22,crossTeam:true,teammate:true,retainedChapter:true,share:true,modalEscape:true,persisted:true,audioUnchanged:true,headerBounds:true,errors})
  console.log('PASS',mode)
 }finally{await p.close()}
}
try{
 await check({width:1440,height:900},false,'zh-CN')
 await check({width:390,height:844},true,'en')
 await check({width:360,height:640},true,'zh-CN')
 await check({width:844,height:390},true,'en')
 writeFileSync(resolve(out,'results.json'),JSON.stringify(result,null,2))
}finally{await browser.close()}
