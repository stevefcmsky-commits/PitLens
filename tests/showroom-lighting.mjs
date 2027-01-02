
import {chromium} from 'playwright-core'
import {mkdirSync,readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const out='cache/showroom-approved'
mkdirSync(out,{recursive:true})
const src=readFileSync('src/main.ts','utf8')+'\nObject.defineProperty(window,"lightingTest",{get(){return s}})'
const js=(await build({stdin:{contents:src,loader:'ts',resolveDir:resolve('src')},
 bundle:true,format:'iife',write:false,minify:true,target:'es2022',define:{__LICENSES__:'""'},
 loader:{'.wav':'binary','.hdr':'binary','.glb':'binary','.woff2':'dataurl','.txt':'text'}})).outputFiles[0].text
const html=readFileSync('dist/index.html','utf8').replace(/<script>[\s\S]*?<\/script>/,'<script src="test.js"></script>')
const executablePath=process.env.PITLENS_CHROMIUM
const b=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}:{channel:'msedge',headless:true})
const errors=[]
async function setup(width,height,mobile=false,reduced='reduce'){
 const p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:reduced})
 p.setDefaultTimeout(100000)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text())){errors.push(m.text());console.log(m.text())}})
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
async function state(p){
 return p.evaluate(()=>{
   const s=window.lightingTest
   const lights=s.scene.children.filter(o=>o.isDirectionalLight).map(l=>({intensity:l.intensity,cast:l.castShadow,auto:l.shadow.autoUpdate,needsUpdate:l.shadow.needsUpdate,map:l.shadow.mapSize.x}))
   return {mode:s.view,team:s.car.team.id,lights,enabled:s.renderer.shadowMap.enabled,env:s.scene.environmentIntensity,exposure:s.renderer.toneMappingExposure,
     floor:s.floor.material.uniforms.showroom.value,rt:s.floor.getRenderTarget().width,carFlags:s.car.meshes.filter(m=>m.castShadow&&m.receiveShadow).length,
     totalMeshes:s.car.meshes.length,background:getComputedStyle(document.querySelector('#horizon')).backgroundImage}
 })
}
function assertShowroom(x,team,width){
 assert.equal(x.team,team);assert.equal(x.mode,'studio');assert.equal(x.enabled,true)
 assert.deepEqual(x.lights.map(l=>l.intensity),[1.54,2.36,.59])
 assert.deepEqual(x.lights.slice(0,2).map(l=>l.cast),[true,true])
 assert.deepEqual(x.lights.slice(0,2).map(l=>l.auto),[false,false])
 assert.equal(x.env,.388);assert.equal(x.exposure,1.077);assert.equal(x.floor,1)
 assert.equal(x.rt,width<700?640:896);assert.equal(x.lights[0].map,width<700?1024:1536)
 assert.equal(x.carFlags,x.totalMeshes)
 assert.match(x.background,/52% 32%/)
}
function assertBase(x,mode){
 assert.equal(x.mode,mode);assert.equal(x.enabled,false);assert.equal(x.lights.length,2)
 assert.equal(x.floor,0);assert.equal(x.rt,640)
 assert.deepEqual(x.lights.map(l=>l.intensity),[1.21,1.95])
 assert.equal(x.env,.365);assert.equal(x.exposure,1.07);assert.equal(x.carFlags,0)
}
async function go(p,hash){
 await p.goto('http://local.pitlens.test/#'+hash,{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#loading',{state:'detached'})
 await p.waitForSelector('body:not(.busy)')
 await p.waitForTimeout(800)
}
try{
 const p=await setup(1536,900)
 await go(p,'fer/studio')
 assertShowroom(await state(p),'fer',1536)
 await p.screenshot({path:out+'/fer-desktop.png'})
 await p.click('.garage [data-car=rbr]')
 await p.waitForSelector('body:not(.busy) [data-car=rbr][aria-pressed=true]')
 await p.waitForTimeout(800)
 assertShowroom(await state(p),'rbr',1536)
 await p.screenshot({path:out+'/rbr-desktop.png'})
 await p.click('nav [data-mode=parts]')
 await p.waitForSelector('body[data-mode=parts]');await p.waitForTimeout(500)
 assertBase(await state(p),'parts')
 await p.click('nav [data-mode=wind]')
 await p.waitForSelector('body[data-mode=wind]');await p.waitForTimeout(500)
 assertBase(await state(p),'wind')
 await p.click('nav [data-mode=studio]')
 await p.waitForSelector('body[data-mode=studio]');await p.waitForTimeout(500)
 assertShowroom(await state(p),'rbr',1536)
 // Camera orbit should preserve cached light passes and renderer caps.
 await p.evaluate(()=>{const s=window.lightingTest;s.rotating=true;s.changed=true})
 await p.waitForTimeout(600)
 const cached=await state(p)
 assertShowroom(cached,'rbr',1536)
 assert.deepEqual(cached.lights.slice(0,2).map(l=>l.needsUpdate),[false,false])
 await p.evaluate(()=>{window.lightingTest.rotating=false})
 await p.close()
 const m=await setup(390,844,true)
 await go(m,'fer/studio')
 assertShowroom(await state(m),'fer',390)
 await m.screenshot({path:out+'/fer-mobile.png'})
 await m.close()
 const t=await setup(1024,768)
 await go(t,'fer/studio?test=tcam&lang=en')
 assertBase(await state(t),'studio')
 await t.close()
 const photo=await setup(1024,768)
 await go(photo,'fer/lab/photo')
 const x=await state(photo)
 assert.equal(x.mode,'lab');assert.equal(x.enabled,false);assert.equal(x.lights.length,2);assert.equal(x.floor,0);assert.equal(x.rt,640)
 await photo.close()
 assert.deepEqual(errors,[])
 console.log('Desktop Ferrari/Red Bull, switching, cached orbit, mobile shadow budget, driving and photo baseline lighting passed.')
}finally{await b.close()}
