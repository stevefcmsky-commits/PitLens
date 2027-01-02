import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
const dest=process.argv[2]||'cache/design-polish'
const variant=process.argv[3]||'after'
const lang=process.argv[4]||'en'
mkdirSync(dest,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const cases=[['showroom','fer/studio'],['components','fer/parts/v6'],['wind','fer/wind'],['workshop','fer/lab/setup']]
try{
 for(const [device,options] of [['desktop',{viewport:{width:1440,height:900}}],['mobile',{viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1}]]){
  const p=await browser.newPage({...options,reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  for(const [name,hash] of cases){
   const url=pathToFileURL('dist/index.html');url.hash=hash+'?lang='+lang
   await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
   await p.waitForSelector('#loading',{state:'detached',timeout:80000})
   await p.waitForSelector('body:not(.busy)')
   await p.waitForTimeout(700)
   await p.screenshot({path:`${dest}/${variant}-${device}-${name}.png`})
   const info=await p.evaluate(()=>({mode:document.body.dataset.mode,scroll:[...document.querySelectorAll('#panel,#lab-deck')].filter(el=>el.scrollWidth>el.clientWidth+3).map(el=>[el.id,el.scrollWidth,el.clientWidth])}))
   console.log(device,name,JSON.stringify(info))
   assert.equal(info.mode,name==='showroom'?'studio':name==='components'?'parts':name==='workshop'?'lab':'wind')
   assert.deepEqual(info.scroll,[])
   if(name==='components'){await p.locator('[data-do=solo]').click();const button=p.locator('.inspection [data-layer]').last();await button.click();await button.waitFor({state:'visible'});assert.equal(await button.getAttribute('aria-pressed'),'true')}
   if(name==='wind'){const slider=p.locator('#speed');await slider.evaluate(el=>{el.value='120';el.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForFunction(()=>Number(document.querySelector('#pressure')?.textContent)>0)}
  }
  assert.deepEqual(errors,[]);await p.close()
 }
}finally{await browser.close()}
