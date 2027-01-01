import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.argv[2]??'cache/tcam'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.PITLENS_CHROMIUM?{
  executablePath:process.env.PITLENS_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']
}:{channel:'msedge'})
const errors=[]
const p=await browser.newPage({viewport:{width:1000,height:700},reducedMotion:'no-preference'})
p.on('pageerror',e=>errors.push(e.message))
await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
const url=pathToFileURL('dist/index.html')
const go=async hash=>{
  url.hash=hash
  await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
  await p.waitForSelector('#loading',{state:'detached',timeout:90000})
  await p.waitForSelector('body:not(.busy)',{timeout:90000})
}
const view=()=>p.getAttribute('#stage','data-drive-view')
const dock=()=>p.locator('#dock').evaluate(el=>({height:el.getBoundingClientRect().height,opacity:+getComputedStyle(el).opacity,inert:el.inert}))
try{
  await go('fer/studio?test=driver&lang=en')
  await p.waitForSelector('.seat-trim')
  assert.equal(await view(),'cockpit')
  await p.keyboard.press('v')
  assert.equal(await view(),'tcam')
  assert.equal(await p.locator('.seat-trim').count(),0)
  const before=await dock()
  assert.ok(before.height>50)
  await p.screenshot({path:dir+'/tcam-before.png'})
  await p.keyboard.down('w')
  await p.waitForSelector('#stage.drive-clean',{timeout:30000})
  assert.equal(await p.locator('#dock').evaluate(el=>el.inert),true)
  assert.match(await p.locator('#dock').evaluate(el=>getComputedStyle(el).transitionDuration),/0\.42s/)
  await p.waitForFunction(()=>document.querySelector('#dock').getBoundingClientRect().height<1)
  await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent>30)
  assert.equal(await p.locator('.bench-controls .pedals').evaluate(el=>getComputedStyle(el).visibility),'hidden')
  assert.equal(await p.locator('.bench-meter').isVisible(),true)
  await p.screenshot({path:dir+'/tcam-driving.png'})
  await p.keyboard.up('w')
  await p.keyboard.down('s')
  await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent<2,{},{timeout:40000})
  await p.keyboard.up('s')
  await p.waitForFunction(()=>!document.querySelector('#stage').classList.contains('drive-clean'),{},{timeout:40000})
  await p.waitForFunction(()=>document.querySelector('#dock').getBoundingClientRect().height>50)
  assert.equal((await dock()).inert,false)
  await p.keyboard.press('v')
  assert.equal(await view(),'car')
  await p.keyboard.press('v')
  assert.equal(await view(),'cockpit')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#stand',{state:'detached'})
  await go('rbr/lab/chase?lead=fer&lang=en')
  await p.waitForSelector('#chase-map i')
  await p.locator('[data-act=challenge]').first().evaluate(el=>el.click())
  await p.waitForSelector('#stage[data-pursuit-view=cockpit]')
  await p.keyboard.press('c')
  await p.waitForSelector('#stage[data-pursuit-view=tcam]')
  await p.screenshot({path:dir+'/pursuit-tcam.png'})
  await p.keyboard.press('c')
  await p.waitForSelector('#stage[data-pursuit-view=follow]')
  await p.keyboard.press('c')
  await p.waitForSelector('#stage[data-pursuit-view=cockpit]')
  assert.deepEqual(errors,[])
  console.log('T-Cam, cockpit/full car cycle, pursuit cycle, driving rail fade, braking restore, HUD retention and exit passed')
}finally{await browser.close()}
