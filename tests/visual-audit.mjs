import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
const dest='cache/apexform-final-audit'
mkdirSync(dest,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const routes=[['showroom','fer/studio'],['parts','fer/parts/v6?solo=1&split=45'],['wind','fer/wind'],['archive','fer/evo'],['compare','fer/compare/rear-wing?against=rbr'],['telemetry','fer/telemetry?round=china&driver=44&pair=1'],['workshop','fer/lab/setup'],['online','fer/lab/online']]
try{
 for(const [name,opts] of [['desktop',{viewport:{width:1440,height:883}}],['phone',{viewport:{width:393,height:852},isMobile:true,hasTouch:true}]]){
  const p=await browser.newPage({...opts,reducedMotion:'reduce'})
  const errs=[];p.on('pageerror',e=>errs.push(e.message))
  await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  for(const [label,route] of routes){
   const url=pathToFileURL('dist/index.html');url.hash=route+(route.includes('?')?'&':'?')+'lang=en'
   await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
   await p.waitForSelector('#loading',{state:'detached',timeout:90000})
   const expected={showroom:'Showroom',parts:'Components',wind:'Wind tunnel',archive:'Upgrades',compare:'Compare',telemetry:'Telemetry',workshop:'Setup',online:'Online race'}[label]
   await p.waitForFunction(expected=>document.title.endsWith(expected),expected,{timeout:90000})
   await p.waitForTimeout(850)
   const m=await p.evaluate(()=>{const h=document.querySelector('.hero h1,.small-head h2'),s=h&&getComputedStyle(h);return {title:document.title,h:h?.textContent,fill:s?.webkitTextFillColor,stroke:s?.webkitTextStrokeWidth,overflow:[...document.querySelectorAll('#panel,#lab-deck')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+3).map(e=>e.id),bodyOverflow:document.documentElement.scrollWidth>innerWidth+2}})
   console.log(name,label,JSON.stringify(m));assert.equal(m.bodyOverflow,false);assert.deepEqual(m.overflow,[])
   if(['showroom','parts','wind'].includes(label)){assert.equal(m.fill,'rgba(0, 0, 0, 0)');assert.ok(parseFloat(m.stroke)>=1)}
   await p.screenshot({path:dest+'/'+name+'-'+label+'.png'})
   if(name==='phone'&&label==='showroom'){
     const pin=p.locator('#pins .pin[data-part=front-wing]');await pin.waitFor({state:'visible'});
     assert.equal(await pin.locator('span').evaluate(el=>getComputedStyle(el).opacity),'0');
     assert.ok(await pin.getAttribute('aria-label'));
     await pin.tap();await p.waitForFunction(()=>document.title.endsWith('Components'),null,{timeout:90000});
   }
   if(label==='online')assert.equal(await p.locator('.online-time').evaluate(el=>getComputedStyle(el).visibility),'hidden');
  }
  assert.deepEqual(errs,[]);await p.close()
 }
}finally{await browser.close()}
