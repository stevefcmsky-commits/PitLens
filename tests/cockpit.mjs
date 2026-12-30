import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge',dir,subset]=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel})
try{
 const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1560,height:935}},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message.slice(0,150));errors.push(e.message)})
 if(dir)mkdirSync(dir,{recursive:true})
 const click=s=>mobile?p.tap(s):p.click(s)
 const shot=async name=>{
  await p.waitForTimeout(800)
  const clip=await p.locator('#overlay').boundingBox()
  const buffer=await p.screenshot({clip})
  const stats=await sharp(buffer).resize(240).extract({left:80,top:Math.round(120*clip.height/clip.width)-24,width:80,height:48}).stats()
  assert.ok(stats.channels[0].stdev>4,name+' blank')
  if(dir)await sharp(buffer).resize(mobile?393:640).png().toFile(dir+'/'+name+'.png')
 }
 for(const id of (subset||'rbr,wil,mcl,alp,amr,cad,vca,fer,mer,haa,aud').split(',')){
  await p.goto(url.href+'#'+id+'/parts/cockpit?solo=1&layer=wheel&only=1',{timeout:65000})
  await p.waitForSelector('#loading',{state:'detached'})
  await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
  await p.waitForSelector('[data-layer=wheel][aria-pressed=true]')
  await shot(id)
  if(id==='rbr'||id==='alp'||id==='haa'){
   for(const k of ['display','tub','belts']){
    await click('[data-layer='+k+']');await shot(id+k)
   }
   await click('[data-do=only]');await click('[data-layer=""]');await click('[data-do=spread]')
   await shot(id+'split')
  }
  console.log(id,'passed')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}