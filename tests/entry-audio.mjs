// First gesture, navigation, saved mute and unavailable live sources.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge']=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(target)
url.hash='fer/studio'
const b=await chromium.launch({channel,args:['--autoplay-policy=document-user-activation-required']})
try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    // Edge may exempt local files from autoplay restrictions.
    let gesture=false
    for(const type of ['pointerdown','click','keydown'])document.addEventListener(type,()=>{gesture=true},true)
    const play=HTMLMediaElement.prototype.play
    window.starts=[];window.denied=0;window.fake=0
    HTMLMediaElement.prototype.play=function(...args){
      if(!gesture){
        window.denied++
        return Promise.reject(new DOMException('Gesture required','NotAllowedError'))
      }
      this.addEventListener('playing',()=>window.starts.push(this),{once:true})
      return play.apply(this,args)
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration>1&&this.buffer.duration<2)window.fake++
      return start.apply(this,args)
    }
  })
  await p.goto(url.href,{timeout:90000,waitUntil:'domcontentloaded'})
  await p.waitForSelector('#loading',{state:'detached'})
  await p.waitForFunction(()=>window.denied===1)
  await p.click('nav [data-mode=parts]')
  await p.waitForSelector('[data-do=engine]')
  await p.click('[data-do=engine]')
  await p.waitForSelector('[data-layer=piston]')
  await p.waitForFunction(()=>window.starts.some(a=>a.currentTime>1.8))
  assert.equal(await p.evaluate(()=>window.starts.length),1)
  await p.click('[data-do=sound]')
  assert.equal(await p.evaluate(()=>localStorage.getItem('pitlens-audio')),'off')
  await p.reload()
  await p.waitForSelector('#loading',{state:'detached'})
  await p.waitForTimeout(300)
  assert.deepEqual(await p.evaluate(()=>[window.denied,window.starts.length]),[0,0])
  await p.click('[data-do=sound]')
  await p.waitForFunction(()=>window.starts.length===1)
  await p.click('[data-do=sound]')
  await p.route('https://livetiming.formula1.com/**',r=>r.abort())
  await p.click('[data-do=pit]')
  await p.click('[data-radio=abuDhabi]')
  await p.waitForSelector('#toast:not([hidden])')
  assert.match(await p.innerText('#toast'),/原声/)
  assert.deepEqual(await p.evaluate(()=>[window.starts.length,window.fake]),[1,0])
  await p.unroute('https://livetiming.formula1.com/**')
  await p.click('[data-radio=abuDhabi]')
  await p.waitForFunction(()=>window.starts.length===2)
  assert.deepEqual(errors,[])
  console.log('Suspended autoplay, gesture during navigation, engine, saved mute, no fake fallback, recovery passed')
}finally{await b.close()}
