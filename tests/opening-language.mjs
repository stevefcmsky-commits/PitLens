import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

const dir='cache/language'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--use-angle=d3d11']})
try{
 const p=await browser.newPage({viewport:{width:1500,height:875}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 const url=pathToFileURL(resolve('dist/index.html')).href
 const button=p.locator('#opening [data-lang]')
 const speed=p.locator('.launch-meter b')
 const ready=async()=>{
   await p.waitForSelector('#loading',{state:'detached'})
   await p.waitForSelector('#opening[data-state=waiting]')
 }
 await p.goto(url);await ready()
 assert.equal(await button.textContent(),'EN')
 assert.equal(await p.locator('.launch-title b').textContent(),'44')
 const check=async()=>{
   const metrics=await p.evaluate(()=>{
     const box=sel=>document.querySelector(sel).getBoundingClientRect()
     const speed=document.querySelector('.launch-meter b')
     return [box('.launch-top').left-box('#opening .brand').right,
       box('.launch-meter').left-box('.launch-title').right,
       parseFloat(getComputedStyle(speed).webkitTextStrokeWidth),
       getComputedStyle(speed).color,box('.launch-meter').right<=innerWidth]
   })
   assert.ok(metrics[0]>4&&metrics[1]>4&&metrics[2]>=.65&&metrics[2]<=.93&&metrics[3]==='rgba(0, 0, 0, 0)'&&metrics[4],JSON.stringify([p.viewportSize(),metrics]))
 }
 await check()
 await button.focus();await p.keyboard.press('Space')
 assert.equal(await button.textContent(),'中文')
 assert.equal(await p.locator('.pedal-label').textContent(),'Hold throttle')
 assert.equal(await speed.textContent(),'000')
 await p.click('[data-choose]')
 assert.equal(await p.locator('#grid-heading').textContent(),'Choose your car')
 await p.click('[data-entry=rbr][data-no="6"]')
 await p.waitForSelector('#starting-grid[open]',{state:'detached'})
 assert.equal(await p.locator('.launch-title b').textContent(),'6')
 for(const [width,height] of [[1500,875],[844,390],[390,844],[375,812],[320,640]]){
   await p.setViewportSize({width,height})
   for(const l of ['en','zh-CN']){
     await p.waitForTimeout(180)
     assert.equal(await p.locator('html').getAttribute('lang'),l)
     await check()
     if([1500,390,320].includes(width))await p.screenshot({path:dir+'/'+l+'-'+width+'.png'})
     await button.click()
     assert.equal(await p.locator('.launch-title b').textContent(),'6')
   }
 }
 await p.reload();await ready()
 assert.equal(await p.locator('html').getAttribute('lang'),'en')
 assert.equal(await p.locator('.launch-title b').textContent(),'6')
 await p.setViewportSize({width:1400,height:830})
 await p.keyboard.down('Space')
 await p.waitForFunction(()=>Number(document.querySelector('.launch-meter b').textContent)>15)
 await p.screenshot({path:dir+'/throttle.png'})
 await p.keyboard.up('Space')
 await p.click('#opening [data-skip]')
 assert.equal(await p.locator('[data-do=lang]').textContent(),'中文')
 await p.click('[data-do=lang]')
 assert.equal(await p.locator('html').getAttribute('lang'),'zh-CN')
 await p.click('.reel')
 assert.equal(await button.textContent(),'EN')
 await p.click('[data-choose]')
 assert.equal(await p.locator('#grid-heading').textContent(),'选择赛车')
 assert.equal(await p.locator('[data-entry][aria-pressed=true]').getAttribute('data-no'),'6')
 assert.deepEqual(errors,[])
 console.log('OK: 5 viewports, bilingual grid, Red Bull #6 reload, keyboard toggle, launch and showroom')
}finally{await browser.close()}
