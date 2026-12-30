import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {teams} from '../src/teams.ts'
const [target='dist/index.html',channel='msedge',dir,subset]=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel})
try{
 const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1460,height:920}},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,145))})
 if(dir)mkdirSync(dir,{recursive:true})
 for(const {id} of teams){
   if(subset&&!subset.split(',').includes(id))continue
   async function capture(tag,layer=''){
     await p.waitForSelector('[data-layer="'+layer+'"][aria-pressed=true]')
     assert.ok(await p.locator('.inspection').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
     await p.waitForTimeout(810)
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
     const clip=await p.locator('#overlay').boundingBox()
     const b=await p.screenshot({clip})
     const stats=await sharp(b).resize(240).extract({left:68,top:Math.max(0,Math.round(120*clip.height/clip.width)-30),width:104,height:60}).png().toBuffer()
     if(dir)await sharp(b).resize(mobile?393:760).png().toFile(dir+'/'+id+tag+'.png')
     assert.ok((await sharp(stats).stats()).channels[0].stdev>3,id+' '+tag+' blank')
     if(!mobile&&tag==='split'){
       // The next car after an isolated rack must fit, not retain 30x zoom.
       const {data,info}=await sharp(b).resize(320).greyscale().raw().toBuffer({resolveWithObject:true})
       let bright=0
       for(let y=info.height*.18|0;y<info.height*.82;y++)for(let x=56;x<264;x++)if(data[y*320+x]>74)bright++
       assert.ok(bright>5&&bright<2650,id+' assembly framing '+bright)
     }
   }
   const open=async path=>{
     await p.goto(url.href+'#'+id+'/parts/'+path,{timeout:70000})
     await p.waitForSelector('#loading',{state:'detached'})
     await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
   }
   await open('front-suspension?solo=1&split=100')
   await capture('split')
   assert.equal(await p.locator('[data-layer]').count(),7)
   await p.locator('[data-do=spread]').click()
   await capture('closed')
   for(const layer of ['rocker','damper','rack']){
     await p.locator('[data-layer='+layer+']').click()
     const only=p.locator('[data-do=only]')
     if(await only.getAttribute('aria-pressed')!=='true')await only.click()
     await capture(layer,layer)
   }
   if(id==='alp'||id==='mcl'){
     const [part,layer]=id==='alp'?['sidepods','reservoir']:['engine-cover','auxiliary']
     await open(part+'?solo=1&only=1&layer='+layer)
     await capture(layer,layer)
   }
   console.log(id,'passed')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
