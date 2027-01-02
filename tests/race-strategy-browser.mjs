import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
const browser=await chromium.launch({channel:'msedge'})
const target=pathToFileURL(resolve('dist/index.html')).href
const dir='cache/race-strategy'
mkdirSync(dir,{recursive:true})
const p=await browser.newPage({viewport:{width:1440,height:883},reducedMotion:'reduce'})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'&&/shader|THREE.WebGLProgram/i.test(m.text()))errors.push(m.text())})
await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
const go=async(hash)=>{
 await p.goto(target+'#'+hash,{timeout:90000})
 await p.waitForSelector('#loading',{state:'detached',timeout:60000})
 await p.waitForSelector('body:not(.busy)')
}
try{
 await go('fer/studio?test=tcam&lang=en')
 const strategy=p.locator('.race-strategy')
 await strategy.waitFor()
 await p.selectOption('[data-strategy-mode]','rain')
 await p.waitForFunction(()=>document.querySelector('.race-strategy')?.dataset.water==='84')
 assert.match(await p.locator('[data-strategy-weather]').textContent(),/^RAIN/)
 await p.screenshot({path:dir+'/rain-drive.png'})
 await p.selectOption('[data-strategy-time]','12')
 await p.waitForFunction(()=>document.querySelector('.race-strategy')?.dataset.hour==='12')
 await p.selectOption('[data-strategy-mode]','dry')
 await p.waitForFunction(()=>document.querySelector('.race-strategy')?.dataset.water==='0')
 await p.screenshot({path:dir+'/noon-drive.png'})
 await p.selectOption('[data-strategy-mode]','light')
 await p.waitForFunction(()=>document.querySelector('.race-strategy')?.dataset.water==='37')
 await p.selectOption('[data-strategy-mode]','rain')
 await p.selectOption('[data-strategy-next]','wet')
 await p.click('[data-strategy-box]')
 assert.equal(await strategy.getAttribute('data-phase'),'requested')
 assert.equal(await p.locator('[data-strategy-next]').inputValue(),'wet')
 // A requested stop off the marked pit strip must not reset the tyres.
 await p.keyboard.down('w');await p.waitForTimeout(450)
 await p.keyboard.up('w')
 await p.keyboard.down('s');await p.waitForTimeout(220);await p.keyboard.up('s')
 assert.equal(await strategy.getAttribute('data-phase'),'requested')
 await p.click('[data-strategy-box]')
 assert.equal(await strategy.getAttribute('data-phase'),'idle')
 await p.screenshot({path:dir+'/race-weather.png'})
 // Navigate the marked service strip with ordinary keyboard controls.
 await go('fer/studio?test=tcam&lang=en')
 await p.selectOption('[data-strategy-time]','12')
 await p.selectOption('[data-strategy-mode]','dry')
 await p.selectOption('[data-strategy-next]','intermediate')
 await p.click('[data-strategy-box]')
 let beforeStop,gas=false,steer=''
 const read=()=>p.evaluate(()=>{const r=document.querySelector('.race-strategy');return {distance:+r.dataset.distance,lateral:+r.dataset.lateral,heading:+r.dataset.heading,speed:+document.querySelector('[data-speed]').textContent,phase:r.dataset.phase}})
 const setKeys=async (nextGas,nextSteer)=>{
   if(nextGas!==gas){await p.keyboard[nextGas?'down':'up']('w');gas=nextGas}
   if(nextSteer!==steer){if(steer)await p.keyboard.up(steer);if(nextSteer)await p.keyboard.down(nextSteer);steer=nextSteer}
 }
 let final
 for(let i=0;i<240;i++){
   const q=await read();final=q
   if(i%20===0)console.log('Pit approach',q)
   if(q.phase!=='requested')break
   if(q.distance>=60&&q.lateral< -2.6&&q.lateral> -4.25&&Math.abs(q.heading)<.25){
     beforeStop=q;await setKeys(false,'');await p.keyboard.down('Space');break
   }
   if(q.distance>107)break
   const target=Math.max(-.20,Math.min(.20,(-3.3-q.lateral)/Math.max(9,35-q.distance)))
   const error=q.heading-target
   await setKeys(q.speed<(gas?22:14),error>.018?'d':error<-.018?'a':'')
   await p.waitForTimeout(95)
 }
 await setKeys(false,'')
 console.log('Stop point',beforeStop,final)
 assert.ok(beforeStop,'keyboard drive reached the physical service strip')
 await p.waitForFunction(()=>['up','work','down'].includes(document.querySelector('.race-strategy')?.dataset.phase),{},{timeout:15000})
 await p.keyboard.up('Space')
 await p.screenshot({path:dir+'/real-pit-stop.png'})
 await p.waitForFunction(()=>document.querySelector('.race-strategy')?.dataset.phase==='idle'&&document.querySelector('[data-strategy-tyre]')?.textContent==='Intermediate',{},{timeout:15000})
 assert.equal(await p.locator('[data-strategy-wear]').textContent(),'0% WEAR')
 const after=await read()
 assert.ok(Math.abs(after.distance-beforeStop.distance)<12,'no teleport/reset after service')
 await p.screenshot({path:dir+'/fitted-intermediate.png'})
 await p.setViewportSize({width:844,height:390})
 const bounds=await strategy.boundingBox()
 assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=844&&bounds.y+bounds.height<=390)
 await p.screenshot({path:dir+'/race-weather-mobile.png'})
 // Original wheel service entry remains available.
 await p.setViewportSize({width:1440,height:883})
 await go('fer/studio?test=pit&lang=en')
 await p.waitForSelector('#pit')
 const wet=p.locator('[data-tyre=wet]')
 assert.ok(await wet.isVisible())
 await wet.click();await p.locator('[data-stop=auto]').click()
 await p.waitForSelector('#pit [data-stop=leave]')
 await p.locator('#pit [data-stop=leave]').click()
 await p.screenshot({path:dir+'/wet-tyre.png'})
 await p.locator('[data-do=end-test]').click()
 await go('fer/lab/online?seed=12345&laps=3&weather=rain&time=16&lang=en')
 await p.waitForSelector('[data-dial=weather]')
 assert.equal(await p.locator('[data-dial=weather]').inputValue(),'rain')
 assert.equal(await p.locator('[data-dial=time]').inputValue(),'16')
 await p.screenshot({path:dir+'/online-weather.png'})
 assert.deepEqual(errors,[])
 console.log('PASS actual browser: rain, water, selected wet compound, no off-bay stop, mobile, original wet service and multiplayer weather selector.')
}finally{await browser.close()}

