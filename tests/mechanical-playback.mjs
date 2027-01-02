import {chromium} from 'playwright-core'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {piston,outputAngle,gearsFor} from '../src/kinematics.ts'
const out=process.argv[2]??'cache/mechanical-playback'
mkdirSync(out,{recursive:true})
// The existing showroom tests use the same test-only in-memory probe.
// No debug globals or instrumentation enter the published HTML.
const src=readFileSync('src/main.ts','utf8')+'\nObject.defineProperty(window,"mechanicalTest",{get(){return s}})'
const js=(await build({stdin:{contents:src,loader:'ts',resolveDir:resolve('src')},
 bundle:true,format:'iife',write:false,minify:true,target:'es2022',define:{__LICENSES__:'""'},
 loader:{'.wav':'binary','.hdr':'binary','.glb':'binary','.woff2':'dataurl','.txt':'text'}})).outputFiles[0].text
const html=readFileSync('dist/index.html','utf8').replace(/<script>[\s\S]*?<\/script>/,'<script src="test.js"></script>')
const executablePath=process.env.PITLENS_CHROMIUM
const b=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}:{channel:'msedge',headless:true})
const errors=[]
async function setup(mobile=false){
 const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1500,height:940},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
 p.setDefaultTimeout(35000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 await p.route('http://local.pitlens.test/**',r=>{
   const local=new URL(r.request().url()).pathname.slice(1)
   if(!local)return r.fulfill({contentType:'text/html',body:html})
   if(local==='test.js')return r.fulfill({contentType:'application/javascript',body:js})
   if(/^cars\/[a-z]{3}\.js$/.test(local))return r.fulfill({path:resolve('dist',local),contentType:'application/javascript'})
   return r.abort()
 })
 return p
}
async function go(p,part,layer,team='fer',lang='en'){
 await p.goto('http://local.pitlens.test/#'+team+'/parts/'+part+'?solo=1&split=0'+(layer?'&layer='+layer+'&only=1':'')+'&lang='+lang,{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#loading',{state:'detached'})
 await p.waitForFunction(({part,team})=>window.mechanicalTest?.active===part&&window.mechanicalTest.car.team.id===team,{part,team})
}
async function state(p){
 return p.evaluate(()=>{
   const s=window.mechanicalTest,m=s.car.assemblies.pivots
   return {angle:s.angle,rate:s.mechanicalRate,playing:s.driving,part:s.active,team:s.car.team.id,
    crank:m.v6_crank.rotation.x,cam:m.v6_cam00.rotation.x,piston:m.v6_piston0.position.toArray(),
    turbo:m.turbo_rotor.rotation.x,motor:m.electric_rotor.rotation.x,
    gearbox:m.gearbox_drive.rotation.x,gear0:m.gearbox_gear0.rotation.x,
    disc:m.brakes_disc.rotation.z,hub:m.brakes_hub.rotation.z}
 })
}
async function actualRate(p){
 return p.evaluate(()=>new Promise(resolve=>{
   const s=window.mechanicalTest
   const rows=[]
   function frame(t){
    rows.push([t,s.angle])
    if(rows.length<28)requestAnimationFrame(frame)
    else {
     const seconds=rows.slice(1).reduce((sum,r,i)=>sum+Math.min(.05,Math.max(0,(r[0]-rows[i][0])/1000)),0)
     resolve((rows.at(-1)[1]-rows[0][1])/seconds)
    }
   }
   requestAnimationFrame(frame)
 }))
}
const near=(actual,expected,tolerance=1e-6)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' expected '+expected)
const control=(p,r)=>p.locator('input[name=mechanical-rate][value="'+r+'"]')
async function rate(p,r){await control(p,r).check();assert.equal((await state(p)).rate,r)}
const phase=x=>{
 near(x.crank,x.angle);near(x.cam,x.angle/2)
 const expected=piston(0,x.angle)
 near(x.piston[0],expected.x);near(x.piston[1],expected.y);near(x.piston[2],expected.z)
}
try{
 const p=await setup()
 await go(p,'v6','crank')
 assert.equal(await p.locator('input[name=mechanical-rate]').count(),3)
 assert.ok(await control(p,.5).isChecked())
 assert.match(await p.locator('.mechanical-rate-note').innerText(),/not actual vehicle RPM/)
 await p.click('[data-do=drive]')
 const slow=await actualRate(p);near(slow,2.25,.18);phase(await state(p))
 const before=await state(p);await rate(p,1)
 const after=await state(p);assert.ok(after.angle>=before.angle&&after.angle-before.angle<2.5,'switch must not reset phase')
 const normal=await actualRate(p);near(normal,4.5,.30);phase(await state(p))
 await rate(p,2)
 const fast=await actualRate(p);near(fast,9,.5);phase(await state(p))
 await p.click('[data-do=drive]')
 const paused=await state(p);assert.equal(paused.playing,false)
 await p.waitForTimeout(250);assert.equal((await state(p)).angle,paused.angle)
 await rate(p,.5);assert.equal((await state(p)).angle,paused.angle)
 await control(p,.5).focus();await p.keyboard.press('ArrowRight')
 assert.equal((await state(p)).rate,1);assert.ok(await control(p,1).isChecked())
 assert.equal((await state(p)).angle,paused.angle)
 await p.click('[data-do=drive]');near(await actualRate(p),4.5,.30);phase(await state(p))
 await p.click('[data-do=drive]')
 await rate(p,2)
 await p.screenshot({path:out+'/V6-mechanical-rates-desktop.png'})
 console.log('V6 measured rad/s:',slow,normal,fast,'phase, pause/resume and keyboard rate passed')
 for(const [part,layer] of [['turbo','rotor'],['electric','rotor'],['gearbox','driven'],['brakes','disc']]){
  await go(p,part,layer)
  assert.ok(await control(p,2).isChecked(),part+' retains the viewer rate')
  await p.click('[data-do=drive]')
  near(await actualRate(p),9,.55)
  const x=await state(p)
  if(part==='turbo')near(x.turbo,3*x.angle)
  if(part==='electric')near(x.motor,2*x.angle)
  if(part==='gearbox'){near(x.gearbox,x.angle);near(x.gear0,outputAngle(0,x.angle,gearsFor(x.team)))}
  if(part==='brakes'){near(x.disc,x.angle);near(x.hub,x.angle)}
  await p.click('[data-do=drive]')
  const hold=await state(p);await p.waitForTimeout(130);assert.equal((await state(p)).angle,hold.angle)
  console.log(part,'actual 2× mechanism and hold passed')
 }
 await go(p,'battery','modules');assert.equal(await p.locator('input[name=mechanical-rate]').count(),0)
 await p.close()
 const m=await setup(true)
 await go(m,'v6','valve','alp','zh-CN')
 assert.match(await m.locator('.mechanical-playback legend').innerText(),/演示速度/)
 assert.ok(await control(m,.5).isChecked())
 await control(m,2).tap()
 assert.ok(await control(m,2).isChecked());assert.equal((await state(m)).rate,2)
 await m.locator('[data-do=drive]').tap()
 near(await actualRate(m),9,.7);phase(await state(m))
 await m.locator('[data-do=drive]').tap()
 assert.ok(await m.locator('.mechanical-playback').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'mobile controls do not overflow')
 await m.locator('.mechanical-playback').scrollIntoViewIfNeeded()
 await m.screenshot({path:out+'/V6-mechanical-rates-mobile.png'})
 await m.close()
 assert.deepEqual(errors,[])
 console.log('All five animated kits + static exclusion + Chinese mobile control passed.')
}finally{await b.close()}