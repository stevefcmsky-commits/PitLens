import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

// Reproduce the displayed 310 km/h without fluctuations in road or driver input.
// Isolate the engine from road and tyre layers and use several starting phases.
const result=await build({stdin:{contents:"import {Motor} from './src/engine-audio.ts'; window.Motor=Motor",resolveDir:process.cwd()},bundle:true,loader:{'.wav':'binary'},write:false})
const browser=await chromium.launch({channel:'msedge'})
try{
  const p=await browser.newPage()
  await p.addScriptTag({content:result.outputFiles[0].text})
  const runs=await p.evaluate(async()=>{
    const reports=[]
    for(const start of [0,.34,.78]){
      Math.random=()=>start
      const c=new OfflineAudioContext(1,24000*5,24000)
      const motor=new window.Motor(c,c.destination,c.createBuffer(1,24000,24000))
      motor.update(11076,1,8,false,{longitudinal:310/3.6},false)
      const pcm=(await c.startRendering()).getChannelData(0),rms=[]
      for(let i=24000;i<pcm.length;i+=3600){
        const part=pcm.subarray(i,i+3600)
        if(part.length===3600)rms.push(Math.sqrt(part.reduce((n,v)=>n+v*v,0)/part.length))
      }
      reports.push({start,min:Math.min(...rms),max:Math.max(...rms),swing:20*Math.log10(Math.max(...rms)/Math.min(...rms))})
    }
    return reports
  })
  console.table(runs)
  for(const {min,max,swing} of runs)assert.ok(min>.01&&max<.4&&swing<1.5)
}finally{await browser.close()}
