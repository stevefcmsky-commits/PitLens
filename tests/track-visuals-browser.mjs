import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
// Same route/viewport and steering input for comparable before/after RAF
// latency. This measures actual browser RAF intervals, not a guaranteed GPU FPS.
const {p,shot,done,go}=await setup('fer/studio?test=tcam&course=circuit&seed=12345&lang=en')
const measure=()=>p.evaluate(()=>new Promise(resolve=>{
  const samples=[];let prev=performance.now(),start=prev
  const tick=t=>{samples.push(t-prev);prev=t;if(t-start<4000)requestAnimationFrame(tick);else{
    samples.sort((a,b)=>a-b);resolve({frames:samples.length,median:+samples[Math.floor(samples.length*.50)].toFixed(1),p95:+samples[Math.floor(samples.length*.95)].toFixed(1)})
  }};requestAnimationFrame(tick)
}))
try{
  await p.waitForSelector('[data-speed]')
  await p.waitForTimeout(850)
  await shot('day-grid')
  await p.keyboard.down('w');await p.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>90)
  await shot('day-moving');console.log('moving RAF ms',JSON.stringify(await measure()));await p.keyboard.up('w')
  if(await p.locator('[data-strategy-time]').count()){
    // The preparation UI should update both weather and visible world state.
    await p.reload();await p.waitForSelector('#loading',{state:'detached',timeout:55000});await p.waitForSelector('[data-strategy-time]');await p.selectOption('[data-strategy-time]','6');await p.waitForTimeout(600);await shot('dawn')
    await p.selectOption('[data-strategy-time]','14');await p.selectOption('[data-strategy-mode]','rain');await p.waitForTimeout(850);await shot('rain')
    await p.selectOption('[data-strategy-time]','22');await p.selectOption('[data-strategy-mode]','dry');await p.waitForTimeout(650);await shot('night')
    await p.selectOption('[data-strategy-time]','14');await p.waitForTimeout(500);await shot('day-return')
  }
  await go('fer/studio?test=car&course=circuit&seed=12345&lang=en');await p.locator('.views [data-view=rear]').click();await shot('external-rear');await p.keyboard.down('w');await p.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>70);await shot('external-moving');await p.keyboard.up('w');
  await go('fer/studio?lang=en');await shot('studio-return');assert.equal(await p.locator('#stand').count(),0)
}finally{await done()}
