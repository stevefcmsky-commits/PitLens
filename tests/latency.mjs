import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
import jsQR from 'jsqr'
import sharp from 'sharp'
const {p,browser,act,done}=await setup('fer/lab/phone')
try{
  await act('pair')
  await p.waitForSelector('#pair-code')
  const {data,info}=await sharp(await p.locator('#pair-code').screenshot()).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const invitation=jsQR(new Uint8ClampedArray(data),info.width,info.height)
  assert.equal(invitation?.data,await p.getAttribute('#pair-link','href'))
  const url=new URL(invitation.data)
  if(p.url().startsWith('file:')||p.url().startsWith('http://127.0.0.1')){
    const local=new URL('remote.html',p.url())
    local.hash=url.hash
    url.href=local.href
  }
  const q=await browser.newPage({viewport:{width:393,height:840},hasTouch:true,isMobile:true})
  await q.goto(url.href,{waitUntil:'domcontentloaded'})
  await q.tap(process.argv.includes('--relay')?'#backup':'#join')
  await q.waitForSelector('#controls',{timeout:32000})
  await q.evaluate(()=>{
    const save=()=>{window.sent=performance.timeOrigin+performance.now()}
    for(const event of ['pointerdown','pointerup'])window.addEventListener(event,save,true)
  })
  await p.evaluate(()=>{
    const meter=document.querySelector('[data-meter=gas] output')
    window.times=[]
    let prev=0
    new MutationObserver(()=>{
      const current=parseInt(meter.textContent)
      if((current>=50)!==(prev>=50))window.times.push(performance.timeOrigin+performance.now())
      prev=current
    }).observe(meter,{childList:true,subtree:true,characterData:true})
  })
  const box=await q.locator('[data-pad=gas]').boundingBox()
  await q.mouse.move(box.x+14,box.y+14)
  const intervals=[]
  for(let i=0;i<16;i++){
    if(i%2)await q.mouse.up()
    else await q.mouse.down()
    const sent=await q.evaluate(()=>window.sent)
    await p.waitForFunction(n=>window.times.length>n,i,{timeout:4000})
    const at=await p.evaluate(n=>window.times[n],i)
    intervals.push(Math.round(at-sent))
    await q.waitForTimeout(100+i*3)
  }
  console.log('Phone input to 50% of host pedal travel, including renderer + ramp, ms',await q.textContent('#remote header small'))
  const median=parity=>{
    const values=intervals.filter((_,i)=>i%2===parity).sort((a,b)=>a-b)
    return (values[3]+values[4])/2
  }
  console.log('Press / release pairs',intervals.join(' '),'medians',median(0),median(1))
  assert.ok(intervals.every(t=>t>=-3&&t<900))
  await q.close()
  await act('stop')
}finally{await done()}
