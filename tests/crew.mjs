import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const {p,browser,dir,act,shot,click,share,done}=await setup('wil/lab/phone')
const errors=[]
const snap=async(page,name)=>{await sharp(await page.screenshot()).resize(page.viewportSize().width).png().toFile(dir+'/'+name+'.png')}
const waitText=async(page,selector,part)=>page.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[selector,part],{timeout:24000})
async function connect(role){
 const url=await p.getAttribute('#pair-link','href')
 assert.ok(url.includes('#remote/'+role+'/'))
 const q=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 q.setDefaultTimeout(25000)
 q.on('pageerror',e=>{errors.push(e.message);console.log('remote error',e.message.slice(0,120))})
 // Test the same revision locally without asking a phone to visit localhost.
 const pageUrl=new URL('remote.html',p.url())
 pageUrl.hash=new URL(url).hash
 await q.goto(pageUrl.href,{waitUntil:'domcontentloaded',timeout:75000})
 await q.tap('#join')
 try{await q.waitForSelector('#controls',{timeout:20000})}catch(e){console.log('pair failed',await q.textContent('#pair-state'));throw e}
 assert.equal(await q.locator('canvas').count(),0)
 assert.equal(await q.textContent('#rig'),'FW48')
 console.log('Connected',role)
 return q
}
try{
 await act('pair')
 await p.waitForSelector('#pair-link')
 await shot('host')
 const driver=await connect('driver')
 await act('role','engineer')
 const engineer=await connect('engineer')
 await p.waitForFunction(()=>[...document.querySelectorAll('[data-act=role]')].every(b=>b.textContent.includes('●')))
 assert.doesNotMatch(await share(),/remote|pl-[a-f0-9]{32}/)
 await driver.tap('#tilt')
 await driver.waitForFunction(()=>!document.querySelector('#zero').disabled)
 await driver.evaluate(()=>{for(const gamma of [0,24])window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{gamma,beta:gamma}))})
 await driver.waitForTimeout(720)
 console.log('Gyro',await driver.evaluate(()=>[screen.orientation?.angle,document.querySelector('#steering').value,document.querySelector('#turn').textContent,document.hidden]),await engineer.textContent('#turn'))
 await engineer.waitForFunction(()=>Math.abs(parseInt(document.querySelector('#turn').textContent.substring(2)))>40)
 await driver.tap('#zero')
 await engineer.waitForFunction(()=>document.querySelector('#turn').textContent==='↔ 0%')
 await driver.tap('[data-send=wing]')
 await p.waitForSelector('[data-act=wing][aria-pressed=true]')
 const pad=await driver.locator('[data-pad=gas]').boundingBox()
 const gas=async()=>{await driver.mouse.move(pad.x+12,pad.y+14);await driver.mouse.down()}
 await gas()
 await engineer.waitForFunction(()=>Number(document.querySelector('#kmh').textContent)>25)
 await engineer.waitForSelector('#throttle.lit')
 await engineer.waitForSelector('#tyre-data:not([hidden])')
 assert.equal(await engineer.locator('#tyre-data b').count(),4)
 assert.ok((await engineer.locator('#tyre-data b').allTextContents()).every(t=>/^\d+ °C$/.test(t)))
 assert.ok((await engineer.locator('#tyre-data small').allTextContents()).every(t=>t.endsWith('%')))
 await engineer.waitForSelector('#throttle[data-level="100%"]')
 const span=await driver.locator('[data-pad=gas]').evaluate(b=>Math.min(112,Math.max(62,b.clientHeight*.64)))
 await driver.mouse.move(pad.x+12,pad.y+17+span/2)
 await engineer.waitForFunction(()=>Math.abs(parseInt(document.querySelector('#throttle').dataset.level)-50)<=2)
 await driver.mouse.move(pad.x+12,pad.y+14)
 await engineer.waitForSelector('#throttle[data-level="100%"]')
 console.log('Phone pedal pressure reached the engineer at 100%, 50%, 100%')
 await snap(driver,'driver')
 await driver.mouse.up()
 await act('seat')
 await shot('seat')
 await act('seat')
 await engineer.tap('[data-compound=hard]')
 await engineer.tap('[data-call=box]')
 await waitText(p,'#crew-radio','BOX BOX · HARD')
 await snap(engineer,'engineer')
 await driver.tap('[data-send=ack]')
 await waitText(engineer,'#command','✓')
 await act('pit')
 await waitText(engineer,'#tyre','HARD')
 await waitText(engineer,'#command','无线电就绪')
 console.log('Simulated tilt, zero, wing, pedal, live telemetry, box, ACK, hard tyres passed')
 await engineer.check('#manual')
 await engineer.tap('[data-compound=medium]')
 await engineer.tap('[data-call=box]')
 await waitText(p,'#crew-radio','BOX BOX · MEDIUM')
 await act('seat')
 await act('pit')
 const release='[data-value=release]'
 await engineer.waitForSelector(release+':disabled')
 for(let stage=0;stage<3;stage++){
   for(let index=0;index<4;index++){
     const selector=`[data-value="wheel/${index}/${stage}"]:enabled`
     if(index===3)await p.click(selector)
     else await engineer.tap(selector)
   }
   if(stage===0){await snap(engineer,'stations');await shot('collaboration')}
 }
 await engineer.tap(release+':enabled')
 await waitText(engineer,'#tyre','MEDIUM')
 await p.waitForSelector('[data-act=seat][aria-pressed=true]')
 console.log('Cooperative tyre change and return to seat passed')
 await gas()
 await engineer.waitForSelector('#throttle.lit')
 await driver.close()
 await engineer.waitForSelector('#throttle:not(.lit)')
 await p.waitForFunction(()=>!document.querySelector('[data-act=role][data-value=driver]').textContent.includes('●'))
 await act('stop')
 await engineer.waitForSelector('#join')
 await click('nav [data-mode=studio]')
 await shot('exit')
 assert.deepEqual(errors,[])
 console.log('Lost throttle release, disconnect and exit passed')
}finally{await done()}
