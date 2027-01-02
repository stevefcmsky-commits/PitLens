import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {componentCatalogue} from '../src/component-catalogue.ts'
const [target='dist/index.html',out='cache/component-catalogue-check']=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const base=pathToFileURL(resolve(target)).href
const b=await chromium.launch({channel:'msedge'})
try{
 const errors=[]
 const page=async options=>{
  const p=await b.newPage({...options,reducedMotion:'reduce'})
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  await p.route(/^https?:/,r=>r.abort())
  return p
 }
 const d=await page({viewport:{width:1440,height:883}})
 await d.goto(base+'#fer/lab/build?built=0.1&lang=en&driver=44',{waitUntil:'domcontentloaded'})
 await d.waitForSelector('.assembly-inspector');await d.waitForTimeout(350)
 const before=await d.locator('.component-description').getAttribute('data-component-key')
 const box=await d.locator('#overlay').boundingBox()
 let picked
 for(const [x,y] of [[.48,.50],[.44,.54],[.37,.54],[.45,.61],[.69,.36],[.70,.33],[.71,.41]]){
  await d.mouse.click(box.x+x*box.width,box.y+y*box.height)
  const key=await d.locator('.component-description').getAttribute('data-component-key')
  if(key!==before){picked=key;break}
 }
 assert.ok(picked,'actual mesh click must inspect one of the distinct displayed components')
 const info=componentCatalogue('fer').find(e=>e.key===picked)
 assert.ok(info)
 assert.equal(await d.locator('.component-description [data-component-title]').innerText(),info.name[1])
 assert.equal(await d.locator('.component-description [data-component-note]').innerText(),info.note[1])
 assert.equal(await d.locator('.build-list [data-value="2"]').getAttribute('aria-pressed'),'true')
 assert.equal(await d.locator('#lab-deck [data-act=fit]').innerText(),'Fit part','clicking component must not initiate fitting')
 await d.screenshot({path:resolve(out,'Desktop-mesh-selected.png')})
 await d.close()
 const m=await page({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true})
 await m.goto(base+'#alp/lab/build?built=0.1&driver=43',{waitUntil:'domcontentloaded'})
 await m.waitForSelector('.assembly-inspector')
 await m.selectOption('[data-dial=component-step]','7')
 await m.selectOption('[data-dial=component-info]','sidepods/reservoir')
 const part=m.locator('.component-description')
 await part.scrollIntoViewIfNeeded()
 const infoMobile=componentCatalogue('alp').find(e=>e.key==='sidepods/reservoir')
 assert.equal(await part.getAttribute('data-component-key'),infoMobile.key)
 assert.equal(await part.locator('[data-component-title]').innerText(),infoMobile.name[0])
 assert.equal(await part.locator('[data-component-note]').innerText(),infoMobile.note[0])
 assert.ok(await m.locator('#panel').evaluate(el=>el.scrollWidth<=el.clientWidth+2),'mobile catalogue width')
 await m.screenshot({path:resolve(out,'Mobile-component-card.png')})
 await m.click('[data-act=open-component]')
 await m.waitForSelector('[data-layer=reservoir][aria-pressed=true]')
 assert.equal(await m.locator('[data-component-key="sidepods/reservoir"] [data-component-note]').innerText(),infoMobile.note[0])
 await m.close()
 assert.deepEqual(errors,[])
 console.log('Actual visible-mesh selection',picked,'and 390px mobile Chinese catalogue + exact isolate navigation passed')
}finally{await b.close()}