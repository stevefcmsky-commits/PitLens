import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const target=process.argv[2]||'dist/index.html'
const url=target.startsWith('https:')?new URL(target):pathToFileURL(target)
const b=await chromium.launch({channel:'msedge',args:['--autoplay-policy=no-user-gesture-required']})
try{
 const p=await b.newPage({reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(...args){
     if(args[0]===this.context.destination){
       const meter=this.context.createAnalyser()
       meter.fftSize=4096
       connect.call(this,meter)
       window.signal=()=>{
         const values=new Float32Array(meter.fftSize)
         meter.getFloatTimeDomainData(values)
         return Math.sqrt(values.reduce((a,x)=>a+x*x,0)/values.length)
       }
     }
     return connect.apply(this,args)
   }
   const set=OscillatorNode.prototype.start
   window.voices=[]
   OscillatorNode.prototype.start=function(...args){
     if(this.type==='custom')window.voices.push(this)
     return set.apply(this,args)
   }
 })
 await p.goto(url.href+'#mer/studio?test=driver',{timeout:80000})
 await p.waitForSelector('#loading',{state:'detached'})
 await p.waitForTimeout(2200)
 await p.keyboard.down('w')
 await p.waitForFunction(()=>window.voices.length===2&&window.signal()>.001&&Number(document.querySelector('[data-speed]').innerText)>18)
 const first=await p.evaluate(()=>window.voices[0].frequency.value)
 await p.waitForFunction(()=>+document.querySelector('[data-speed]').innerText>83)
 const [second,signal]=await p.evaluate(()=>[window.voices[0].frequency.value,window.signal()])
 console.log({first,second,signal})
 assert.ok(second>first&&signal>.001&&signal<.22)
 await p.click('[data-do=sound]')
 await p.waitForFunction(()=>window.signal()<.0001)
 await p.click('[data-do=sound]')
 await p.waitForFunction(()=>window.signal()>.001)
 await p.keyboard.up('w')
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>window.signal()<.0001)
 assert.deepEqual(errors,[])
 console.log('Engine',first.toFixed(1),second.toFixed(1),'Hz two-cycle base, RMS',signal.toFixed(4),'mute / restore / exit passed')
}finally{await b.close()}
