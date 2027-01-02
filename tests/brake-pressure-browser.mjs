import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const {p,go,dir,done,shot}=await setup('fer/studio?test=driver&course=pad&lang=en')
const speed=()=>p.locator('[data-speed]').first().evaluate(el=>Number(el.textContent))
const waitSpeed=n=>p.waitForFunction(n=>Number(document.querySelector('[data-speed]').textContent)>=n,n,{timeout:40000})
const atRest=()=>p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)===0,null,{timeout:20000})
const watch=()=>p.evaluate(()=>{
  window.brakeSamples=[]
  const gather=()=>{
    const speed=Number(document.querySelector('[data-speed]')?.textContent)
    const pressure=Number(document.querySelector('[data-meter=brake] output')?.textContent.replace('%',''))
    const locks=document.querySelectorAll('.tyre-cells [data-state=lock]').length
    window.brakeSamples.push({speed,pressure,locks})
    if(window.watchBrakes)requestAnimationFrame(gather)
  }
  window.watchBrakes=true;requestAnimationFrame(gather)
})
const samples=()=>p.evaluate(()=>{window.watchBrakes=false;return window.brakeSamples})
try{
  await p.waitForSelector('#stand')
  await p.bringToFront()
  assert.equal(await p.locator('[data-ease]').isChecked(),true)
  await p.keyboard.down('w');await waitSpeed(160);await p.keyboard.up('w')
  await watch()
  await p.keyboard.down('Space')
  await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent<115)
  await shot('keyboard-braking')
  await atRest();await p.keyboard.up('Space')
  const keyTrace=await samples()
  assert.ok(keyTrace.some(n=>n.speed>145&&n.pressure>=10&&n.pressure<100))
  assert.ok(!keyTrace.some(n=>n.speed>8&&n.locks>0))
  assert.notEqual(await p.locator('[data-gear]').first().textContent(),'R')
  // Page-level gamepad input through the application's own navigator polling.
  await go('fer/studio?test=driver&course=pad&lang=en')
  await p.evaluate(()=>{
    const pad=window.testPad={id:'Standard pad',mapping:'standard',index:1,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[null,pad]:[]})
  })
  const set=(i,n)=>p.evaluate(([i,n])=>Object.assign(window.testPad.buttons[i],{pressed:n>.5,value:n}),[i,n])
  await p.waitForSelector('.gamepad-guide:not([hidden])',{state:'attached'})
  await set(7,1);await waitSpeed(160);await set(7,0)
  await watch();await set(6,.68)
  await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent<115)
  await shot('analogue-braking')
  const analogueTrace=await samples()
  await set(6,0)
  assert.ok(analogueTrace.some(n=>n.speed>135&&n.pressure>=45&&n.pressure<=68))
  assert.ok(!analogueTrace.some(n=>n.speed>8&&n.locks>0))
  assert.ok(await speed()<115)
  writeFileSync(dir+'/brake-traces.json',JSON.stringify({keyTrace,analogueTrace},null,2))
  console.log('Browser keyboard and analogue brake traces:',keyTrace.length,analogueTrace.length,'samples; no sustained lock above 8 km/h')
}finally{await done()}
