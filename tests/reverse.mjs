import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',headless:true})
const dest='cache/reverse-review'
mkdirSync(dest,{recursive:true})
const origin=pathToFileURL('dist/index.html')
const errors=[]
async function setup(viewport,mobile,hash){
 const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 const url=new URL(origin.href);url.hash=hash
 await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
 await page.waitForSelector('#loading',{state:'detached',timeout:60000})
 await page.waitForSelector('body:not(.busy)',{timeout:60000})
 return page
}
const gear=p=>p.locator('[data-gear]').textContent()
const waitFor=(p,expression)=>p.waitForFunction(expression,undefined,{timeout:30000})
try{
 const p=await setup({width:1440,height:900},false,'fer/studio?test=tcam&course=pad&lang=en')
 await p.waitForSelector('#stand')
 await p.keyboard.down('w');await waitFor(p,()=>+document.querySelector('[data-speed]').textContent>=50)
 await p.keyboard.up('w')
 await p.keyboard.down('s');await p.waitForTimeout(120)
 assert.notEqual(await gear(p),'R')
 await waitFor(p,()=>document.querySelector('[data-gear]').textContent==='R')
 await waitFor(p,()=>+document.querySelector('[data-speed]').textContent>=7)
 await p.screenshot({path:dest+'/desktop-reverse.png'})
 await p.keyboard.down('a');await p.waitForTimeout(500);await p.keyboard.up('a')
 await p.keyboard.up('s');await p.keyboard.down('w');await waitFor(p,()=>+document.querySelector('[data-gear]').textContent===1&&+document.querySelector('[data-speed]').textContent>=13)
 await p.keyboard.up('w')
 await p.keyboard.down('Space');await waitFor(p,()=>document.querySelector('[data-speed]').textContent==='0');await p.waitForTimeout(650)
 assert.notEqual(await gear(p),'R');assert.equal(await p.locator('[data-speed]').textContent(),'0')
 await p.keyboard.up('Space');await p.keyboard.down('s');await waitFor(p,()=>document.querySelector('[data-gear]').textContent==='R'&&+document.querySelector('[data-speed]').textContent>3)
 await p.keyboard.up('s');await waitFor(p,()=>document.querySelector('[data-gear]').textContent==='1'&&document.querySelector('[data-speed]').textContent==='0')
 console.log('Keyboard: W acceleration, S brake and reverse, W forward, Space brake only, release-to-stop')
 await p.keyboard.down('s');await waitFor(p,()=>document.querySelector('[data-gear]').textContent==='R'&&+document.querySelector('[data-speed]').textContent>5)
 await p.keyboard.press('f');await p.keyboard.up('s')
 await p.waitForSelector('#moment-gear')
 assert.match(await p.locator('#moment-gear').textContent(),/R/)
 console.log('Freeze preserves reverse capture')
 await p.close()
 const m=await setup({width:390,height:844},true,'alp/studio?test=car&course=pad&lang=zh')
 await m.waitForSelector('#stand')
 const pedal=m.locator('[data-hold=brake]'),r=await pedal.boundingBox(),cdp=await m.context().newCDPSession(m)
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]})
 await waitFor(m,()=>document.querySelector('[data-gear]').textContent==='R'&&+document.querySelector('[data-speed]').textContent>=5)
 await m.screenshot({path:dest+'/mobile-reverse.png'})
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await waitFor(m,()=>document.querySelector('[data-gear]').textContent==='1'&&document.querySelector('[data-speed]').textContent==='0')
 await m.close()
 console.log('Touch: long held pedal selects R, release stops and exits R')
 const crew=await setup({width:1440,height:900},false,'wil/lab/phone?lang=en')
 await crew.waitForSelector('#crew-rpm')
 await crew.keyboard.down('s');await waitFor(crew,()=>document.querySelector('#crew-rpm').textContent.startsWith('R')&&+document.querySelector('#crew-speed').textContent>3)
 await crew.keyboard.up('s');await waitFor(crew,()=>document.querySelector('#crew-rpm').textContent.startsWith('G1')&&document.querySelector('#crew-speed').textContent==='0')
 console.log('Collaborative driver local key: reverse gear and recovery')
 await crew.close()
 assert.deepEqual(errors,[])
}finally{await browser.close()}
