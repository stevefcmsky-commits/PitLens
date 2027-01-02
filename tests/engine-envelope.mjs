import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const result=await build({stdin:{contents:"import {Motor} from './src/engine-audio.ts'; window.Motor=Motor",resolveDir:process.cwd()},bundle:true,loader:{'.wav':'binary'},write:false})
const browser=await chromium.launch({channel:'msedge'})
try{
 const p=await browser.newPage()
 await p.addScriptTag({content:result.outputFiles[0].text})
 const runs=await p.evaluate(async()=>{
  const reports=[]
  for(const [rpm,gas,gear] of [[4500,.55,2],[6200,1,3],[8200,1,4],[10000,1,5],[11076,1,8],[9000,.6,5],[9000,0,5]]){
   for(const start of [0,.34,.78]){
    Math.random=()=>start
    const c=new OfflineAudioContext(1,24000*5,24000)
    const motor=new window.Motor(c,c.destination,c.createBuffer(1,24000,24000))
    motor.update(rpm,gas,gear,false,{longitudinal:50},false)
    const pcm=(await c.startRendering()).getChannelData(0),rms=[]
    for(let i=24000;i+2400<=pcm.length;i+=2400){const part=pcm.subarray(i,i+2400);rms.push(Math.sqrt(part.reduce((n,v)=>n+v*v,0)/part.length))}
    reports.push({rpm,gas,gear,start,mean:Math.sqrt(rms.reduce((s,x)=>s+x*x,0)/rms.length),swing:20*Math.log10(Math.max(...rms)/Math.min(...rms))})
   }
  }
  return reports
 })
 const lockDifference=await p.evaluate(async()=>{
   async function render(skid){
     Math.random=()=>.34
     const c=new OfflineAudioContext(1,24000*2,24000)
     const motor=new window.Motor(c,c.destination,c.createBuffer(1,24000,24000))
     const tyres=[-1,1,-1,1].map(side=>({side,load:2500,scrub:0,skid,vibration:0}))
     motor.update(8000,0,4,false,{longitudinal:40,tyres},false)
     return (await c.startRendering()).getChannelData(0)
   }
   const a=await render(0),b=await render(1)
   let sum=0,n=0;for(let i=24000;i<a.length;i++){sum+=(a[i]-b[i])**2;n++}
   return Math.sqrt(sum/n)
 })
 assert.ok(lockDifference>.005,'locked-tyre audio must be audible when actual slip is high')
 console.log('Defined lock audio RMS difference:',lockDifference)
 console.table(runs)
 for(const r of runs){
   assert.ok(r.mean>.025&&r.mean<.11,JSON.stringify(r))
   assert.ok(r.swing<1.6,'steady throttle pumps at '+JSON.stringify(r))
 }
}finally{await browser.close()}