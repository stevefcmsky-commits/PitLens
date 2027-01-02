import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,shot,done}=await setup('haa/studio?test=driver')
try{
 await p.waitForSelector('#stand')
 await p.bringToFront()
 await p.evaluate(()=>{
   const pad=window.testPad={id:'Standard pad',mapping:'standard',index:1,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
   Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[null,pad]:[]})
 })
 const axis=(i,n)=>p.evaluate(([i,n])=>window.testPad.axes[i]=n,[i,n])
 const set=(i,n)=>p.evaluate(([i,n])=>Object.assign(window.testPad.buttons[i],{pressed:n>.5,value:n}),[i,n])
 const press=async i=>{await set(i,1);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await set(i,0);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))}
 await p.waitForSelector('.gamepad-guide:not([hidden])',{state:'attached'})
 await shot('lookAhead')
 await axis(2,.72)
 await p.waitForTimeout(500)
 await shot('lookRight')
 await axis(2,-.72)
 await p.waitForTimeout(600)
 await shot('lookLeft')
 await axis(2,0)
 await p.waitForTimeout(600)
 await shot('recenter')
 await set(7,.75);await axis(0,.7)
 await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)>25)
 assert.ok((await p.textContent('[data-angle]')).includes('→'))
 await shot('steer')
 await press(5);assert.equal(await p.textContent('[data-gear]'),'2')
 await press(9)
 await press(0);await p.waitForSelector('[data-rig=wing][aria-pressed=true]')
 await press(3);await p.waitForSelector('#stage[data-drive-view=tcam]')
 await press(3);await p.waitForSelector('#stage[data-drive-view=car]')
 await p.waitForSelector('[data-rig=seat][aria-pressed=false]')
 await axis(0,0)
 await p.evaluate(()=>window.testPad.connected=false)
 await p.waitForSelector('.gamepad-guide[hidden]',{state:'attached'})
 const speed=Number(await p.textContent('[data-speed]'))
 await p.waitForTimeout(850)
 assert.ok(Number(await p.textContent('[data-speed]'))<speed)
 await p.evaluate(()=>window.testPad.connected=true)
 await set(7,0);await p.waitForTimeout(150)
 await press(1);await p.waitForSelector('[data-stop=manual]')
 await press(5);await axis(2,.8);await p.waitForTimeout(270);await axis(2,0)
 await press(0)
 await p.waitForSelector('[data-stop=finish]')
 for(let stage=0;stage<3;stage++){
   for(const [i,k] of [14,12,13,15].entries()){
     const station='[data-station="'+i+'"]'
     await p.waitForSelector(station+':enabled')
     await press(k)
     await p.waitForFunction(([s,label])=>document.querySelector(s+' b')?.textContent===label,[station,['装轮','锁紧','已锁'][stage]],{timeout:6000}).catch(async e=>{
       console.log(stage,i,k,await p.locator('[data-station] b').allTextContents())
       await shot('stuck');throw e
     })
   }
 }
 await p.waitForSelector('[data-stop=lower]')
 await shot('locked')
 await press(0);await p.waitForSelector('#pit [data-stop=leave]')
 await press(0);await p.waitForSelector('#pit',{state:'detached'})
 console.log('Standard pad: analog throttle / steering / gears / wing / seat / disconnect / pit / four wheels / exit OK')
}finally{await done()}
