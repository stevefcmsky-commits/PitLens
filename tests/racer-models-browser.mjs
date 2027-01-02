import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dest='cache/racer-models';mkdirSync(dest,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
const url=pathToFileURL('dist/index.html')
async function go(route){
 url.hash=route;await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('#loading',{state:'detached',timeout:90000})
 await p.waitForSelector('body:not(.busy)',{timeout:90000})
 await p.waitForTimeout(450)
}
async function shot(name){await p.screenshot({path:dest+'/'+name+'.png'})}
try{
 for(const [id,number] of [['fer',44],['fer',16],['alp',10],['haa',87],['mer',63],['rbr',3],['mcl',1],['amr',14],['wil',23],['vca',41],['aud',27],['cad',11]]){
   await go(id+'/studio?driver='+number+'&test=driver&course=circuit&seed=12345&lang=en')
   await p.waitForSelector('#stage[data-drive-view=cockpit]')
   await shot(id+'-'+number+'-cockpit')
   await p.keyboard.press('v')
   await p.waitForSelector('#stage[data-drive-view=tcam]')
   await shot(id+'-'+number+'-tcam')
   await p.keyboard.press('v')
   await p.waitForSelector('#stage[data-drive-view=car]')
   await p.waitForTimeout(350);await shot(id+'-'+number+'-external')
   if(id==='fer'){
     await p.locator('[data-view=side]').click();await p.waitForTimeout(350);await shot(id+'-'+number+'-side')
     await p.locator('[data-view=hero]').count()&&await p.locator('[data-view=hero]').click()
   }
   if(id==='fer'&&number===44){
     await p.keyboard.press('v')
     await p.keyboard.down('a');await p.waitForTimeout(500);await shot('fer-steer-left')
     await p.keyboard.up('a')
     await p.keyboard.press('v');await p.keyboard.press('v')
     await p.keyboard.press('Escape')
     await p.waitForSelector('#stand',{state:'detached'});await shot('fer-showroom-no-driver')
   }
   console.log(id,number,'passed')
 }
 await go('fer/studio?driver=44&test=car&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=12&lang=en')
 await p.waitForSelector('.duel-hud[data-cars="22"]',{timeout:90000})
 await shot('grid')
 await p.keyboard.press('v')
 await shot('grid-cockpit')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
