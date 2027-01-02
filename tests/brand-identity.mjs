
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
 const wide=readFileSync('docs/apexform-peak.svg','utf8').match(/ d="([^"]+)"/)[1]
 const logo=async (selector)=>{
   assert.equal(await page.locator(selector+' .sign .compact').getAttribute('d'),expected)
   assert.equal(await page.locator(selector+' .sign .peak').getAttribute('d'),wide)
   assert.equal(await page.locator(selector+' .wordmark').getAttribute('aria-label'),'APEXFORM')
   const sign=page.locator(selector+' .sign'),word=page.locator(selector+' .wordmark')
   assert.ok(await sign.isVisible())
   if(await word.isVisible()){
      const b=await sign.boundingBox(),w=await word.boundingBox()
      assert.ok(b.y+b.height<=w.y+1,'B peak must be above A wordmark')
      assert.ok(Math.abs(b.x+b.width/2-w.x-w.width/2)<2,'B peak must be centered')
      assert.ok(await page.locator(selector+' .sign .peak').isVisible())
   }else assert.ok(await page.locator(selector+' .sign .compact').isVisible())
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
 const swipe=page.locator('#bar .brand .wordmark .sweep')
 const refined=await swipe.getAttribute('d')
 await swipe.evaluate((el,d)=>el.setAttribute('d',d),'M1 68C170 30 297 26 442 25C595 24 717 27 796 32C726 29 566 27 436 28C277 31 139 43 1 68Z')
 await page.screenshot({path:dir+'/showroom-original-stacked.png'})
 await swipe.evaluate((el,d)=>el.setAttribute('d',d),refined)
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


