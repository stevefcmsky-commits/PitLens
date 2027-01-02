import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
const b=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--autoplay-policy=no-user-gesture-required']})
mkdirSync('cache/volume-match',{recursive:true})
try {
 const p=await b.newPage({viewport:{width:1080,height:620},reducedMotion:'no-preference'})
 await p.addInitScript(()=>{
   localStorage.setItem('pitlens-audio','on')
   localStorage.setItem('pitlens-garage-v1',JSON.stringify({team:'fer',number:44}))
   const native=AudioNode.prototype.connect
   window.meters=[]
   AudioNode.prototype.connect=function(dest,...args){
     const result=native.call(this,dest,...args)
     if(dest===this.context.destination&&this.context instanceof AudioContext){
       const c=this.context, tap=c.createMediaStreamDestination(), analyser=c.createAnalyser()
       analyser.fftSize=4096
       native.call(this,tap)
       native.call(this,analyser)
       window.meters.push({tap,analyser,context:c})
     }
     return result
   }
 })
 await p.goto(pathToFileURL(resolve('dist/index.html')).href,{waitUntil:'domcontentloaded',timeout:90000})
 await p.waitForSelector('#opening[data-state="waiting"]',{timeout:90000})
 await p.keyboard.down('Space')
 await p.waitForFunction(()=>window.meters.some(m=>m.context.state==='running'),{},{timeout:15000})
 await p.waitForTimeout(130)
 const result=await p.evaluate(async()=>{
   const m=window.meters[0], chunks=[], levels=[]
   const rec=new MediaRecorder(m.tap.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
   rec.ondataavailable=e=>chunks.push(e.data)
   const finished=new Promise(resolve=>rec.onstop=resolve)
   const buf=new Float32Array(m.analyser.fftSize)
   const sample=()=>{m.analyser.getFloatTimeDomainData(buf);let energy=0,max=0;for(const v of buf){energy+=v*v;max=Math.max(max,Math.abs(v))}levels.push({rms:Math.sqrt(energy/buf.length),peak:max})}
   const id=setInterval(sample,50);rec.start()
   await new Promise(resolve=>setTimeout(resolve,3000))
   clearInterval(id);rec.stop();await finished
   const bytes=new Uint8Array(await new Blob(chunks,{type:'audio/webm'}).arrayBuffer())
   return {levels,bytes:Array.from(bytes)}
 })
 await p.keyboard.up('Space')
 writeFileSync('cache/volume-match/launch.webm',Buffer.from(result.bytes))
 writeFileSync('cache/volume-match/levels.json',JSON.stringify(result.levels,null,2))
 const active=result.levels.filter(x=>x.rms>.001)
 console.log('RECORD launch output active samples',active.length,'of',result.levels.length, 'RMS',Math.sqrt(active.reduce((s,x)=>s+x.rms*x.rms,0)/active.length),'peak',Math.max(...active.map(x=>x.peak)))
}finally{await b.close()}