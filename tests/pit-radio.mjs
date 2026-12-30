import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge',dir='cache/s26/'+channel]=process.argv.slice(2)
const url=target.startsWith('https:')?new URL(target):pathToFileURL(target)
url.hash='wil/studio'
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel,args:['--autoplay-policy=no-user-gesture-required']})
mkdirSync(dir,{recursive:true})
try{
 const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1440,height:870}},reducedMotion:'reduce'})
 const errors=[]
 p.setDefaultTimeout(18000)
 const click=s=>mobile?p.tap(s):p.click(s)
 const shot=async n=>{await p.waitForTimeout(240);await sharp(await p.screenshot()).resize(mobile?393:980).png().toFile(dir+'/'+n+'.png')}
 p.on('pageerror',e=>{console.log(e.message.slice(0,135));errors.push(e.message)})
 p.on('response',r=>{if(r.url().endsWith('.mp3'))console.log('MP3',r.status(),r.url().split('/').pop())})
 await p.addInitScript(()=>{
   const play=HTMLMediaElement.prototype.play
   window.calls=[];window.starts=[];window.ended=[]
   HTMLMediaElement.prototype.play=function(...args){
     const src=this.src
     console.log('Audio request',src.split('/').pop())
     this.addEventListener('playing',()=>{window.calls.push(this);window.starts.push(src);console.log('Audio playing',src.split('/').pop(),this.duration)},{once:true})
     this.addEventListener('ended',()=>{window.ended.push(src)},{once:true})
     this.addEventListener('error',()=>console.warn('Audio',this.error?.code,this.error?.message,this.networkState,src.split('/').pop()))
     return play.apply(this,args)
   }
 })
 p.on('console',m=>{if(m.text().startsWith('Audio')||m.type()==='error')console.log(m.text().slice(0,160))})
 await p.goto(url.href,{timeout:90000,waitUntil:'domcontentloaded'})
 await p.waitForSelector('#loading',{state:'detached'})
 if(mobile)await p.tap('#viewer',{position:{x:90,y:230}})
 await p.waitForFunction(()=>window.calls.some(a=>a.currentTime>.2&&!a.paused))
 await shot('welcome')
 await p.waitForFunction(()=>window.ended.length===1)
 assert.match(await p.evaluate(()=>window.ended[0]),/livetiming.formula1.com.*2021.*VALBOT01/)
 await click('[data-do=pit]')
 await p.waitForSelector('[data-stop=manual]')
 await p.waitForFunction(()=>window.calls.at(-1)?.currentTime>.1)
 await shot('pit')
 await p.waitForFunction(()=>window.ended.length===2)
 assert.match(await p.evaluate(()=>window.ended[1]),/2020.*DANRIC01/)
 const button='#wheel-stations [data-radio=abuDhabi]'
 await click(button)
 await p.waitForFunction(()=>window.calls.length===3)
 await click(button)
 await p.waitForFunction(()=>window.calls.length===4)
 assert.equal(await p.evaluate(()=>window.calls.filter(c=>!c.paused).length),1)
 await click('[data-do=sound]')
 assert.ok(await p.evaluate(()=>window.calls.every(c=>c.paused)))
 assert.equal(await p.evaluate(()=>localStorage.getItem('pitlens-audio')),'off')
 await click('#wheel-stations [data-stop=leave]')
 await click('[data-rig=pit]')
 await p.waitForSelector('[data-stop=manual]')
 assert.equal(await p.evaluate(()=>window.calls.length),4)
 await click('[data-do=info]')
 await click('#dialog [data-radio=monaco]')
 await p.waitForFunction(()=>window.calls.length===5)
 assert.match(await p.evaluate(()=>window.starts.at(-1)),/2021.*VALBOT01/)
 await shot('sources')
 await click('#dialog [data-radio=abuDhabi]')
 await p.waitForFunction(()=>window.calls.length===6)
 assert.match(await p.evaluate(()=>window.starts.at(-1)),/2020.*DANRIC01/)
 await click('[data-do=dismiss]')
 await click('[data-do=sound]')
 assert.ok(await p.evaluate(()=>window.calls.every(c=>c.paused)))
 assert.deepEqual(errors,[])
 console.log(channel,'Real Monaco + Abu Dhabi full playback, replay, no overlap, mute OK')
}finally{await browser.close()}
