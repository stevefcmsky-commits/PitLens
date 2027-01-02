import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const browser=await chromium.launch({channel:'msedge'})
const base=pathToFileURL(resolve('dist/index.html')).href
const out=resolve('cache/tour-navigation');mkdirSync(out,{recursive:true})
const result=[]
const cases=[
 {viewport:{width:1440,height:900},lang:'zh-CN',team:'rbr',mobile:false},
 {viewport:{width:390,height:844},lang:'en',team:'fer',mobile:true},
 {viewport:{width:360,height:640},lang:'zh-CN',team:'rbr',mobile:true},
 {viewport:{width:844,height:390},lang:'en',team:'fer',mobile:true}
]
try{
for(const c of cases){
 const {viewport,lang,team,mobile}=c
 const p=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))errors.push(m.text())})
 p.setDefaultTimeout(45000)
 const prefix=viewport.width+'x'+viewport.height+'-'+lang
 const click=async selector=>mobile?p.tap(selector):p.click(selector)
 const shot=async n=>p.screenshot({path:resolve(out,prefix+'-'+n+'.png')})
 const chapter=async n=>{
  await p.waitForSelector('#tour [data-chapter="'+n+'"][aria-current=step]')
  await p.waitForFunction(n=>Math.abs(+document.querySelector('#tour input').value-n)<.001,n)
 }
 const bounds=async()=>assert.deepEqual(await p.evaluate(()=>{
  const b=s=>document.querySelector('#tour '+s)?.getBoundingClientRect()
  const a=b('article'),h=b('header'),c=b('.tour-controls'),primary=b('.tour-primary'),secondary=b('.tour-secondary')
  const over=(x,y)=>x&&y&&x.left<y.right-1&&x.right>y.left+1&&x.top<y.bottom-1&&x.bottom>y.top+1
  return [
   a.bottom>c.top+1?'article overlaps controls':null,a.top<h.bottom?'article overlaps header':null,
   primary.right>a.right+1?'primary clipped':null,secondary&&secondary.right>a.right+1?'secondary clipped':null,
   over(primary,secondary)?'actions overlap':null
  ].filter(Boolean)
 }),[],'UI bounds '+prefix)
 try{
  await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  await p.goto(base+'#'+team+'/studio?lang='+lang,{timeout:150000,waitUntil:'domcontentloaded'})
  await p.waitForSelector('#loading',{state:'detached'})
  await click('[data-do=tour]')
  await chapter(0);await bounds()
  assert.equal(await p.locator('.tour-secondary').count(),0)
  const motions=[]
  for(let i=0;i<5;i++){
   assert.equal(await p.locator('.tour-primary').getAttribute('data-tour'),'advance')
   assert.equal(await p.locator('.tour-secondary').count(),i===0?0:1)
   await p.evaluate(()=>{const epoch=window.tourEpoch=(window.tourEpoch??0)+1;window.tourSamples=[];const read=()=>{const input=document.querySelector('#tour input');if(input&&window.tourEpoch===epoch&&window.tourSamples.length<300){window.tourSamples.push(+input.value);requestAnimationFrame(read)}};requestAnimationFrame(read)})
   await click('.tour-primary');await chapter(i+1)
   const samples=await p.evaluate(()=>window.tourSamples)
   const count=new Set(samples.filter(v=>v>i+.01&&v<i+.99)).size
   assert.ok(count>=3,'chapter transition should pass through intermediate frames, got '+count)
   motions.push(count);await bounds();await shot('chapter-'+(i+2))
  }
  assert.equal(await p.locator('.tour-primary').getAttribute('data-tour'),'open')
  assert.equal(await p.locator('.tour-secondary').count(),0)
  await click('.tour-primary');await p.waitForSelector('body[data-mode=parts] #panel')
  assert.equal(await p.locator('#tour').count(),0)
  await click('nav [data-mode=studio]');await p.waitForSelector('[data-do=tour]')
  await click('[data-do=tour]');await chapter(0)
  await click('.tour-primary');await chapter(1)
  await click('.tour-secondary');await p.waitForSelector('body[data-mode=parts] #panel')
  assert.equal(await p.locator('#tour').count(),0)
  await shot('inspect-front-wing')
  await click('nav [data-mode=studio]');await p.waitForSelector('[data-do=tour]')
  await click('[data-do=tour]');await chapter(0)
  await click('[data-tour=next]');await chapter(1)
  await click('[data-tour=prev]');await chapter(0)
  await click('[data-tour=play]');await p.waitForSelector('[data-tour=play][aria-pressed=true]')
  await click('[data-tour=play]');await p.waitForSelector('[data-tour=play][aria-pressed=false]')
  const track=p.locator('.tour-track'),thumb=p.locator('.tour-track div')
  if(!mobile){
   await p.locator('[data-tour=next]').focus();await p.keyboard.press('Tab')
   assert.equal(await p.evaluate(()=>document.activeElement.matches('.tour-track input:focus-visible')),true)
   assert.equal(await thumb.evaluate(el=>getComputedStyle(el).outlineStyle),'solid')
   assert.equal(await track.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
   await p.keyboard.press('ArrowRight');await chapter(1)
   await shot('keyboard-ring')
   const box=await track.boundingBox()
   await p.mouse.move(box.x+box.width*.2,box.y+box.height/2);await p.mouse.down()
   await p.mouse.move(box.x+box.width*.65,box.y+box.height/2,{steps:12});await p.mouse.up()
   assert.equal(await track.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
   assert.equal(await thumb.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
   await shot('pointer-drag')
   assert.ok(await p.locator('#tour input').evaluate(el=>el.valueAsNumber>2.5))
  }else{
   const box=await track.boundingBox();await p.touchscreen.tap(box.x+box.width*.63,box.y+box.height/2)
   assert.equal(await track.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
   assert.equal(await thumb.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
   await shot('touch-scrub')
  }
  await click('[data-tour=exit]');await p.waitForSelector('#tour',{state:'detached'})
  assert.equal(await p.locator('[inert]').count(),0)
  assert.deepEqual(errors,[])
  const row={...c,motions,allChapters:true,inspect:true,teardown:true,keyboardFocus:!mobile,pointerTrackClean:true,errors}
  result.push(row);console.log('PASS',prefix,JSON.stringify(row))
 }finally{await p.close()}
}
writeFileSync(resolve(out,'results.json'),JSON.stringify(result,null,2))
}finally{await browser.close()}