import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',channel='msedge',dest='cache/s24/test',ids='wil,vca']=process.argv.slice(2)
const url=target.startsWith('https:')?new URL(target):pathToFileURL(target)
const mobile=channel==='webkit'
mkdirSync(dest,{recursive:true})
const b=mobile?await webkit.launch():await chromium.launch({channel})
try{
 const p=await b.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1450,height:890}},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(45000)
 const click=s=>mobile?p.tap(s):p.click(s)
 const shot=async name=>{await p.waitForTimeout(460);await sharp(await p.screenshot()).resize(mobile?393:1050).png().toFile(dest+'/'+name+'.png')}
 const speed=async()=>Number(await p.innerText('[data-speed]'))
 const test=async id=>{
   await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
   await p.waitForSelector('#stand')
   await p.keyboard.down('w')
   await p.waitForFunction(()=>+document.querySelector('[data-speed]').innerText>18)
   await p.keyboard.down('a')
   await shot(id+'turn')
   await p.keyboard.up('a')
   await click('[data-rig=wheel]')
   await p.waitForFunction(()=>+document.querySelector('[data-gear]').innerText>1)
   await shot(id+'wheel')
   await p.keyboard.up('w')
   await click('[data-step="1"]')
   assert.equal(await p.locator('[data-rig=auto]').getAttribute('aria-pressed'),'false')
   await p.keyboard.down('s')
   await p.waitForFunction(()=>document.querySelector('[data-speed]').textContent==='0')
   await p.keyboard.up('s')
   assert.equal(await speed(),0)
   await click('[data-rig=wing]')
   assert.equal(await p.locator('[data-rig=wing]').getAttribute('aria-pressed'),'true')
   await click('[data-rig=wheel]')
   await click('[data-rig=auto]')
   assert.deepEqual(errors,[])
   console.log(id,'passed')
 }
 const list=ids.split(',')
 await p.goto(url.href+'#'+list[0]+'/studio',{timeout:70000})
 await p.waitForSelector('#loading',{state:'detached'})
 await shot('entry')
 await click('[data-do=test]')
 await shot('start')
 await test(list[0])
 for(const id of list.slice(1)){
  await click('[data-car='+id+']')
  await test(id)
 }
 await click('[data-do=end-test]')
 assert.equal(await p.locator('#stand').count(),0)
 await p.goto(url.href+'#wil/studio?test=wheel')
 await p.waitForSelector('#stand')
 await shot('linked')
 await click('nav [data-mode=parts]')
 await p.waitForSelector('[data-do=engine]')
 assert.equal(await p.locator('#stand').count(),0)
 assert.deepEqual(errors,[])
}finally{await b.close()}