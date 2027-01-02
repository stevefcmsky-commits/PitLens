import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync,linkSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const [target='dist/index.html',dir='cache/precision-final/video',ffmpeg]=process.argv.slice(2)
if(!ffmpeg)throw Error('Supply local ffmpeg executable')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--use-angle=d3d11']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:883},deviceScaleFactor:1,reducedMotion:'no-preference'})
 p.setDefaultTimeout(45000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 await p.route(/^https?:/,r=>r.abort())
 await p.goto(pathToFileURL(resolve(target)).href+'#fer/lab/build?driver=44',{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('.build-list');await p.waitForSelector('#loading',{state:'detached'})
 await p.waitForTimeout(650)
 const c=await p.context().newCDPSession(p),frames=[]
 let start=0
 c.on('Page.screencastFrame',d=>{
  const time=d.metadata.timestamp||Date.now()/1000
  start ||= time
  const path=resolve(dir,('00000'+frames.length).slice(-5)+'.jpg')
  writeFileSync(path,Buffer.from(d.data,'base64'))
  frames.push({path,time:time-start})
  c.send('Page.screencastFrameAck',{sessionId:d.sessionId}).catch(()=>{})
 })
 await c.send('Page.startScreencast',{format:'jpeg',quality:87,maxWidth:1280,maxHeight:786,everyNthFrame:2})
 await p.waitForTimeout(400)
 await p.click('[data-act=auto]')
 await p.waitForSelector('.build-list [data-value="10"]:disabled',{timeout:100000})
 await p.waitForTimeout(900)
 await c.send('Page.stopScreencast')
 assert.deepEqual(errors,[])
 assert.ok(frames.length>60,'insufficient live capture')
 // Resample recorded presentation times, not the sequence of received
 // callbacks. A high-refresh display may send several capture frames per
 // 30 Hz output frame, and slow frames retain their real duration.
 const timed=resolve(dir,'timed')
 mkdirSync(timed,{recursive:true})
 const n=Math.ceil((frames.at(-1).time+.65)*30)
 let j=0
 for(let i=0;i<n;i++){
  while(j+1<frames.length&&frames[j+1].time<=i/30)j++
  const file=resolve(timed,('00000'+i).slice(-5)+'.jpg')
  if(!existsSync(file))linkSync(frames[j].path,file)
 }
 writeFileSync(resolve(dir,'capture-times.json'),JSON.stringify(frames.map(f=>f.time)))
 const video=resolve(dir,'PitLens-precision-assembly-full.mp4')
 const result=spawnSync(ffmpeg,['-y','-loglevel','error','-framerate','30','-i',resolve(timed,'%05d.jpg'),'-frames:v',String(n),'-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',video],{encoding:'utf8'})
 if(result.status!==0)throw Error(result.stderr)
 const info={frames:frames.length,seconds:frames.at(-1).time,fps:frames.length/frames.at(-1).time,video,mode:'actual browser screen capture with audio disabled'}
 writeFileSync(resolve(dir,'verification.json'),JSON.stringify(info,null,2))
 console.log(info)
}finally{await browser.close()}