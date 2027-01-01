import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const executablePath=process.env.PITLENS_CHROMIUM
const browser=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}:{channel:'msedge',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
mkdirSync('cache/guardrail-review',{recursive:true})
const go=async hash=>{
 const url=pathToFileURL('dist/index.html');url.hash=hash
 await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('body:not(.busy)',{timeout:60000})
 await p.waitForSelector('#loading',{state:'detached',timeout:60000})
}
try{
 await go('fer/studio?test=tcam&course=sprint&seed=12345&lang=en')
 await p.waitForSelector('#stage[data-drive-view=tcam]')
 await p.screenshot({path:'cache/guardrail-review/track-before.png'})
 await p.keyboard.down('w')
 await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent>=70,{},{timeout:30000})
 await p.keyboard.down('d')
 await p.waitForSelector('.barrier-impact:not([hidden])',{timeout:40000})
 console.log('Track guardrail contacted at',await p.textContent('[data-speed]'),'km/h')
 await p.screenshot({path:'cache/guardrail-review/track-impact.png'})
 await p.keyboard.up('d');await p.keyboard.up('w')
 await p.keyboard.press('Escape')
 await go('rbr/lab/chase?lead=fer&lang=en')
 await p.waitForSelector('#chase-map i')
 await p.locator('[data-act=challenge]').first().evaluate(el=>el.click())
 await p.waitForSelector('#stage[data-pursuit-view=cockpit]')
 await p.keyboard.press('c')
 await p.waitForSelector('#stage[data-pursuit-view=tcam]')
 await p.keyboard.down('w')
 await p.keyboard.down('d')
 await p.waitForSelector('.trial-result',{timeout:40000})
 await p.keyboard.up('w');await p.keyboard.up('d')
 assert.equal(await p.textContent('.trial-call'),'Barrier contact')
 await p.screenshot({path:'cache/guardrail-review/pursuit-contact.png'})
 await p.keyboard.press('c')
 await p.waitForSelector('#stage[data-pursuit-view=follow]')
 await p.screenshot({path:'cache/guardrail-review/pursuit-follow.png'})
 assert.deepEqual(errors,[])
 console.log('Actual driving and pursuit guardrail contacts passed; no page errors')
}finally{await browser.close()}
