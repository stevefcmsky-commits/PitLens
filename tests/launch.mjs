import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',dest='cache/s24/launch']=process.argv.slice(2)
const url=target.startsWith('https:')?new URL(target):pathToFileURL(target)
mkdirSync(dest,{recursive:true})
for(const touch of [false,true]){
 const browser=touch?await webkit.launch():await chromium.launch({channel:'msedge'})
 try{
  const p=await browser.newPage({...touch?devices['iPhone 14 Pro']:{viewport:{width:1440,height:875}},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  const shot=name=>p.screenshot().then(buf=>sharp(buf).resize(touch?393:1080).png().toFile(dest+'/'+name+(touch?'-touch':'')+'.png'))
  await p.goto(url.href+'#wil/studio?test=car',{timeout:80000})
  await p.waitForSelector('#loading',{state:'detached'})
  const launch='[data-rig=launch]'
  const start=()=>touch?p.tap(launch):p.keyboard.press('r')
  const go=()=>touch?p.tap('[data-hold=gas]'):p.keyboard.press('w')
  await start()
  await p.waitForSelector('.start-lights .lit')
  await go()
  assert.equal(await p.innerText(launch+' span'),'抢跑')
  assert.equal(await p.innerText('[data-speed]'),'0')
  await start()
  await p.waitForSelector('.start-lights .lit:nth-child(5)')
  await shot('ready')
  await p.waitForFunction(()=>document.querySelector('.start-lights small').textContent==='起步！')
  await go()
  const result=await p.innerText(launch+' span')
  assert.match(result,/^\d+ ms$/)
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)>0)
  await shot('score')
  await start()
  await start()
  assert.equal(await p.locator('#stand.starting').count(),0)
  assert.deepEqual(errors,[])
  console.log(touch?'WebKit touch':'Edge keyboard','early / clean / cancel passed', result)
 }finally{await browser.close()}
}
