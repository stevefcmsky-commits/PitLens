import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const b=await chromium.launch({channel:'msedge'})
try{
 const p=await b.newPage({viewport:{width:1366,height:768}})
 p.on('pageerror',e=>console.log('Error',e.message.slice(0,170)))
 p.setDefaultTimeout(24000)
 const url=process.argv[2]||'dist/index.html'
 const maximum=process.argv.includes('--max')
 const target=/^https?:/.test(url)?new URL(url):pathToFileURL(resolve(url))
 target.hash='#fer/studio'
 await p.goto(target.href)
 await p.waitForSelector('.pin')
 const start=await p.evaluate(()=>{const t=performance.now();document.querySelector('nav [data-mode=wind]').click();return [t,performance.now()-t]})
 await p.waitForFunction(()=>document.getElementById('wind-status')?.textContent==='流场就绪')
 console.log('wind click + ready',start[1].toFixed(1),await p.evaluate(t=>Math.round(performance.now()-t),start[0]))
 await p.locator('#density').evaluate((el,max)=>{
   el.value=max?el.max:'155'
   el.dispatchEvent(new Event('input',{bubbles:true}))
 },maximum)
 if(maximum){
   await p.locator('#speed').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input',{bubbles:true}))})
   await p.click('[data-pace="2"]')
 }
 console.log('settings',await p.inputValue('#density'),await p.inputValue('#speed'),await p.innerText('#slow-factor'))
 await p.waitForTimeout(1900)
 const r=await p.evaluate(async()=>{
  const frames=[],times=[],tasks=[]
  const obs=new PerformanceObserver(l=>l.getEntries().forEach(e=>tasks.push([Math.round(e.startTime),Math.round(e.duration)])))
  obs.observe({type:'longtask'})
  let prev=0,span='',collect=true
  function frame(t){if(prev&&span)frames.push([span,t-prev]);prev=t;if(collect)requestAnimationFrame(frame)}
  requestAnimationFrame(frame)
  const sleep=(ms)=>new Promise(ok=>setTimeout(ok,ms))
  span='baseline';await sleep(1200)
  for(const i of [1,0,1,0,1,0,1,0]){
    span='toggle'
    const btn=document.querySelector('[data-aero="'+i+'"]')
    const t=performance.now()
    btn.click()
    const click=performance.now()-t
    while(document.getElementById('wind-status')?.textContent!=='流场就绪'&&performance.now()-t<7000)await sleep(8)
    times.push([click,performance.now()-t].map(v=>+v.toFixed(2)))
    await sleep(660)
  }
  for(const key of ['fan','fan','fog','fan','fog','fan']){
    span='inputs'
    document.getElementById(key+'-toggle').click()
    await sleep(750)
  }
  collect=false;obs.disconnect()
  const stats=key=>{
    const f=frames.filter(([k])=>k===key).map(x=>x[1]).sort((a,b)=>a-b)
    return {frames:f.length,mean:+(f.reduce((a,b)=>a+b,0)/f.length).toFixed(2),median:f[f.length>>1],p95:f[Math.floor(f.length*.95)],max:f.at(-1)}
  }
  const gl=document.getElementById('viewer').getContext('webgl2')
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'unavailable',times,tasks,baseline:stats('baseline'),switch:stats('toggle'),inputs:stats('inputs')}
 })
 console.log(JSON.stringify(r).slice(0,1250))
}finally{await b.close()}
