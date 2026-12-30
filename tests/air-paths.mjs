import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge',dir,subset='wil,haa,alp,vca,rbr,fer,mer,amr,cad,aud,mcl']=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel})
try{
 const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1500,height:926}},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message.slice(0,140));errors.push(e.message)})
 if(dir)mkdirSync(dir,{recursive:true})
 async function capture(id,path,layer,tag){
   await p.goto(url.href+'#'+id+'/parts/'+path,{timeout:70000})
   await p.waitForSelector('#loading',{state:'detached'})
   await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
   await p.waitForSelector('[data-layer="'+layer+'"][aria-pressed=true]')
   assert.ok(await p.locator('.inspection').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await p.waitForTimeout(850)
   const clip=await p.locator('#overlay').boundingBox()
   const b=await p.screenshot({clip})
   const stats=await sharp(b).resize(240).extract({left:60,top:Math.max(0,Math.round(120*clip.height/clip.width)-33),width:120,height:66}).png().toBuffer()
   assert.ok((await sharp(stats).stats()).channels[0].stdev>3,id+' '+tag+' blank')
   if(dir)await sharp(b).resize(mobile?393:730).png().toFile(dir+'/'+id+tag+'.png')
 }
 for(const id of subset.split(',')){
   await capture(id,'sidepods?solo=1&split=95','','side')
   await capture(id,'engine-cover?solo=1&layer=inlet&only=1','inlet','air')
   if(id==='alp'||id==='haa'){
     await capture(id,'engine-cover?solo=1&layer=divider&only=1','divider','divider')
     await capture(id,'sidepods?solo=1&layer=core&only=1','core','core')
   }
   const fitted=['amr','rbr','cad','fer','mer'].includes(id)
   if(fitted)await capture(id,'v6?solo=1&layer=cooler&only=1','cooler','cool')
   else await capture(id,'gearbox?solo=1&split=85','','gear')
   console.log(id,'passed')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}