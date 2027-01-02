
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync,statSync,createReadStream} from 'node:fs'
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const executablePath=process.env.PITLENS_CHROMIUM
const b=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}:{channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
mkdirSync('cache/intro-grid',{recursive:true})
const url=pathToFileURL(resolve('dist/index.html')).href
const errors=[],results=[]
async function page(viewport,team='fer',number=44,mobile=false,reduced='no-preference',brokenAudio=false){
 const p=await b.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:reduced})
 p.on('pageerror',e=>{errors.push(e.message);console.log('Page error:',e.message)})
 p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(({team,number,brokenAudio})=>{
  localStorage.setItem('pitlens-audio',brokenAudio?'on':'off')
  localStorage.setItem('pitlens-garage-v1',JSON.stringify({team,number}))
  if(brokenAudio){const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this.src?.includes('/intro/assembly-')?Promise.reject(new Error('autoplay unavailable in test')):play.call(this)}}
  window.introTrace=[]
  function tick(t){
   const o=document.querySelector('#opening'),l=document.querySelector('#loading'),w=document.querySelector('.team-wall')
   if(o||l)window.introTrace.push({time:performance.now(),p:o?.dataset.assembly===undefined?-1:+o.dataset.assembly,state:o?.dataset.state||'',ready:l?.dataset.resourcesReady||'',reveal:l?.classList.contains('assembling')||false,
    wall:w?.textContent||'',wallOpacity:w?.style.opacity||'',wallRise:w?.style.translate||''})
   requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
 },{team,number,brokenAudio})
 p.setDefaultTimeout(90000);return p
}
const go=(p,hash='')=>p.goto(url+hash,{waitUntil:'domcontentloaded',timeout:150000})
const gone=p=>p.waitForSelector('#loading',{state:'detached',timeout:45000})
const ready=p=>p.waitForSelector('#loading[data-resources-ready="1"]',{state:'attached',timeout:90000})
const waiting=p=>p.waitForSelector('#opening[data-state="waiting"]',{timeout:90000})
const checkHero=async(p,num,name)=>{
 await waiting(p);await gone(p)
 assert.equal((await p.locator('.launch-title b').textContent()).trim(),String(num))
 assert.match((await p.locator('.team-wall').textContent()).toUpperCase(),new RegExp(name,'i'))
 assert.equal(await p.locator('#opening').getAttribute('inert'),null)
}
function metrics(trace){
 const active=trace.filter(x=>x.reveal&&x.state==='assembling'&&x.p>=0&&x.p<1)
 assert.ok(active.length>10,'no actual assembly frames')
 for(let i=1;i<active.length;i++)assert.ok(active[i].p>=active[i-1].p-.001,'nonmonotone progress')
 const distinct=active.filter((f,i)=>i===0||f.p!==active[i-1].p)
 const gaps=distinct.slice(1).map((f,i)=>f.time-distinct[i].time).sort((a,b)=>a-b)
 const first=distinct[0],end=trace.find(x=>x.state==='waiting'&&x.time>first.time)
 const handoffMs=end?end.time-distinct.at(-1).time:Infinity
 assert.ok(handoffMs<Math.max(220,gaps[Math.floor(gaps.length*.95)]*16),'showroom shader warm-up missed: '+handoffMs)
 const rise=active.filter(x=>x.p>.75&&x.p<.98)
 assert.ok(rise.length>=2,'missing rising name interval')
 const op=rise.map(x=>Number(x.wallOpacity))
 assert.ok(Math.max(...op)>.3&&Math.min(...op)<.85,'team name did not rise with assembly')
 return {elapsedMs:end?end.time-first.time:distinct.at(-1).time-first.time,renderedProgressSamples:distinct.length,
  p50ms:gaps[Math.floor(gaps.length*.5)],p95ms:gaps[Math.floor(gaps.length*.95)],maxGapMs:gaps.at(-1),
  riseSamples:rise.length,handoffMs,wall:first.wall}
}
async function full(viewport,team,number,name,mobile=false,broken=false){
 const p=await page(viewport,team,number,mobile,'no-preference',broken)
 try{
  await go(p);await ready(p);await checkHero(p,number,name)
  const tr=await p.evaluate(()=>window.introTrace)
  const data=metrics(tr);assert.ok(data.elapsedMs>=4900&&data.elapsedMs<20000,JSON.stringify(data))
  writeFileSync('cache/intro-grid/'+team+(broken?'-audio-blocked':'')+'.json',JSON.stringify({data,tr},null,2))
  await p.screenshot({path:'cache/intro-grid/'+team+(broken?'-audio-blocked':'')+'-hero.png'})
  results.push({team,number,viewport,mobile,brokenAudio:broken,...data})
  console.log(team,data)
 }finally{await p.close()}
}
try{
 // Gate the required car asset, so Escape before readiness is actually tested.
 const server=createServer((req,res)=>{
  const name=req.url==='/'?'index.html':req.url?.split('?')[0].slice(1)
  if(!name||!/^index\.html$|^cars\/[a-z]+\.js$|^intro\/assembly\.m4a$/.test(name)){res.writeHead(404);res.end();return}
  const file=resolve('dist',name),size=statSync(file).size
  res.setHeader('Content-Type',name.endsWith('.m4a')?'audio/mp4':name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript')
  res.setHeader('Content-Length',size);createReadStream(file).pipe(res)
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r));server.unref()
 const early=await page({width:1280,height:720},'fer',44)
 let release;const gate=new Promise(r=>{release=r})
 await early.route('**/cars/fer.js',async route=>{await gate;await route.continue()})
 try{
  await early.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'})
  await early.waitForSelector('#loading[data-resources-ready="0"]',{state:'attached'})
  assert.equal(await early.locator('#load-skip').isVisible(),false)
  await early.keyboard.press('Escape')
  assert.equal(await early.locator('#loading').count(),1)
  assert.equal(await early.locator('#opening').count(),0)
  release()
  await ready(early)
  await early.keyboard.press('Escape')
  await checkHero(early,44,'FERRARI')
  console.log('Escape blocked before assets, accepted immediately after ready')
 }finally{release();await early.close();server.close()}
 await full({width:1280,height:720},'fer',44,'FERRARI')
 await full({width:1280,height:720},'rbr',6,'RED BULL')
 await full({width:390,height:844},'alp',10,'ALPINE',true)
 await full({width:844,height:390},'haa',31,'HAAS',true)
 // Guard throttle and accessible mobile skip during actual live assembly.
 const rb=await page({width:1280,height:720},'rbr',6)
 try{
  await go(rb);await ready(rb)
  await rb.keyboard.down('Space');await rb.waitForTimeout(100);await rb.keyboard.up('Space')
  assert.notEqual(await rb.locator('#opening').getAttribute('data-state'),'running')
  await rb.keyboard.press('Escape');await checkHero(rb,6,'RED BULL')
 }finally{await rb.close()}
 const m=await page({width:390,height:844},'alp',10,true)
 try{
  await go(m);await ready(m)
  await m.touchscreen.tap(180,420)
  await m.waitForFunction(()=>document.querySelector('#loading')?.classList.contains('skip-visible'))
  await m.locator('#load-skip').click()
  await checkHero(m,10,'ALPINE')
 }finally{await m.close()}
 const reduced=await page({width:900,height:650},'fer',44,false,'reduce')
 try{await go(reduced);await gone(reduced);assert.equal(await reduced.locator('#opening').count(),0)}finally{await reduced.close()}
 const direct=await page({width:900,height:650},'fer',44)
 try{await go(direct,'#fer/studio?test=tcam&lang=en');await gone(direct);assert.equal(await direct.locator('#opening').count(),0);assert.equal(await direct.getAttribute('#stage','data-drive-view'),'tcam')}finally{await direct.close()}
 await full({width:900,height:650},'fer',44,'FERRARI',false,true)
 assert.deepEqual(errors,[])
 writeFileSync('cache/intro-grid/browser-results.json',JSON.stringify({results,errors},null,2))
 console.log('Selected-car live opening, normal playback, rising name, early/ready Escape, throttle guard, mobile skip, reduced motion, direct link and audio-blocked fallback passed.')
}finally{await b.close()}
