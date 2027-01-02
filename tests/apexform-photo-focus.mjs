
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge'})
try{
 const p=await browser.newPage({viewport:{width:1440,height:883},reducedMotion:'reduce'})
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 await p.goto(pathToFileURL('dist/index.html').href+'#mcl/lab/photo?lang=en',{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('#loading',{state:'detached',timeout:90000})
 const btn=p.locator('#panel [data-act=light]').first()
 await p.keyboard.press('Tab')
 await btn.focus()
 const focus=await btn.evaluate(e=>({focus:e.matches(':focus-visible'),outline:getComputedStyle(e).outlineColor,shadow:getComputedStyle(e).boxShadow}))
 assert.equal(focus.focus,true);assert.equal(focus.outline,'rgba(0, 0, 0, 0)');assert.ok(focus.shadow.includes('inset')&&focus.shadow.includes('-2px'))
 const b=await p.locator('#viewfinder').boundingBox()
 await p.mouse.click(b.x+b.width*.52,b.y+b.height*.515)
 await p.waitForSelector('#viewfinder i:not([hidden])')
 const reticle=await p.locator('#viewfinder i').evaluate(e=>({width:getComputedStyle(e).width,border:getComputedStyle(e).borderTopWidth,background:getComputedStyle(e).backgroundImage}))
 assert.equal(reticle.width,'24px');assert.equal(reticle.border,'0px');assert.ok(reticle.background.includes('linear-gradient'))
 await p.screenshot({path:'cache/apexform-ui-after/photo-focus.png'})
 console.log('PASS photo reticle is narrow four-arm focus + accessible bottom-rule keyboard focus')
}finally{await browser.close()}

