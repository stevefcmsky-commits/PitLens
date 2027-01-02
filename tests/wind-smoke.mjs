import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const [target='dist/index.html',dir='cache/smoke-review',mobileFlag='desktop']=process.argv.slice(2)
const mobile=mobileFlag==='mobile'
mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:'msedge',headless:true})
const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))errors.push(m.text())})
await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(target)
url.hash='fer/wind?speed=240&lang=en'
const click=selector=>mobile?p.tap(selector):p.click(selector)
const shot=async(name,delay=1200)=>{await p.waitForTimeout(delay);await p.screenshot({path:dir+'/'+name+'.png'})}
const slider=async(id,value)=>p.locator('#'+id).evaluate((el,n)=>{el.value=String(n);el.dispatchEvent(new Event('input',{bubbles:true}))},value)
const perf=async name=>{
 const report=await p.evaluate(async()=>{
   const times=[]
   await new Promise(resolve=>{
     const start=performance.now();let last=start
     function step(now){if(times.length>0||now>start)times.push(now-last);last=now;if(now-start<2500)requestAnimationFrame(step);else resolve()}
     requestAnimationFrame(step)
   })
   times.shift();const sort=times.slice().sort((a,b)=>a-b);const canvas=document.querySelector('#viewer');return {fps:Math.round(times.length*1000/times.reduce((s,v)=>s+v,0)),p95:Math.round(sort[Math.floor(sort.length*.95)]*10)/10,canvas:[canvas.width,canvas.height]}
 })
 console.log(name,JSON.stringify(report));return report
}
const results={}
try{
 await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('#loading',{state:'detached',timeout:60000})
 await p.waitForSelector('#wind-data-jump')
 await p.waitForTimeout(3500)
 const overlay=await p.locator('#overlay').boundingBox()
 results.overlay=overlay
 for(const name of ['side','front','hero','top','rear']){
   await click('[data-view="'+name+'"]')
   await shot(name,1600)
   if(name==='side'||name==='front'||name==='hero')results[name]=await perf(name)
 }
 await click('[data-view="side"]')
 await p.waitForTimeout(600)
 if(!mobile){
 for(let i=0;i<4;i++)await click('[data-do="out"]')
 await shot('side-wide',1600)
 await click('[data-do="home"]')
 }
 await click('[data-view="front"]')
 await slider('density',400);await shot('front-400',1200)
 await slider('density',15);await shot('front-15',1200)
 await slider('density',170)
 await click('[data-view="side"]')
 await click('#pause-flow');await shot('paused-a',700);await shot('paused-b',1000)
 assert.equal(await p.locator('#pause-flow').getAttribute('aria-pressed'),'true')
 await click('#pause-flow');await shot('resumed',1600)
 await click('#fog-toggle');await shot('no-smoke',6500)
 assert.equal(await p.locator('#fog-toggle').getAttribute('aria-pressed'),'false')
 await click('#fog-toggle');await shot('restart',3000)
 await click('#fan-toggle');await shot('coast',2800)
 assert.equal(await p.locator('#fan-toggle').getAttribute('aria-pressed'),'false')
 await click('#fan-toggle')
 await click('[data-band="0"]');await shot('band',1600)
 await click('[data-smoke="2"]');await shot('lines')
 await click('[data-smoke="0"]');await shot('field')
 if(!mobile){
   for(let i=0;i<4;i++)await click('[data-do="out"]')
   await shot('field-wide')
   await click('[data-smoke="2"]');await shot('lines-wide')
   await click('[data-do="home"]')
 }
 await click('[data-smoke="1"]');await shot('clouds-restored')
 const crop=(b,x,y,w,h)=>({left:Math.floor(b.x+x*b.width),top:Math.floor(b.y+y*b.height),width:Math.floor(w*b.width),height:Math.floor(h*b.height)})
const pixels=async(name,c)=>sharp(dir+'/'+name+'.png').extract(c).removeAlpha().raw().toBuffer({resolveWithObject:true})
const visual=async(name,c)=>{
 const {data,info}=await pixels(name,c)
 let red=0,mist=0
 for(let i=0;i<data.length;i+=info.channels){const [r,g,b]=data.subarray(i,i+3);if(r-Math.max(g,b)>30&&r>65)red++;if((r+g+b)/3>51&&Math.max(r,g,b)-Math.min(r,g,b)<35)mist++}
 return {red:red/(data.length/info.channels),mist:mist/(data.length/info.channels)}
}
if(!mobile){
 results.frontVisibility=await visual('front',crop(overlay,.32,.43,.36,.31))
 results.inlet=await visual('side-wide',crop(overlay,.005,.43,.09,.16))
 results.outlet=await visual('side-wide',crop(overlay,.92,.43,.07,.16))
 assert.ok(results.frontVisibility.red>.025,'Car body must remain visible through head-on fog')
 assert.ok(results.inlet.mist>.1&&results.outlet.mist>.1,'Wide view should contain mist on both corridor edges')
 // At wide zoom the numeric box must not falsely colour the direction-only
 // corridors. Both viewport bands retain visible lines/arrows beyond the box.
 for(const name of ['field-wide','lines-wide']){
   const regions=[crop(overlay,.005,.32,.065,.29),crop(overlay,.905,.32,.05,.29)]
   const measures=[]
   for(const region of regions){
     const {data,info}=await pixels(name,region)
     let marks=0;for(let i=0;i<data.length;i+=info.channels){const [r,g,b]=data.subarray(i,i+3);if(b>r+8&&g>r+5&&b>40)marks++}
     measures.push(marks/(data.length/info.channels))
   }
   results[name]=measures
   assert.ok(measures.every(x=>x>.002),name+' should retain visual guides on both edges: '+measures)
 }
 const [a,b]=await Promise.all(['paused-a','paused-b'].map(n=>pixels(n,crop(overlay,0,0,1,1))))
 results.pausedMeanPixelChange=a.data.reduce((sum,x,i)=>sum+Math.abs(x-b.data[i]),0)/a.data.length
 assert.ok(results.pausedMeanPixelChange<2,'Pause should hold the displayed cloud')
}
 assert.deepEqual(errors,[])
 writeFileSync(dir+'/results.json',JSON.stringify(results,null,2))
 console.log('Cloud views, density, pause, fog, fan, band and mode transitions passed')
}finally{await b.close()}
