import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const teams=['alp','amr','aud','cad','fer','haa','mcl','mer','rbr','vca','wil']
const {p,shot,click,go,done}=await setup('fer/studio?test=guide')
async function ready(){
 await p.waitForSelector('.wheel-guide')
 await p.waitForFunction(()=>document.querySelectorAll('.wg-pin').length===5&&[...document.querySelectorAll('.wg-lines line')].every(l=>l.x1.baseVal.value>0&&l.y1.baseVal.value>0))
}
async function geometry(label){
 await ready()
 const output=await p.evaluate(()=>{
   const root=document.querySelector('.wheel-guide'),box=root.getBoundingClientRect()
   const pins=[...root.querySelectorAll('.wg-pin')],spots=[...root.querySelectorAll('.wg-spot')],lines=[...root.querySelectorAll('.wg-lines line')]
   const rr=el=>{let r=el.getBoundingClientRect();return {x:r.left-box.left,y:r.top-box.top,w:r.width,h:r.height}}
   const center=r=>[r.x+r.w/2,r.y+r.h/2]
   return {w:box.width,h:box.height,pins:pins.map(rr),spots:spots.map(rr),info:rr(root.querySelector('.wg-info')),links:lines.map((line,i)=>{const [a,b]=center(rr(spots[i])),[c,d]=center(rr(pins[i]));return [Math.abs(a-line.x1.baseVal.value),Math.abs(b-line.y1.baseVal.value),Math.abs(c-line.x2.baseVal.value),Math.abs(d-line.y2.baseVal.value)]}),overflow:root.querySelector('.wg-info').scrollWidth-root.querySelector('.wg-info').clientWidth}
 })
 assert.ok(output.pins.every(r=>r.x>=-1&&r.y>=-1&&r.x+r.w<=output.w+1&&r.y+r.h<=output.h+1),label+' markers clipped '+JSON.stringify(output))
 assert.ok(output.spots.every(r=>r.x>=-1&&r.y>=-1&&r.x+r.w<=output.w+1&&r.y+r.h<=output.h+1),label+' anchors clipped')
 assert.ok(output.links.flat().every(error=>error<2),label+' linked pointer drift')
 assert.ok(output.overflow<=2,label+' horizontal info overflow '+output.overflow)
 for(let i=0;i<output.pins.length;i++)for(let j=i+1;j<output.pins.length;j++){
   const a=output.pins[i],b=output.pins[j]
   assert.ok(a.x+a.w<=b.x+1||b.x+b.w<=a.x+1||a.y+a.h<=b.y+1||b.y+b.h<=a.y+1,label+' overlapping marker buttons')
 }
 return output
}
const reading=()=>p.locator('.wg-reading b').textContent()
async function lock(key){
 await p.keyboard.down(key)
 await p.waitForFunction(()=>document.querySelector('.wg-reading b')?.textContent==='180°',null,{timeout:6000})
}
async function centred(key){
 await p.keyboard.up(key)
 await p.waitForFunction(()=>document.querySelector('.wg-reading b')?.textContent==='0°',null,{timeout:6000})
}
try{
 await ready()
 await click('.wg-pin[data-page="2"]')
 const bias=Number(await reading())
 await click('[data-guide=forward]')
 assert.equal(Number(await reading()),bias+.5)
 await click('[data-guide=back]')
 assert.equal(Number(await reading()),bias)
 await click('[data-guide=reset]')
 assert.equal(Number(await reading()),60)
 const assist=await p.locator('[data-guide=assist]').getAttribute('aria-pressed')
 await click('[data-guide=assist]')
 assert.notEqual(await p.locator('[data-guide=assist]').getAttribute('aria-pressed'),assist)
 await click('.wg-pin[data-page="3"]')
 const wing=await reading()
 await click('[data-guide=wing]')
 assert.notEqual(await reading(),wing)
 await click('.wg-pin[data-page="1"]')
 const mode=await p.locator('[data-guide=auto]').textContent()
 await click('[data-guide=auto]')
 assert.notEqual(await p.locator('[data-guide=auto]').textContent(),mode)
 await click('[data-guide=up]')
 await click('.wg-pin[data-page="4"]')
 for(const team of process.env.PITLENS_GUIDE_SHORT?['fer']:teams){
   await go(team+'/studio?test=guide')
   await ready()
   await click('.wg-pin[data-page="4"]')
   await geometry(team+' center')
   await lock('d');await geometry(team+' right stop');await centred('d')
   await lock('a');await geometry(team+' left stop');await centred('a')
   await click('.wg-pin[data-page="2"]')
   await shot(team+'-guide')
   console.log(team+' centre/right/left marker geometry and 360-degree steering passed')
 }
 await go('fer/studio?test=guide&lang=en')
 await ready()
 await click('.wg-pin[data-page="4"]')
 for(const [w,h] of [[1280,720],[393,852],[320,568],[844,390]]){
   await p.setViewportSize({width:w,height:h});await p.waitForTimeout(350)
   await geometry(w+'x'+h+' centre')
   await lock('d');await geometry(w+'x'+h+' right stop');await centred('d')
   await lock('a');await geometry(w+'x'+h+' left stop');await centred('a')
   await click('.wg-pin[data-page="2"]')
   await geometry(w+'x'+h+' balance')
   if(w===320){
     const visible=await p.evaluate(()=>{
       const info=document.querySelector('.wg-info').getBoundingClientRect(),nav=document.querySelector('.wg-nav').getBoundingClientRect()
       return nav.top>=info.top&&nav.bottom<=info.bottom+1
     })
     assert.ok(visible,'compact navigation must remain visible')
   }
   await shot('guide-'+w)
   await click('.wg-pin[data-page="4"]')
 }
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('.wheel-guide').count(),0)
 await p.waitForSelector('[data-rig=guide]',{state:'visible'})
 await click('[data-rig=guide]')
 await ready()
 await click('[data-guide=exit]')
 assert.equal(await p.locator('.wheel-guide').count(),0)
 await p.setViewportSize({width:1440,height:883})
 await go('fer/parts/cockpit?solo=1&layer=wheel&only=1&lang=en')
 await p.waitForSelector('[data-do=wheel-guide]')
 await click('[data-do=wheel-guide]')
 await ready()
 assert.match(await p.locator('.wg-head strong small').textContent(),/WHEEL GUIDE/)
 const loaded=await p.evaluate(async()=>{await document.fonts.ready;return document.fonts.check('italic 700 26px Tomorrow')&&document.fonts.check('500 14px Space')&&getComputedStyle(document.body).fontFamily.includes('Space')})
 assert.ok(loaded,'approved typography must be available in the actual build')
 console.log('Wheel guide live inputs, fleet, responsive widths, exit/reentry, cockpit entry and typography passed.')
}finally{await done()}
