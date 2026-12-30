import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {seasonNumbers} from '../src/teams.ts'
const [target='dist/index.html',channel='msedge',dir,quick]=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel})
try{
 const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1560,height:920}},reducedMotion:'reduce'})
 p.setDefaultTimeout(30000)
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message.slice(0,160));errors.push(e.message.slice(0,160))})
 if(dir)mkdirSync(dir,{recursive:true})
 const click=s=>mobile?p.tap(s):p.click(s)
 const snap=async name=>{if(dir)await sharp(await p.screenshot()).resize(mobile?393:1100).png().toFile(dir+'/'+name+'.png')}
 await p.goto(url.href+'#rbr/telemetry?round=china&driver=6&pair=1&t=18',{timeout:75000})
 await p.waitForSelector('#loading',{state:'detached'})
 assert.equal(await p.inputValue('#round'),'china')
 await p.waitForSelector('[data-driver="6"][aria-pressed=true]')
 await snap('china')
 await click('#radio')
 if(await p.evaluate(()=>!!window.AudioContext)){
  await p.waitForSelector('[data-do=sound].on')
  await click('[data-do=sound]')
 }
 await click('[data-driver="3"]')
 await click('#play')
 await p.selectOption('#round','italy')
 assert.equal(await p.inputValue('#timeline'),'0')
 assert.match(await p.innerText('.lineup-note'),/劳森替补哈加尔/)
 await click('[data-driver="30"]')
 await click('[data-split="2"]')
 await click('nav [data-mode=studio]')
 await p.waitForSelector('.driver')
 assert.equal(await p.textContent('.driver strong'),'3')
 await click('.driver-swap')
 assert.equal(await p.textContent('.driver strong'),'6')
 assert.match(await p.innerText('.driver'),/HADJAR/i)
 await p.goto(url.href+'#vca/telemetry?round=netherlands&driver=22')
 await p.waitForSelector('[data-driver="22"][aria-pressed=true]')
 assert.match(await p.innerText('.lineup-note'),/角田裕毅替补劳森/)
 await click('nav [data-mode=studio]')
 await p.waitForSelector('.driver')
 await click('.driver-swap')
 assert.equal(await p.textContent('.driver strong'),'30')
 assert.match(await p.innerText('.driver'),/LAWSON/i)
 await p.goto(url.href+'#rbr/telemetry?round=italy&driver=30&pair=1')
 await p.waitForSelector('[data-driver="30"][aria-pressed=true]')
 await p.selectOption('#round','japan')
 assert.equal(await p.locator('[data-driver="30"]').count(),0)
 await click('[data-driver="6"]')
 await click('[data-split="1"]')
 await click('[data-do=share]')
 const share=await p.inputValue('#share-url')
 for(const key of ['round=japan','driver=6','pair=1','t='])assert.ok(share.includes(key))
 await click('[data-do=dismiss]')
 await click('nav [data-mode=compare]')
 await p.waitForSelector('table')
 assert.ok((await p.innerText('thead')).includes('铃鹿'))
 await snap('compare')
 await click('[data-switch=rbr]')
 await p.goto(url.href+'#rbr/studio?view=top')
 await p.waitForSelector('.driver')
 if(await p.locator('#pins:not([hidden])').count())await click('[data-do=markers]')
 for(const id of quick?['rbr','vca','wil']:Object.keys(seasonNumbers)){
  await p.goto(url.href+'#'+id+'/studio?view=top')
  await p.waitForSelector('body:not(.busy) .driver [data-switch='+id+']')
  const number=async()=>Number(await p.textContent('.driver strong'))
  const old=await number(),next=seasonNumbers[id][1]
  assert.equal(old,seasonNumbers[id][0])
  const frame=async key=>{
   await p.waitForTimeout(590)
   const view=await p.locator('#viewer').boundingBox()
   const data=await p.screenshot({clip:{...view,y:view.y+.25*view.height,height:.5*view.height}})
   if(dir)await sharp(data).resize(mobile?400:1300).png().toFile(dir+'/'+id+key+'.png')
   return data
  }
  const before=await frame('a')
  await click('.driver-swap')
  assert.equal(await number(),next)
  const after=await frame('b')
  assert.ok(!after.equals(before),id+' car unchanged')
  await click('.driver-swap')
  assert.equal(await number(),old)
  console.log(channel,id,old,next)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
