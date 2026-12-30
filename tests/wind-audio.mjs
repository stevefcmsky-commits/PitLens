// Observe the browser's master output without adding a second audible route.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const [target='dist/index.html',channel='msedge']=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(target)
url.hash='mcl/wind'
const browser=await chromium.launch({channel})
try{
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(dest,...args){
      if(dest===this.context.destination){
        const meter=this.context.createAnalyser()
        meter.fftSize=4096
        meter.smoothingTimeConstant=0
        connect.call(this,meter)
        window.measureWind=()=>{
          const data=new Float32Array(meter.frequencyBinCount)
          meter.getFloatFrequencyData(data)
          let sum=0,high=0
          for(let i=0;i<data.length;i++){
            const power=10**(data[i]/10)
            sum+=power
            if(i*meter.context.sampleRate/meter.fftSize>2000)high+=power
          }
          return {db:10*Math.log10(sum),fraction:high/sum}
        }
      }
      return connect.call(this,dest,...args)
    }
  })
  await p.goto(url.href)
  await p.waitForSelector('body:not(.busy) #fan-toggle[aria-pressed=true]')
  await p.waitForSelector('#loading',{state:'detached'})
  const sound='[data-do=sound]'
  await p.click('#wind-status')
  await p.waitForFunction(()=>window.measureWind?.().db> -60)
  // The opening radio call is a separate signal. Let it finish first.
  await p.waitForTimeout(1950)
  async function level(kmh){
    await p.locator('#speed').evaluate((el,kmh)=>{
      el.value=String(kmh)
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },kmh)
    await p.waitForTimeout(1500)
    const v=await p.evaluate(()=>window.measureWind())
    console.log(kmh,Math.round(v.db)+' dB',Math.round(v.fraction*1000)/10+'% above 2 kHz')
    assert.ok(v.fraction<.02,'excess high-frequency wind')
    return v.db
  }
  const low=await level(90),medium=await level(240),fast=await level(450)
  assert.ok(low<medium&&medium<fast&&fast< -20,'wind level follows speed')
  // Fast playback shortens the same physical coast, including its quiet tail.
  await p.click('[data-pace="2"]')
  await p.click('#fan-toggle')
  await p.waitForTimeout(350)
  assert.ok(await p.evaluate(()=>window.measureWind().db> -70),'coasting')
  await p.waitForFunction(()=>window.measureWind().db< -90,null,{timeout:90000})
  await p.click('#fan-toggle')
  await p.waitForTimeout(1000)
  await p.waitForFunction(()=>window.measureWind().db> -50)
  await p.click(sound)
  await p.waitForFunction(()=>window.measureWind().db< -90)
  assert.deepEqual(errors,[])
  console.log('Fan coast, stop, restart and mute passed')
}finally{await browser.close()}
