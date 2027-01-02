import {setup} from './lab-browser.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {p,go,dir,done,shot,click}=await setup('fer/studio')
try{
  const supported=await p.evaluate(()=>typeof window.AudioContext==='function')
  if(supported)await p.addInitScript(()=>{
    // Capture only the app's mix, leaving system audio and the mic untouched.
    const Native=window.AudioContext
    window.AudioContext=class extends Native{
      constructor(){
        super()
        const sink=this.createScriptProcessor(2048,2,1)
        const data=window.capture=[]
        window.rate=this.sampleRate
        sink.onaudioprocess=e=>{
          const a=e.inputBuffer.getChannelData(0),b=e.inputBuffer.getChannelData(1)
          const samples=new Int16Array(a.length)
          for(let i=0;i<a.length;i++)samples[i]=Math.max(-32767,Math.min(32767,(a[i]+b[i])*16384))
          data.push(btoa(String.fromCharCode(...new Uint8Array(samples.buffer))))
        }
        sink.connect(this.destination)
        const create=this.createGain.bind(this)
        this.createGain=()=>{
          this.createGain=create
          const master=create()
          master.connect(sink)
          return master
        }
      }
    }
  })
  await p.goto('about:blank')
  await go('fer/studio?test=driver')
  await click('[data-do=sound]')
  await p.bringToFront()
  await p.keyboard.down('w')
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)>138,null,{timeout:45000})
  await p.keyboard.up('w')
  assert.equal(await p.isVisible('#on-air'),false)
  await shot('lift')
  await p.keyboard.down('s')
  // Real stops do not always lock a tyre; isolate the lock-sound check.
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)<110,null,{timeout:12000})
  await shot('braking')
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)===0)
  await p.keyboard.up('s')
  await p.waitForTimeout(720)
  if(!supported)console.log('No Web Audio in this browser. Checked the driving controls and fallback only.')
  else{
    const {chunks,rate}=await p.evaluate(()=>({chunks:window.capture,rate:window.rate}))
    const samples=Buffer.concat(chunks.map(s=>Buffer.from(s,'base64')))
    const head=Buffer.alloc(44)
    head.write('RIFF');head.writeUInt32LE(samples.length+36,4);head.write('WAVEfmt ',8)
    head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22)
    head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34)
    head.write('data',36);head.writeUInt32LE(samples.length,40)
    writeFileSync(dir+'/drive.wav',Buffer.concat([head,samples]))
    const pcm=new Int16Array(samples.buffer,samples.byteOffset,samples.length/2)
    const peak=pcm.reduce((m,v)=>Math.max(m,Math.abs(v)),0)
    console.log(rate,pcm.length/rate,'s','peak',peak)
    assert.ok(peak>700&&peak<32767)
    const parked=pcm.subarray(-Math.floor(rate*.21))
    const rms=Math.sqrt(parked.reduce((n,v)=>n+v*v,0)/parked.length)
    console.log('Parked RMS',rms.toFixed(3),'/ 32768')
    assert.ok(rms<10,'engine remained audible at rest')
  }
}finally{await done()}
