import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge',headless:true})
mkdirSync('cache/factory',{recursive:true})
const url=pathToFileURL('dist/index.html').href
const errors=[]
async function page(viewport,mobile=false,reduced='no-preference'){
 const p=await b.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:reduced})
 p.on('pageerror',e=>{errors.push(e.message);console.log('Page error:',e.message)})
 p.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 p.setDefaultTimeout(45000)
 return p
}
const wait=async(p,v)=>p.waitForFunction(v=>Number(document.querySelector('#opening')?.dataset.assembly??0)>=v,v)
try{
 const p=await page({width:1440,height:900})
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('#opening[data-state=assembling]')
 for(const [name,progress] of [['01-floor',.10],['02-power',.32],['03-body',.54],['04-wheels',.72]]){
    await wait(p,progress)
    await p.screenshot({path:'cache/factory/'+name+'.png'})
    console.log(name,await p.getAttribute('#opening','data-assembly'))
 }
 await p.waitForSelector('#opening[data-state=waiting]')
 await p.waitForSelector('#loading',{state:'detached'})
 await p.screenshot({path:'cache/factory/05-hero.png'})
 assert.equal(await p.locator('[data-launch]').isVisible(),true)
 await p.close()
 const m=await page({width:390,height:844},true)
 await m.goto(url,{waitUntil:'domcontentloaded',timeout:100000})
 await m.waitForSelector('#opening[data-state=assembling]')
 await wait(m,.45);await m.screenshot({path:'cache/factory/mobile-assembly.png'})
 await m.locator('#load-skip').click()
 await m.waitForSelector('#opening[data-state=waiting]')
 await m.waitForSelector('#loading',{state:'detached'})
 await m.screenshot({path:'cache/factory/mobile-hero.png'})
 await m.close()
 const reduced=await page({width:900,height:650},false,'reduce')
 await reduced.goto(url,{waitUntil:'domcontentloaded',timeout:100000})
 await reduced.waitForSelector('#loading',{state:'detached'})
 assert.equal(await reduced.locator('#opening').count(),0)
 await reduced.close()
 assert.deepEqual(errors,[])
 console.log('Desktop sequence, mobile skip and reduced-motion path passed')
}finally{await b.close()}
