import {chromium} from 'playwright-core'
import {mkdirSync,readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const out='cache/showroom-drive';mkdirSync(out,{recursive:true})
const src=readFileSync('src/main.ts','utf8')+'\nObject.defineProperty(window,"studioTest",{get(){return s}})'
const loader={'.wav':'binary','.hdr':'binary','.glb':'binary','.woff2':'dataurl','.txt':'text'}
const js=(await build({stdin:{contents:src,loader:'ts',resolveDir:resolve('src')},bundle:true,format:'iife',write:false,minify:true,target:'es2022',define:{__LICENSES__:'""'},loader})).outputFiles[0].text
const css=(await build({entryPoints:['src/main.css'],bundle:true,write:false,minify:true,loader})).outputFiles[0].text
const html=readFileSync('src/index.html','utf8').replace('/*STYLE*/',()=>css).replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script'))
const assets=process.env.PITLENS_TEST_ASSETS??resolve('dist')
const b=await chromium.launch({channel:'msedge',headless:true})
const errors=[]
async function setup(width,height,mobile=false,reducedMotion='no-preference'){
 const p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion})
 p.setDefaultTimeout(120000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 await p.route('http://local.pitlens.test/**',r=>{
   const local=new URL(r.request().url()).pathname.slice(1)
   if(!local)return r.fulfill({contentType:'text/html',body:html})
   if(/^cars\/[a-z]{3}\.js$/.test(local))return r.fulfill({path:resolve(assets,local),contentType:'application/javascript'})
   return r.abort()
 })
 await p.goto('http://local.pitlens.test/#fer/studio?lang=en',{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#loading',{state:'detached'})
 await p.waitForSelector('body:not(.busy)')
 await p.evaluate(()=>{
   const s=window.studioTest,d=s.draw.bind(s)
   window.samples=[]
   s.draw=()=>{
     d()
     if(s.swap?.ready&&s.swap.start>=0)window.samples.push({old:s.car.team.id,next:s.swap.next.team.id,x:s.car.root.position.x,y:s.swap.next.root.position.x,spin:s.swap.next.wheels[0].spin.rotation.z,w:s.canvas.width,h:s.canvas.height,time:performance.now()})
   }
 })
 return p
}
try{
 const p=await setup(1280,800)
 await p.screenshot({path:out+'/desktop-before.png'})
 await p.locator('.garage [data-car=mcl]').click()
 await p.waitForSelector('#stage.showroom-swap')
 await p.screenshot({path:out+'/desktop-moving.png'})
 await p.waitForSelector('body:not(.busy) [data-car=mcl][aria-pressed=true]')
 const info=await p.evaluate(()=>({samples:window.samples,team:window.studioTest.car.team.id,x:window.studioTest.car.root.position.x}))
 console.log('Desktop:',info.samples.length,'moving frames; final',info.team)
 assert.equal(info.team,'mcl');assert.equal(info.x,0);assert(info.samples.length>=2)
 assert(info.samples.every((v,i,arr)=>i===0||v.x<=arr[i-1].x+.0001&&v.y<=arr[i-1].y+.0001))
 assert(info.samples.every(v=>Math.abs(v.y-v.x-(info.samples[0].y-info.samples[0].x))<.0001))
 assert(info.samples.every(v=>v.w===info.samples[0].w&&v.h===info.samples[0].h))
 await p.screenshot({path:out+'/desktop-final.png'})
 // Rapid clicks while moving must queue only the last selection, with no
 // mid-animation cancellation that could snap a model back to the center.
 await p.locator('.garage [data-car=rbr]').click()
 await p.waitForSelector('#stage.showroom-swap')
 await p.evaluate(()=>{
   document.querySelector('.garage [data-car=mer]').click()
   document.querySelector('.garage [data-car=fer]').click()
 })
 await p.waitForSelector('body:not(.busy) [data-car=fer][aria-pressed=true]')
 assert.equal(await p.evaluate(()=>window.studioTest.car.root.position.x),0)
 await p.close()
 const m=await setup(390,844,true)
 await m.locator('.garage [data-car=rbr]').click()
 await m.waitForSelector('body:not(.busy) [data-car=rbr][aria-pressed=true]')
 const ms=await m.evaluate(()=>({samples:window.samples,team:window.studioTest.car.team.id,x:window.studioTest.car.root.position.x}))
 console.log('Mobile:',ms.samples.length,'moving frames; final',ms.team)
 assert.equal(ms.team,'rbr');assert.equal(ms.x,0)
 await m.screenshot({path:out+'/mobile-final.png'})
 await m.close()
 const r=await setup(1024,768,false,'reduce')
 await r.locator('.garage [data-car=mcl]').click()
 await r.waitForSelector('body:not(.busy) [data-car=mcl][aria-pressed=true]')
 assert.equal(await r.evaluate(()=>window.samples.length),0)
 await r.close()
 assert.deepEqual(errors,[])
}finally{await b.close()}
