import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge',dir='cache/mobile-drive-verified']=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(target)
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel})
const errors=[]
const attach=p=>{
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
}
const orient=(p,r,a)=>p.evaluate(([roll,angle])=>{
  const radians=Math.PI/180,sx=-.8*Math.sin(roll*radians),sy=.8*Math.cos(roll*radians)
  const x=Math.cos(angle*radians)*sx+Math.sin(angle*radians)*sy,y=-Math.sin(angle*radians)*sx+Math.cos(angle*radians)*sy
  const beta=Math.asin(y)/radians,gamma=Math.atan2(-x,.6)/radians
  window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta,gamma,alpha:0}))
},[r,a])
const wait=(p,f,arg)=>p.waitForFunction(f,arg,{timeout:20000})
const mode=p=>p.locator('#stand').getAttribute('data-drive-input-mode')
const state=p=>p.locator('#stand .drive-input-panel').getAttribute('data-gyro-state')
async function angle(p,right,minimum=40){
  await wait(p,([want,min])=>{
    const text=document.querySelector('#stand [data-angle]')?.textContent??''
    return text.includes(want)&&Number(text.match(/\d+/)?.[0]??0)>=min
  },[right?'→':'←',minimum])
}
async function neutral(p){
  await wait(p,()=>Number(document.querySelector('#stand [data-angle]')?.textContent.match(/\d+/)?.[0]??-1)<3)
}
async function enter(p,hash='fer/studio?test=driver&course=pad&lang=en'){
  url.hash=hash;await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
  await p.waitForSelector('#loading',{state:'detached',timeout:60000})
  await p.waitForSelector('#stand .drive-input-panel',{timeout:60000})
  await p.bringToFront()
}
try{
  const pc=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  attach(pc);await pc.addInitScript(()=>{localStorage.setItem('pitlens-audio','off');Object.defineProperty(navigator,'maxTouchPoints',{value:10})});await enter(pc)
  assert.equal(await mode(pc),'desktop')
  assert.equal(await pc.locator('[data-gyro]').isVisible(),false)
  await pc.locator('[data-input-mode]').click();assert.equal(await mode(pc),'touch')
  assert.equal(await pc.locator('[data-gyro]').isVisible(),true)
  await pc.locator('[data-input-mode]').click();assert.equal(await mode(pc),'desktop')
  await pc.locator('[data-input-mode]').click();assert.equal(await mode(pc),'desktop')
  await pc.screenshot({path:dir+'/desktop.png'})
  await pc.close()

  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  attach(phone);await phone.addInitScript(()=>{
    localStorage.setItem('pitlens-audio','off')
    window.testAngle=0;window.permission='granted';window.permissionCalls=0
    // No physical sensor exists in headless Chrome. Its own one-off null
    // event can interleave the injected samples; emulate only a valid
    // sensor stream here. Invalid synthetic samples are tested below.
    window.addEventListener('deviceorientation',e=>{if(e.isTrusted&&e.beta==null&&e.gamma==null)e.stopImmediatePropagation()},true)
    Object.defineProperty(screen.orientation,'angle',{configurable:true,get:()=>window.testAngle})
    Object.defineProperty(DeviceOrientationEvent,'requestPermission',{configurable:true,value:()=>{
      window.permissionCalls++
      return Promise.resolve(window.permission)
    }})
  })
  await enter(phone)
  assert.equal(await mode(phone),'touch')
  assert.equal(await state(phone),'off')
  assert.equal(await phone.evaluate(()=>window.permissionCalls),0)
  await orient(phone,30,0);await neutral(phone)
  await phone.screenshot({path:dir+'/portrait-touch.png'})
  // Two separate fingers hold throttle and left steering together.
  const cdp=await phone.context().newCDPSession(phone)
  const center=async selector=>{const b=await phone.locator(selector).boundingBox();assert.ok(b&&b.width>=42&&b.height>=44,selector);return {x:b.x+b.width/2,y:b.y+b.height/2}}
  const left=await center('[data-hold=left]'),gas=await center('[data-hold=gas]')
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...left,id:1},{...gas,id:2}]})
  await angle(phone,false,30)
  await wait(phone,()=>+document.querySelector('#stand [data-speed]').textContent>6)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await neutral(phone)
  // Reset test stand; settings default OFF on a fresh session.
  await phone.reload({waitUntil:'domcontentloaded'});await phone.waitForSelector('#loading',{state:'detached',timeout:60000});await phone.waitForSelector('#stand .drive-input-panel');await phone.bringToFront()
  assert.equal(await state(phone),'off')
  await phone.locator('[data-gyro]').tap()
  assert.equal(await phone.evaluate(()=>window.permissionCalls),1)
  await wait(phone,()=>document.querySelector('#stand .drive-input-panel').dataset.gyroState==='waiting')
  await orient(phone,0,0);await orient(phone,28,0)
  await angle(phone,true)
  await phone.screenshot({path:dir+'/portrait-gyro.png'})
  await orient(phone,-28,0);await angle(phone,false)
  await phone.locator('[data-gyro-center]').tap()
  await orient(phone,-28,0);await neutral(phone)
  await orient(phone,0,0);await angle(phone,true)
  // A direction button owns the command while held, even if the phone
  // is tilted the other way. Release returns to the sensor command.
  const manual=await center('[data-hold=left]')
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...manual,id:3}]})
  await angle(phone,false)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await angle(phone,true)
  await phone.setViewportSize({width:844,height:390})
  await phone.evaluate(()=>{window.testAngle=90;screen.orientation.dispatchEvent(new Event('change'))})
  assert.equal(await mode(phone),'touch')
  await orient(phone,0,90);await neutral(phone)
  await orient(phone,26,90);await angle(phone,true)
  await phone.screenshot({path:dir+'/landscape-right.png'})
  const boxes=await phone.evaluate(()=>{
    const get=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}}
    return {panel:get('#stand .drive-input-panel'),left:get('#stand [data-hold=left]'),right:get('#stand [data-hold=right]'),meter:get('#stand .bench-meter'),gas:get('#stand [data-hold=gas]'),brake:get('#stand [data-hold=brake]')}
  })
  for(const k of ['left','right','gas','brake']){
    assert.ok(boxes[k].h>=44&&boxes[k].w>=42,k+' hit target')
    const a=boxes.panel,b=boxes[k];assert.ok(a.bottom<=b.y||a.y>=b.bottom||a.right<=b.x||a.x>=b.right,k+' overlaps mode strip')
  }
  await phone.evaluate(()=>{window.testAngle=270;screen.orientation.dispatchEvent(new Event('change'))})
  await orient(phone,0,270);await neutral(phone)
  await orient(phone,-26,270);await angle(phone,false)
  await phone.screenshot({path:dir+'/landscape-left.png'})
  await phone.locator('[data-gyro]').tap();assert.equal(await state(phone),'off')
  await neutral(phone);await orient(phone,30,270);await neutral(phone)
  await phone.locator('[data-gyro]').tap()
  await wait(phone,()=>document.querySelector('#stand .drive-input-panel').dataset.gyroState==='waiting')
  await orient(phone,0,270);await orient(phone,26,270);await angle(phone,true)
  // Losing focus never leaves a stale steering command armed.
  await phone.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal(await state(phone),'paused')
  await neutral(phone);await orient(phone,30,270);await neutral(phone)
  await phone.evaluate(()=>window.permission='denied')
  await phone.locator('[data-gyro]').tap()
  await wait(phone,()=>document.querySelector('#stand .drive-input-panel').dataset.gyroState==='denied')
  assert.equal(await phone.locator('[data-gyro]').getAttribute('aria-pressed'),'false')
  await orient(phone,30,270);await neutral(phone)
  await phone.screenshot({path:dir+'/permission-denied.png'})
  // Explicit permission with missing/null data cannot begin driving.
  await phone.evaluate(()=>window.permission='granted')
  await phone.locator('[data-gyro]').tap()
  await wait(phone,()=>document.querySelector('#stand .drive-input-panel').dataset.gyroState==='waiting')
  await phone.evaluate(()=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:null,gamma:null})))
  await wait(phone,()=>document.querySelector('#stand .drive-input-panel').dataset.gyroState==='unavailable')
  await neutral(phone)
  // Consent and calibration are intentionally not persisted across visits.
  await phone.reload({waitUntil:'domcontentloaded'});await phone.waitForSelector('#loading',{state:'detached',timeout:60000});await phone.waitForSelector('#stand .drive-input-panel')
  assert.equal(await state(phone),'off');assert.equal(await phone.evaluate(()=>window.permissionCalls),0)
  writeFileSync(dir+'/layout.json',JSON.stringify({boxes,errors},null,2))
  assert.deepEqual(errors,[])
  await phone.close()
  console.log('Desktop auto and explicit override; phone default OFF, two-finger driving, iOS-style permission, portrait / both landscape signs, recenter, touch override and safe focus loss passed.')
}finally{await browser.close()}
