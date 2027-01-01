import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'

export async function setup(launch,args=process.argv.slice(2)){
 const [target='dist/index.html',channel='msedge',dir='cache/lab/'+channel]=args
 const url=/^https?:/.test(target)?new URL(target):pathToFileURL(target)
 const mobile=channel==='webkit'
 const executablePath=process.env.PITLENS_CHROMIUM
 const browser=mobile?await webkit.launch():await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}:{channel})
 const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1440,height:883}},reducedMotion:'reduce',acceptDownloads:true})
 p.setDefaultTimeout(24000)
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message.slice(0,220));errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text())){console.log(m.text().slice(-540));errors.push(m.text().slice(0,170))}})
 await p.addInitScript(()=>{try{localStorage.setItem('pitlens-audio','off')}catch{}})
 mkdirSync(dir,{recursive:true})
 const click=s=>mobile?p.tap(s):p.click(s)
 const act=(name,val)=>click('[data-act="'+name+'"]'+(val===undefined?'':'[data-value="'+val+'"]'))
 const adjust=async (id,value)=>p.locator('[data-dial="'+id+'"]').evaluate((el,v)=>{
   el.value=String(v)
   el.dispatchEvent(new Event('input',{bubbles:true}))
   el.dispatchEvent(new Event('change',{bubbles:true}))
 },value)
 const shot=async n=>{
   await p.waitForTimeout(320)
   const info=await p.evaluate(()=>[...document.querySelectorAll('#panel,#lab-deck')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.id+' overflow '+x.scrollWidth+'/'+x.clientWidth))
   if(info.length)console.log(n,...info)
   const screenshot=await p.screenshot()
   await sharp(screenshot).resize(mobile?Math.min(850,p.viewportSize().width):Math.min(1120,p.viewportSize().width)).png().toFile(dir+'/'+n+'.png')
 }
 const go=async hash=>{
   url.hash=hash
   await p.goto(url.href,{timeout:100000,waitUntil:'domcontentloaded'})
   await p.waitForSelector('#loading',{state:'detached',timeout:55000})
   await p.waitForSelector('body:not(.busy)')
 }
 const share=async()=>{
   await click('[data-do=share]')
   const value=await p.inputValue('#share-url')
   await click('[data-do=dismiss]')
   return value
 }
 const done=async()=>{await browser.close();assert.deepEqual(errors,[])}
 try{await go(launch)}catch(e){await browser.close();throw e}
 return {p,browser,dir,mobile,click,act,adjust,shot,go,share,done}
}