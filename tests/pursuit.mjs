import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,act,shot,done}=await setup('fer/lab/chase?lead=rbr&lang=en')
const num=id=>p.locator('[data-stat='+id+']').evaluate(el=>Number(el.textContent))
const wait=fn=>p.waitForFunction(fn,undefined,{timeout:30000})
try{
  await p.waitForSelector('#chase-map i')
  await act('challenge')
  assert.equal(await p.getAttribute('#stage','data-pursuit-view'),'cockpit')
  await shot('ready')
  await p.keyboard.down('w')
  await wait(()=>+document.querySelector('[data-stat=time]').textContent>.4)
  // Real keyboard: not a binary switch. The rack has intermediate values
  // and returns progressively to centre, just as on the test stand.
  await p.keyboard.down('d')
  await wait(()=>+document.querySelector('[data-stat=steering]').textContent>2)
  const first=await num('steering')
  await p.keyboard.up('d')
  const before=await num('steering')
  await wait(()=>Math.abs(+document.querySelector('[data-stat=steering]').textContent)<.3)
  assert.ok(first>2&&first<45&&before<45)
  console.log('smoothed rack',first,before,'->',await num('steering'))
  await p.keyboard.up('w')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#chase-map i')
  // Collision: directly following and deploying into the other car must
  // still reach a real rendered contact, rather than race invulnerability.
  await act('challenge')
  await p.keyboard.press('c');await p.keyboard.press('c')
  assert.equal(await p.getAttribute('#stage','data-pursuit-view'),'follow')
  await p.keyboard.down('w')
  await wait(()=>+document.querySelector('[data-stat=time]').textContent>1)
  await p.keyboard.press('x')
  await p.waitForSelector('.trial-result',{timeout:30000})
  await p.keyboard.up('w')
  assert.equal(await p.textContent('.trial-call'),'Contact')
  await shot('physical-contact')
  await act('contact-view')
  assert.equal(await p.getAttribute('#stage','data-pursuit-view'),'review')
  await shot('contact-side')
  const stopped=await num('time');await p.waitForTimeout(500);assert.equal(await num('time'),stopped)
  // Clean pass: a feedback driver uses the real key down/up actions as a
  // pulse-width controller, with countersteer, not the old sideways teleport.
  await act('challenge')
  await p.keyboard.press('c');await p.keyboard.press('c')
  await p.keyboard.down('w')
  await wait(()=>+document.querySelector('[data-stat=time]').textContent>1)
  await p.keyboard.press('x')
  await p.evaluate(()=>{
    let held='',lane=0,lastHeading=0,last=performance.now(),duty=0
    const read=id=>Number(document.querySelector('[data-stat='+id+']')?.textContent)
    const key=(code,down)=>document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code==='KeyA'?'a':'d',bubbles:true,cancelable:true}))
    const tick=now=>{
      if(document.querySelector('.trial-result')||!document.querySelector('[data-stat=lane]')){if(held)key(held,false);return}
      const dt=Math.min(.05,Math.max(.001,(now-last)/1000));last=now
      const heading=read('heading')*Math.PI/180,yaw=(heading-lastHeading)/dt;lastHeading=heading
      if(read('gap')<4.6)lane=-3
      const target=Math.max(-.07,Math.min(.07,(lane-read('lane'))*.028))
      const cmd=Math.max(-1,Math.min(1,-((target-heading)*13-yaw*.7)))
      duty+=Math.abs(cmd)
      const next=duty>=1?(cmd>0?'KeyD':'KeyA'):''
      if(next)duty-=1
      if(next!==held){if(held)key(held,false);if(next)key(next,true);held=next}
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await p.waitForSelector('.trial-result',{timeout:30000})
  await p.keyboard.up('w')
  await shot('finish')
  console.log('challenge',await p.textContent('.trial-result'),await p.textContent('.trial-call'))
  assert.equal(await p.textContent('.trial-call'),'Clean pass')
  await act('challenge')
  assert.equal(await p.getAttribute('#stage','data-pursuit-view'),'cockpit')
  assert.equal(await p.locator('.seat-trim').count(),1)
  assert.equal(await num('time'),0)
  await act('quit')
  await p.waitForSelector('#chase-map i')
  assert.equal(await p.getAttribute('#stage','data-pursuit-view'),null)
  assert.equal(await p.locator('.seat-trim').count(),0)
  // Brake in front of an attacking rear car; it must pass/yield rather than
  // report contact while still separated.
  await act('mission','defend')
  await act('challenge')
  await p.keyboard.press('c');await p.keyboard.press('c')
  await p.keyboard.down('w')
  await wait(()=>+document.querySelector('[data-stat=time]').textContent>.4)
  await p.keyboard.up('w');await p.keyboard.down('Space')
  await p.waitForSelector('.trial-result',{timeout:30000})
  await p.keyboard.up('Space')
  await shot('rear-yield')
  assert.notEqual(await p.textContent('.trial-call'),'Contact')
  console.log('braking lead:',await p.textContent('.trial-call'))
}finally{await done()}