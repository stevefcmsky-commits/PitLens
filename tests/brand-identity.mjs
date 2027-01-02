
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdirSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const dir=process.argv[2]??'cache/apexform'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:process.env.PITLENS_CHROMIUM?undefined:'msedge',executablePath:process.env.PITLENS_CHROMIUM})
const page=await browser.newPage({viewport:{width:1440,height:883}})
try{
 await page.addInitScript(()=>{localStorage.setItem('pitlens-audio','off');localStorage.setItem('pitlens-language','en')})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const base=pathToFileURL(resolve('dist/index.html')).href
 const open=async hash=>{
   await page.goto(base+hash)
   await page.waitForSelector('#loading',{state:'detached',timeout:90000})
 }
 const expected=readFileSync('docs/apexform-mark.svg','utf8').match(/ d="([^"]+)"/)[1]
 const logo=async (selector)=>{
   assert.equal(await page.locator(selector+' .sign path').getAttribute('d'),expected)
   assert.equal(await page.locator(selector+' .wordmark').getAttribute('aria-label'),'APEXFORM')
   assert.notEqual(await page.locator(selector+' .sign').isVisible(),await page.locator(selector+' .wordmark').isVisible(),'only one marque visible')
 }
 await open('')
 await page.waitForSelector('#opening[data-state=waiting]')
 await logo('#opening .brand')
 await page.screenshot({path:dir+'/opening.png'})
 for(const [width,height] of [[1440,883],[844,390],[390,844],[320,640]]){
   await page.setViewportSize({width,height})
   await page.waitForTimeout(220)
   const gap=await page.evaluate(()=>document.querySelector('.launch-top').getBoundingClientRect().left-document.querySelector('#opening .brand').getBoundingClientRect().right)
   assert.ok(gap>=4,'opening logo collides with controls '+width+': '+gap)
   await logo('#opening .brand')
   if(width===390)await page.screenshot({path:dir+'/opening-phone.png'})
   if(width===320)await page.screenshot({path:dir+'/opening-compact.png'})
 }
 await page.setViewportSize({width:1440,height:883})
 await page.locator('#opening [data-skip]').click()
 await page.waitForSelector('#opening',{state:'detached'})
 await logo('#bar .brand')
 assert.match(await page.title(),/^APEXFORM/)
 assert.equal(await page.locator('#bar .brand').getAttribute('aria-label'),'APEXFORM')
 assert.ok(decodeURIComponent(await page.locator('link[rel=icon]').getAttribute('href')).includes(expected))
 await page.waitForTimeout(400)
 await page.screenshot({path:dir+'/showroom.png'})
 await page.setViewportSize({width:844,height:390})
 await page.waitForTimeout(220)
 await page.screenshot({path:dir+'/showroom-landscape.png'})
 await logo('#bar .brand')
 await page.setViewportSize({width:390,height:844})
 await page.waitForTimeout(220)
 await page.screenshot({path:dir+'/showroom-phone.png'})
 await logo('#bar .brand')
 const bounds=await page.evaluate(()=>({logo:document.querySelector('#bar .brand').getBoundingClientRect().right,utility:document.querySelector('#bar .utility').getBoundingClientRect().left}))
 assert.ok(bounds.logo<=bounds.utility,'mobile brand overlaps utilities')
 await page.setViewportSize({width:1440,height:883})
 await open('#fer/lab/freeze?lang=en')
 await logo('#bar .brand')
 assert.match(await page.title(),/^APEXFORM/)
 await page.waitForTimeout(320)
 await page.screenshot({path:dir+'/workshop.png'})
 await page.setViewportSize({width:390,height:844})
 await page.goto(pathToFileURL(resolve('dist/remote.html')).href)
 await page.waitForSelector('#remote')
 await logo('#remote .brand')
 assert.match(await page.title(),/^APEXFORM/)
 await page.screenshot({path:dir+'/remote.png'})
 assert.deepEqual(errors,[])
 console.log('APEXFORM: matching vector/favicon, opening at 4 viewport sizes, English showroom and Workshop, Chinese remote, no page errors')
}finally{await browser.close()}


