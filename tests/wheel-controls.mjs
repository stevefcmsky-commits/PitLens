import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const teams=['fer','mcl','mer','rbr','amr','wil','alp','haa','vca','aud','cad']
const {p,go,done,shot}=await setup('fer/studio?test=guide&lang=en')
const reading=()=>p.locator('.wg-reading b').textContent()
try{
 let total=0
 for(const team of teams){
  await go(team+'/studio?test=guide&lang=en')
  await p.waitForSelector('.wg-control')
 await p.locator('.wg-picker').selectOption('p2')
  await p.waitForFunction(()=>[...document.querySelectorAll('.wg-control')].every(el=>el.style.transform.includes('translate(')))
  const controls=p.locator('[data-wheel-control]'),count=await controls.count()
  assert.ok(count>=20,team+' insufficient physical controls')
  for(let i=0;i<count;i++){
   const el=controls.nth(i)
   const test=await el.evaluate(e=>{const r=e.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;return {label:e.title,inside:document.elementFromPoint(x,y)===e,x,y}})
   assert.ok(test.inside,team+' control occluded '+JSON.stringify(test))
   await el.click()
   assert.equal(await p.locator('.wg-picker').inputValue(),String(i))
   assert.equal(await el.getAttribute('data-selected'),'true')
   assert.ok((await reading()).length>0)
  }
  // The selected target follows the projected wheel as it turns and returns.
  const el=controls.first()
  const center=async()=>el.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})
  const a=await center()
  await p.keyboard.down('d');await p.waitForTimeout(1000)
  const b=await center();assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>35,team+' fixed screen hit target')
  await p.keyboard.up('d');await p.waitForTimeout(750)
  const c=await center();assert.ok(Math.hypot(a[0]-c[0],a[1]-c[1])<4,team+' failed return')
  total+=count
  console.log(team,count+' direct controls; projected motion passed')
  if(team==='fer'||team==='alp'||team==='haa')await shot(team+'-physical')
 }
 await go('mer/studio?test=guide&lang=en')
 await p.waitForSelector('.wg-control')
 await p.locator('.wg-picker').selectOption('p2')
 const plus=p.locator('[data-wheel-control][title="BB+"]')
 await plus.click()
 const bias=Number(await reading());await plus.click();assert.equal(Number(await reading()),bias+.5)
 await p.locator('[data-wheel-control][title="BB-"]').click();assert.equal(Number(await reading()),bias)
 const rotary=p.locator('[data-wheel-control][title="STRAT"]')
 await rotary.click();const setting=Number(await reading());await rotary.click();assert.equal(Number(await reading()),setting+1)
 await p.locator('[data-wheel-step="-1"]').click();assert.equal(Number(await reading()),setting)
 await p.locator('[data-wheel-step="0"]').click();assert.equal(Number(await reading()),1)
 await p.locator('[data-wheel-control][title="SLM"]').click();const val=await reading();await p.locator('[data-wheel-control][title="SLM"]').click();assert.notEqual(await reading(),val)
 await p.locator('[data-wheel-control][title="Right shift paddle"]').click();assert.match(await reading(),/^[1-8]$/)
 for(const [w,h] of [[393,852],[320,568],[844,390]]){
  await p.setViewportSize({width:w,height:h});await p.waitForTimeout(300)
  await p.locator('.wg-picker').selectOption('0');assert.ok((await reading()).length)
  const picker=await p.locator('.wg-picker').boundingBox();assert.ok(picker.x>=0&&picker.x+picker.width<=w)
  await shot('physical-'+w)
 }
 await go('fer/studio?test=guide&lang=en')
 await p.waitForSelector('.wg-control')
 await p.locator('.wg-picker').selectOption('p2')
 await p.locator('[data-wheel-control][title="N"]').click()
 assert.equal(await reading(),'N')
 await p.keyboard.down('w');await p.waitForTimeout(1000);await p.keyboard.up('w')
 assert.equal(await reading(),'N')
 await p.locator('[data-wheel-control][title="N"]').click();assert.equal(await reading(),'1')
 await p.locator('[data-wheel-control][title="P"]').click();assert.equal(await reading(),'ON')
 await p.locator('[data-wheel-control][title="P"]').click();assert.equal(await reading(),'OFF')
 await go('rbr/studio?test=guide&lang=en')
 await p.waitForSelector('.wg-control')
 await p.locator('.wg-picker').selectOption('p2')
 await p.locator('[data-wheel-control][title="DISP"]').click();assert.equal(await reading(),'ERS')
 await p.locator('[data-wheel-control][title="DISP"]').click();assert.equal(await reading(),'BRK')
 await p.locator('[data-wheel-control][title="DISP"]').click();assert.equal(await reading(),'RPM')
 await go('haa/studio?test=guide&lang=en')
 await p.waitForSelector('.wg-control')
 await p.locator('.wg-picker').selectOption('p2')
 await p.locator('[data-wheel-control][title="Boost"]').click();assert.equal(await reading(),'ON')
 await p.locator('[data-wheel-control][title="Boost"]').click();assert.equal(await reading(),'OFF')
 console.log('neutral, pit limiter, LCD page and boost live interactions passed')

 console.log(total+' controls, connected brake balance, adjustable rotaries, momentary/toggle state, responsive selector passed')
}finally{await done()}
