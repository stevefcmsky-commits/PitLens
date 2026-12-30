import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const [target='dist/index.html',dir='cache/s25/fleet',subset='wil,vca,haa,alp,rbr,fer,mcl,amr,mer,aud,cad']=process.argv.slice(2)
const url=target.startsWith('https:')?new URL(target):pathToFileURL(target)
const b=await chromium.launch({channel:'msedge'})
mkdirSync(dir,{recursive:true})
try{
 const p=await b.newPage({viewport:{width:1360,height:850},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message.slice(0,120));errors.push(e.message)})
 const shot=async n=>{await p.waitForTimeout(410);const clip=await p.locator('#overlay').boundingBox();await sharp(await p.screenshot({clip})).resize(870).png().toFile(dir+'/'+n+'.png')}
 let i=0
 for(const id of subset.split(',')){
  await p.goto(url.href+'#'+id+'/parts/brakes?solo=1&layer=hub&only=1',{timeout:78000})
  await p.waitForSelector('#loading',{state:'detached'})
  await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
  await p.waitForSelector('[data-layer=hub][aria-pressed=true]')
  await shot(id+'hub')
  const detail=await p.innerText('.inspection')
  console.log(id,detail.match(/\d+ mm（[^）]+）/)?.[0]??'missing mount')
  await p.click('#panel [data-do=pit]')
  const colour=['soft','medium','hard'][i++%3]
  await p.click('[data-tyre='+colour+']')
  await p.click('[data-stop=auto]')
  await p.waitForSelector('#pit [data-stop=leave]')
  await p.click('#pit [data-stop=leave]')
  await p.click('[data-do=end-test]')
  await shot(id+'fit')
  await p.click('[data-do=test]')
  await p.click('[data-rig=seat]')
  await shot(id+'drive')
  await p.click('[data-do=end-test]')
  assert.deepEqual(errors,[])
 }
}finally{await b.close()}
