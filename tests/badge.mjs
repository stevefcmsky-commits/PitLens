import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge',dir]=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit',b=mobile?await webkit.launch():await chromium.launch({channel})
try{
 const p=await b.newPage({...mobile?devices['iPhone 14 Pro']:{},reducedMotion:'reduce'})
 const click=s=>mobile?p.tap(s):p.click(s)
 const issues=[]
 p.on('pageerror',e=>issues.push(e.message.slice(0,120)))
 if(dir)mkdirSync(dir,{recursive:true})
 await p.goto(url.href+'#rbr/compare?against=fer&round=japan',{timeout:80000})
 await p.waitForSelector('#loading',{state:'detached'})
 if(url.protocol==='file:')await p.evaluate(()=>{
   const banner=document.createElement('div')
   banner.id='nl-badge-frame';banner.style.cssText='position:fixed;right:0;bottom:0;width:198px;height:64px;background:#183038;z-index:100'
   document.body.append(banner)
 })
 await p.waitForSelector('#nl-badge-frame')
 const sizes=mobile?[[393,659]]:[[1440,860],[820,390],[393,659],[360,740]]
 for(const n of [2,4]){
   if(n===4){
    await p.goto(url.href+'#rbr/compare?against=fer&c=mcl&d=mer')
    await p.waitForSelector('body:not(.busy) .count-4')
   }
   for(const [width,height] of sizes){
     await p.setViewportSize({width,height})
     for(const state of ['normal','tall','closed']){
       if(state==='tall')await click('[data-do=sheet-size]')
       if(state==='closed')await click('[data-do=sheet-toggle]')
       await p.waitForTimeout(260)
       const bad=await p.evaluate(()=>{
        const ad=document.querySelector('#nl-badge-frame').getBoundingClientRect()
        return [...document.querySelectorAll('.sheet-top,.sheet-scroll')].some(node=>{
         const box=node.getBoundingClientRect()
         return !node.hidden&&box.bottom>ad.top+1&&box.right>ad.left+1
        })
       })
       if(dir&&width===393&&state!=='tall')await sharp(await p.screenshot()).resize(393).png().toFile(dir+'/'+state+n+'.png')
       if(bad)issues.push([width,height,state,n])
     }
     await click('[data-do=sheet-toggle]')
     if(await p.getAttribute('[data-do=sheet-size]','aria-pressed')==='true')await click('[data-do=sheet-size]')
   }
 }
 console.log(channel,'badge checks',sizes.length*6)
 assert.deepEqual(issues,[])
}finally{await b.close()}