
/** Reproducible, actual-page frame sampling for visual review. The app's
 * WebGL renderer, selected car, DOM and animation are real; only its intro
 * clock is stepped to a fixed frame grid. This is not a realtime FPS claim.
 * Run from repository root: node tests/intro-grid-preview.mjs <ffmpeg.exe> [teams]
 */
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const soundIDs={fer:'ferrari',rbr:'red-bull-ford',alp:'mercedes',haa:'ferrari'}
const ff=process.argv[2]
if(!ff)throw new Error('FFmpeg executable path required')
const selected=(process.argv[3]||'fer,rbr,alp,haa').split(',')
const out=resolve('cache/intro-grid/preview');mkdirSync(out,{recursive:true})
const teams=[['fer',44,1280,720,60,'FERRARI'],['rbr',6,1280,720,60,'RED BULL'],['alp',10,390,844,30,'ALPINE'],['haa',31,844,390,30,'HAAS']]
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
try{
 for(const [team,number,width,height,fps,name] of teams.filter(t=>selected.includes(t[0]))){
  const dir=resolve(out,team+number);mkdirSync(dir,{recursive:true})
  const mobile=team==='alp'||team==='haa'
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
  await p.addInitScript(({team,number})=>{
   localStorage.setItem('pitlens-audio','off')
   localStorage.setItem('pitlens-garage-v1',JSON.stringify({team,number}))
   const real=performance.now.bind(performance);let start
   window.previewOffset=0
   performance.now=()=>{if(document.querySelector('#loading.assembling:not(.ready)')){start??=real();return start+window.previewOffset}return real()}
  },{team,number})
  try{
   await p.goto(pathToFileURL(resolve('dist/index.html')).href,{waitUntil:'domcontentloaded',timeout:150000})
   await p.waitForSelector('#loading.assembling',{state:'attached',timeout:90000})
   await p.waitForSelector('#opening[data-state=assembling]',{timeout:90000})
   // Let the CSS loading cover fade, while the actual car remains at frame zero.
   await p.waitForTimeout(450)
   assert.equal(await p.locator('.launch-title b').textContent(),String(number))
   const trace=[]
   const count=5*fps
   const pad=Math.round(1.30*fps)
   for(let f=0;f<count;f++){
    const state=await p.evaluate(ms=>new Promise(done=>{
     window.previewOffset=ms
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const o=document.querySelector('#opening'),w=document.querySelector('.team-wall')
      done({p:+(o?.dataset.assembly||0),state:o?.dataset.state||'',wall:w?.textContent||'',opacity:w?.style.opacity||'',rise:w?.style.translate||''})
     }))
    }),f*1000/fps+.001)
    assert.equal(state.state,'assembling',JSON.stringify({team,f,state}))
    if(trace.length)assert.ok(state.p>=trace.at(-1).p-.001)
    trace.push({frame:f,...state})
    await p.screenshot({path:resolve(dir,String(f).padStart(4,'0')+'.jpg'),type:'jpeg',quality:94,timeout:30000})
    if(f%fps===0)console.log('PREVIEW',team,f,'/',count,state.p)
   }
   await p.evaluate(ms=>new Promise(done=>{window.previewOffset=ms;requestAnimationFrame(()=>requestAnimationFrame(()=>done()))}),5001)
   await p.waitForSelector('#opening[data-state=waiting]',{timeout:20000})
   await p.waitForSelector('#loading',{state:'detached',timeout:20000})
   assert.equal(await p.locator('.launch-title b').textContent(),String(number))
   assert.match((await p.locator('.team-wall').textContent()).toUpperCase(),new RegExp(name,'i'))
   for(let i=0;i<pad;i++){
    await p.screenshot({path:resolve(dir,String(count+i).padStart(4,'0')+'.jpg'),type:'jpeg',quality:94})
   }
   assert.deepEqual(errors,[])
   const late=trace.filter(r=>r.p>.75&&r.p<.98)
   assert.ok(late.length>10)
   assert.ok(Math.max(...late.map(r=>Number(r.opacity)))>.8)
   writeFileSync(resolve(dir,'capture.json'),JSON.stringify({team,number,width,height,fps,frames:count+pad,method:'actual WebGL frames at deterministic fixed clock; not realtime performance capture',trace},null,2))
   const dest=resolve(out,team+number+'.mp4')
   const enc=spawnSync(ff,['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-start_number','0','-i',resolve(dir,'%04d.jpg'),'-i',resolve('assets/intro/assembly-'+soundIDs[team]+'.m4a'),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-r',String(fps),'-fps_mode','cfr','-c:a','aac','-b:a','160k','-af','apad','-t',String((count+pad)/fps),'-movflags','+faststart',dest],{encoding:'utf8'})
   if(enc.error||enc.status!==0)throw new Error(enc.error||enc.stderr)
   console.log('PREVIEW_DONE',team,dest,count+pad,'frames',fps,'fps')
  }finally{await p.close()}
 }
}finally{await browser.close()}
