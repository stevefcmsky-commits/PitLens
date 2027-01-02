import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
mkdirSync('cache/camera-tools',{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
 for(const [label,viewport] of [['desktop',{width:1440,height:883}],['phone',{width:393,height:852}]]){
  const p=await browser.newPage({viewport,reducedMotion:'reduce',isMobile:label==='phone',hasTouch:label==='phone'}); const errors=[]; p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  for(const [name,route] of [['showroom','fer/studio'],['parts','fer/parts/v6?solo=1&split=45']]){
   const url=pathToFileURL('dist/index.html');url.hash=route;await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000});await p.waitForSelector('#loading',{state:'detached',timeout:90000});await p.waitForSelector('.tools [data-do=rotate]',{state:'visible'});await p.waitForTimeout(500)
   const tools=p.locator('.tools');const before=await tools.evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),hr:getComputedStyle(el.querySelector('hr')).display,active:el.querySelector('button.on')&&getComputedStyle(el.querySelector('button.on'),'::after').content,background:getComputedStyle(el).backgroundColor})); console.log(label,name,JSON.stringify(before));assert.equal(before.hr,'none');assert.equal(before.background,'rgba(0, 0, 0, 0)')
   assert.ok(before.rect.left>=0&&before.rect.right<=viewport.width)
   await p.screenshot({path:`cache/camera-tools/${label}-${name}.png`})
   const rot=tools.locator('[data-do=rotate]');await rot.click();assert.match(await rot.getAttribute('class'),/\bon\b/);assert.equal(await rot.evaluate(el=>getComputedStyle(el,'::after').content),'none');await rot.click()
   await tools.locator('[data-do=home]').click();assert.deepEqual(errors,[])
  }await p.close()
 }
}finally{await browser.close()}
