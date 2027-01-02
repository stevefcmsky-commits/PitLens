
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,readFileSync,statSync,createReadStream} from 'node:fs'
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const executablePath=process.env.PITLENS_CHROMIUM
const b=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}:{channel:'msedge',headless:true})
mkdirSync('cache/intro-film',{recursive:true})
const url=pathToFileURL('dist/index.html').href
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
assert.equal(hash('assets/intro/pitlens-opening.mp4'),hash('dist/intro/pitlens-opening.mp4'))
const errors=[]
async function page(viewport,team='fer',number=44,mobile=false,reduced='no-preference',slow=false,broken=false){
 const p=await b.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:reduced})
 p.on('pageerror',e=>{errors.push(e.message);console.log('Page error:',e.message)})
 p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(({team,number,slow,broken})=>{
  localStorage.setItem('pitlens-audio','off')
  localStorage.setItem('pitlens-garage-v1',JSON.stringify({team,number}))
  // Deliberately slower test playback keeps the actual local media available
  // for keyboard/touch skip paths. Normal playback is tested separately.
  if(slow)new MutationObserver(()=>{
   const v=document.querySelector('#load-film');if(v&&v.playbackRate!==.25)v.playbackRate=.25
  }).observe(document,{childList:true,subtree:true})
  if(broken){const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this.id==='load-film'?Promise.reject(new Error('test autoplay unavailable')):play.call(this)}}
 },{team,number,slow,broken})
 p.setDefaultTimeout(90000)
 return p
}
const go=async p=>p.goto(url,{waitUntil:'domcontentloaded',timeout:150000})
const gone=p=>p.waitForSelector('#loading',{state:'detached',timeout:25000})
const ready=p=>p.waitForFunction(()=>document.querySelector('#loading')?.dataset.resourcesReady==='1',{},{timeout:15000})
try{
 // Deliberately gate the actual car resource on localhost. The approved
 // film is visible before the showroom is ready, and Escape cannot skip
 // the required loading phase.
 const server=createServer((req,res)=>{
  const name=req.url==='/'?'index.html':req.url?.slice(1)
  if(!name||!/^index\.html$|^cars\/[a-z]+\.js$|^intro\/pitlens-opening\.mp4$/.test(name)){res.writeHead(404);res.end();return}
  const file=resolve('dist',name),size=statSync(file).size
  res.setHeader('Content-Type',name.endsWith('.mp4')?'video/mp4':name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript')
  res.setHeader('Accept-Ranges','bytes')
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
  if(range){
   const start=+range[1],end=range[2]?Math.min(+range[2],size-1):size-1
   res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':end-start+1})
   createReadStream(file,{start,end}).pipe(res)
  }else{res.setHeader('Content-Length',size);createReadStream(file).pipe(res)}
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 server.unref()
 const early=await page({width:1280,height:800},'fer',44,false,'no-preference',true)
 let release
 const gate=new Promise(r=>{release=r})
 await early.route('**/cars/fer.js',async route=>{await gate;await route.continue()})
 try{
  await early.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'})
  await early.waitForFunction(()=>{const v=document.querySelector('#load-film');return v&&v.currentTime>.1&&getComputedStyle(v).opacity==='1'},{},{timeout:15000})
  assert.equal(await early.getAttribute('#loading','data-resources-ready'),'0')
  assert.equal(await early.locator('#load-skip').isVisible(),false)
  await early.keyboard.press('Escape')
  assert.equal(await early.locator('#loading').count(),1)
  await early.screenshot({path:'cache/intro-film/00-desktop-actual-film.png'})
  release()
  await gone(early)
  assert.equal(await early.locator('.launch-title b').textContent(),'44')
 }finally{release();await early.close();server.close()}
 const p=await page({width:1280,height:800})
 await go(p)
 await p.waitForFunction(()=>{const v=document.querySelector('#load-film');return v&&v.readyState>=2&&v.currentTime>.1},{},{timeout:15000})
 const meta=await p.locator('#load-film').evaluate(v=>({duration:v.duration,muted:v.muted,fit:getComputedStyle(v).objectFit,src:v.currentSrc}))
 assert.ok(Math.abs(meta.duration-5)<.08,JSON.stringify(meta));assert.equal(meta.muted,true);assert.equal(meta.fit,'contain')
 assert.ok(meta.src.endsWith('/intro/pitlens-opening.mp4'))
 // The source is exactly the approved media; no old robot scene or UI before ready.
 if(await p.getAttribute('#loading','data-resources-ready')==='0'){
  assert.equal(await p.locator('#load-skip').isVisible(),false)
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#loading').count(),1)
 }
 await p.screenshot({path:'cache/intro-film/01-actual-film.png'})
 await gone(p)
 assert.equal(await p.locator('#opening[data-state=waiting]').count(),1)
 assert.equal(await p.locator('.launch-title b').textContent(),'44')
 await p.screenshot({path:'cache/intro-film/02-ferrari-hero.png'})
 await p.keyboard.down('Space');await p.waitForSelector('#opening.charged',{timeout:15000});await p.keyboard.up('Space')
 await p.close()
 const rb=await page({width:1280,height:800},'rbr',6,false,'no-preference',true)
 await go(rb);await ready(rb)
 assert.equal(await rb.locator('#load-film').count(),1)
 await rb.keyboard.down('Space');await rb.waitForTimeout(150);await rb.keyboard.up('Space')
 assert.equal(await rb.locator('#opening[data-state=waiting]').count(),1)
 await rb.keyboard.press('Escape');await gone(rb)
 assert.equal(await rb.locator('.launch-title b').textContent(),'6')
 await rb.screenshot({path:'cache/intro-film/03-redbull-hero.png'})
 await rb.close()
 const m=await page({width:390,height:844},'fer',44,true,'no-preference',true)
 await go(m);await ready(m)
 await m.touchscreen.tap(180,420)
 await m.waitForFunction(()=>document.querySelector('#loading')?.classList.contains('skip-visible'))
 await m.screenshot({path:'cache/intro-film/04-mobile-film.png'})
 await m.locator('#load-skip').click();await gone(m)
 assert.equal(await m.locator('.launch-title b').textContent(),'44')
 await m.screenshot({path:'cache/intro-film/05-mobile-hero.png'})
 await m.close()
 const reduced=await page({width:900,height:650},'fer',44,false,'reduce')
 await go(reduced);await gone(reduced)
 assert.equal(await reduced.locator('#load-film').count(),0)
 assert.equal(await reduced.locator('#opening').count(),0)
 await reduced.close()
 const direct=await page({width:900,height:650})
 await direct.goto(url+'#fer/studio?test=tcam&lang=en',{waitUntil:'domcontentloaded'})
 await gone(direct)
 assert.equal(await direct.locator('#load-film').count(),0)
 assert.equal(await direct.locator('#opening').count(),0)
 assert.equal(await direct.getAttribute('#stage','data-drive-view'),'tcam')
 await direct.close()
 const fallback=await page({width:900,height:650},'fer',44,false,'no-preference',false,true)
 await go(fallback);await gone(fallback)
 assert.equal(await fallback.locator('#opening[data-state=waiting]').count(),1)
 await fallback.close()
 assert.deepEqual(errors,[])
 console.log('Exact five-second media, normal playback, saved car, keyboard and touch skip, launch-key guard, reduced motion, direct link and unavailable-media fallback passed.')
}finally{await b.close()}
