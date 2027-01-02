import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpackGrid} from '../src/grid.ts'
import {probeProfile,fluxProfile} from '../src/wind-samples.ts'
const browser=await chromium.launch({channel:'msedge'})
const out='cache/wind-diagnostics'
mkdirSync(out,{recursive:true})
const set=async(p,id,v)=>{
  await p.locator('#'+id).evaluate((e,n)=>{e.value=String(n);e.dispatchEvent(new Event('input',{bubbles:true}))},v)
}
async function run(team,viewport,language,mobile){
 const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',acceptDownloads:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(lang=>{localStorage.setItem('pitlens-audio','off')},language)
 const url=pathToFileURL('dist/index.html')
 url.hash=team+'/wind?speed=240&field=1&slice=0&lang='+language
 await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('#loading',{state:'detached',timeout:60000})
 await p.waitForSelector('#wind-data-jump')
 const click=selector=>mobile?p.tap(selector):p.click(selector)
 await click('#wind-data-jump')
 await p.waitForSelector('#wind-diagnostics[open]')
 const data=unpackGrid(gunzipSync(readFileSync('assets/volumes/'+team+'.gz')))
 for(const [id,raw] of [['corner',data[0]],['straight',data[1]]]){
   const v=await p.textContent('#wind-flux-'+id)
   assert.equal(v,fluxProfile(raw).spread.toFixed(2)+'%')
 }
 const before=await p.locator('#wind-cross').evaluate(e=>e.toDataURL())
 const path0=await p.locator('#wind-profile-current').getAttribute('d')
 await set(p,'wind-probe-x',48)
 await p.waitForFunction(s=>document.querySelector('#wind-probe-x-value').textContent===s,'x = -1.08 m')
 const after=await p.locator('#wind-cross').evaluate(e=>e.toDataURL())
 assert.notEqual(after,before)
 assert.notEqual(await p.locator('#wind-profile-current').getAttribute('d'),path0)
 assert.ok(await p.locator('#wind-cross').evaluate(e=>Array.from(e.getContext('2d').getImageData(0,0,e.width,e.height).data).some((v,i)=>i%4===3&&v===0)))
 await set(p,'wind-probe-z',5)
 await p.waitForFunction(()=>document.querySelector('#wind-probe-z-value').textContent==='z = +0.44 m')
 await click('#wind-probe-plane')
 assert.equal(await p.locator('#wind-probe-plane').getAttribute('aria-pressed'),'true')
 await set(p,'wind-probe-x',105)
 await p.waitForFunction(()=>document.querySelector('#wind-probe-x-value').textContent==='x = 3.48 m')
 const beforeWing=await p.locator('#wind-profile-current').getAttribute('d')
 await click('[data-aero="1"]')
 await p.waitForFunction(()=>document.querySelector('#wind-probe-blend').textContent.includes('100%'),{},{timeout:20000})
 assert.notEqual(await p.locator('#wind-profile-current').getAttribute('d'),beforeWing)
 await click('#wind-data-jump')
 await p.waitForTimeout(350)
 await p.screenshot({path:out+'/'+team+'-'+language+'-section.png'})
 await p.locator('#wind-profile-z-value,#wind-profile-control,#wind-profile-current').first().scrollIntoViewIfNeeded().catch(()=>{})
 await p.locator('.wind-profile').scrollIntoViewIfNeeded()
 await p.screenshot({path:out+'/'+team+'-'+language+'-profile.png'})
 await set(p,'speed',120)
 await p.waitForFunction(()=>document.querySelector('#wind-probe-inlet').textContent==='U∞ = 33.3 m/s')
 const [dl]=await Promise.all([p.waitForEvent('download'),click('#wind-export')])
 const csv=readFileSync(await dl.path(),'utf8').split('\n')
 assert.equal(csv.length,37)
 const sample=probeProfile(data,105,5,1).find(s=>s.current!==null)
 const row=csv.slice(1).map(r=>r.split(',')).find(row=>Number(row[2])===Number(sample.y.toFixed(2)))
 assert.ok(Math.abs(Number(row[8])-sample.current*120/3.6)<.00011)
 await p.locator('.wind-checks').scrollIntoViewIfNeeded()
 await p.screenshot({path:out+'/'+team+'-'+language+'-checks.png'})
 const widths=await p.evaluate(()=>{const el=document.querySelector('#panel');return [el.clientWidth,el.scrollWidth]})
 assert.ok(widths[1]<=widths[0]+2,'panel overflow '+widths)
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({team,viewport,language,checks:[fluxProfile(data[0]).spread.toFixed(3),fluxProfile(data[1]).spread.toFixed(3)],export:dl.suggestedFilename(),passed:true}))
 await p.close()
}
try{
 await run('fer',{width:1440,height:900},'en',false)
 await run('alp',{width:390,height:844},'zh',true)
}finally{await browser.close()}