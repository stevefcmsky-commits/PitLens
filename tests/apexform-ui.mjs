
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
const [folder='cache/apexform-ui',mode='after']=process.argv.slice(2)
mkdirSync(folder,{recursive:true})
const browser=await chromium.launch({channel:'msedge'})
const report=[]
const errors=[]
const scenarios=[
 ['photo-zh','mcl/lab/photo?lang=zh', '#viewfinder', '[data-act=light][data-value=dusk]'],
 ['photo-en','mcl/lab/photo?lang=en','#viewfinder','[data-act=light][data-value=dusk]'],
 ['parts','fer/parts/rear-wing?lang=en&solo=1&split=90','.description','[data-do=solo]'],
 ['wind','fer/wind?speed=240&lang=en','#wind-data-jump','#fog-toggle'],
 ['online','fer/lab/online?lead=rbr&seed=12345&lang=en','.online-status','[data-dial=laps]'],
 ['showroom','fer/studio?lang=en','.hero','[data-view=side]']
]
const mobileScenarios=[scenarios[0],scenarios[2],scenarios[3],scenarios[4]]
const neutral=s=>{const m=s?.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);return m&&Math.max(...m.slice(1,4).map(Number))-Math.min(...m.slice(1,4).map(Number))<=6}
const run=async(mobile,scenes)=>{
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:883},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile})
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 p.setDefaultTimeout(25000)
 for(const [name,hash,ready,control] of scenes){
   await p.goto(pathToFileURL(resolve('dist/index.html')).href+'#'+hash,{waitUntil:'domcontentloaded',timeout:100000})
   await p.waitForSelector('#loading',{state:'detached',timeout:90000})
   await p.waitForSelector(ready)
   await p.evaluate(()=>{const panel=document.querySelector('#panel');if(panel)panel.scrollTop=0})
   await p.waitForTimeout(400)
   const id=name+(mobile?'-mobile':'')
   await p.screenshot({path:folder+'/'+id+'.png'})
   const stats=await p.evaluate(()=>{
      const panel=document.querySelector('#panel'),strip=document.querySelector('#lab-strip'),deck=document.querySelector('#lab-deck')
      const selected=document.querySelector('#panel button[aria-pressed=true]'),heading=document.querySelector('#panel .lab-intro h2,#panel .panel-title h2')
      const get=(el,prop)=>el?getComputedStyle(el)[prop]:null
      const overflow=['#panel','#lab-deck','#bar'].flatMap(s=>{const e=document.querySelector(s);return e&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+3?[s+':'+e.scrollWidth+'/'+e.clientWidth]:[]})
      return {panel:get(panel,'backgroundColor'),strip:get(strip,'backgroundColor'),deck:get(deck,'backgroundColor'),selected:get(selected,'backgroundColor'),font:get(heading,'fontFamily'),weight:get(heading,'fontWeight'),overflow}
   })
   report.push({id,...stats})
   if(mode==='after'){
     assert.deepEqual(stats.overflow,[],'no horizontal overflow '+id)
     if(name!=='showroom'&&stats.panel)assert.ok(neutral(stats.panel),'neutral panel '+id+' '+stats.panel)
     if(stats.strip)assert.ok(neutral(stats.strip),'neutral strip '+id)
     if(stats.deck)assert.ok(neutral(stats.deck),'neutral tray '+id)
     if(control){
       const c=p.locator(control).first()
       if(await c.count()){
         if(name==='online'){await c.selectOption('3');assert.equal(await c.inputValue(),'3')}
         else if(await c.isVisible()&&await c.isEnabled()){await c.click({timeout:10000});if(name.startsWith('photo'))assert.equal(await c.getAttribute('aria-pressed'),'true')}
       }
     }
   }
 }
 if(mobile&&mode==='after'){
   await p.goto(pathToFileURL(resolve('dist/remote.html')).href);await p.waitForSelector('#remote');await p.screenshot({path:folder+'/remote-mobile.png'});assert.ok(await p.locator('#remote #room-code').isVisible())
 }
 await p.close()
}
try{await run(false,scenarios);await run(true,mobileScenarios);assert.deepEqual(errors,[]);writeFileSync(folder+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));console.log(mode+' 10 desktop/mobile views completed')}finally{await browser.close()}

