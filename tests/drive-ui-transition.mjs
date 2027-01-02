import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',headless:true})
const mode=process.argv[2]??'car', mobile=mode==='mobile', reduced=mode==='reduced'
const dest='cache/drive-ui-transition'+(mode==='car'?'':'-'+mode)
mkdirSync(dest,{recursive:true})
const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:reduced?'reduce':'no-preference'})
try{
 await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 const url=pathToFileURL('dist/index.html');url.hash='rbr/studio?test='+(mode==='tcam'?'tcam':mode==='cockpit'?'driver':'car')+'&course=pad&lang=zh'
 await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
 await p.waitForSelector('#loading',{state:'detached',timeout:60000})
 await p.waitForSelector('#stand',{timeout:60000})
 await p.waitForTimeout(700)
 await p.screenshot({path:dest+'/before.png'})
 const cdp=await p.context().newCDPSession(p)
 const errors=[]; p.on('pageerror',e=>errors.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))errors.push(m.text())}); const frames=[]
 cdp.on('Page.screencastFrame',e=>{frames.push({data:e.data,ts:e.metadata.timestamp});void cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId})})
 await cdp.send('Page.startScreencast',{format:'png',maxWidth:720,maxHeight:450,everyNthFrame:1})
 await p.evaluate(()=>{
   window.samples=[]
   const sample=()=>{const c=document.querySelector('#viewer'),d=document.querySelector('#dock'),s=document.querySelector('#stage'),o=document.querySelector('#overlay');const r=d.getBoundingClientRect();window.samples.push({t:performance.now(),width:c.width,height:c.height,dock:r.height,dy:r.top,stage:s.clientHeight,overlay:o.clientHeight,roadGap:document.querySelector('#stand').getBoundingClientRect().top-o.getBoundingClientRect().bottom,railGap:r.top-document.querySelector('#stand').getBoundingClientRect().bottom,inert:d.inert,hidden:s.classList.contains('drive-clean'),speed:document.querySelector('[data-speed]').textContent});requestAnimationFrame(sample)}
   requestAnimationFrame(sample)
 })
 const touch=async(selector,down)=>{
   const b=await p.locator(selector).boundingBox()
   await cdp.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:down?[{x:b.x+b.width/2,y:b.y+b.height/2}]:[]})
 }
 if(mobile)await touch('[data-hold=gas]',true)
 else await p.keyboard.down('w')
 await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent>=30)
 if(mobile)await touch('[data-hold=gas]',false)
 else await p.keyboard.up('w')
 await p.waitForTimeout(700)
 await p.screenshot({path:dest+'/hidden.png'})
 if(mobile)await touch('[data-hold=brake]',true)
 else await p.keyboard.down('Space')
 await p.waitForFunction(()=>document.querySelector('[data-speed]').textContent==='0')
 if(mobile)await touch('[data-hold=brake]',false)
 else await p.keyboard.up('Space')
 await p.waitForFunction(()=>document.querySelector('[data-speed]').textContent==='0')
 await p.waitForTimeout(1300)
 await p.screenshot({path:dest+'/restored.png'})
 await cdp.send('Page.stopScreencast')
 const samples=await p.evaluate(()=>window.samples)
 const unique=new Set(samples.map(x=>x.width+'x'+x.height))
 const stats=[]
 for(const [i,f] of frames.entries()){
   const b=Buffer.from(f.data,'base64')
   const image=sharp(b);const meta=await image.metadata();const {data,info}=await image.extract({left:Math.floor(meta.width*.18),top:Math.floor(meta.height*.25),width:Math.floor(meta.width*.64),height:Math.floor(meta.height*.25)}).removeAlpha().raw().toBuffer({resolveWithObject:true})
   let bright=0;for(let n=0;n<data.length;n+=info.channels)if(Math.max(data[n],data[n+1],data[n+2])>23)bright++
   const pct=bright/(data.length/info.channels)
   stats.push({i,ts:f.ts,bright:pct})
   if(pct<.18)writeFileSync(dest+'/dark-'+i+'.png',b)
 }
 writeFileSync(dest+'/metrics.json',JSON.stringify({samples,stats},null,2))
 console.log(JSON.stringify({frames:frames.length,bufferSizes:[...unique],darkFrames:stats.filter(x=>x.bright<.18).length,minBrightness:Math.min(...stats.map(x=>x.bright)),start:samples[0],end:samples.at(-1)},null,2))
 assert.equal(unique.size,1,'WebGL buffer must not resize during automatic UI hide and restore')
 assert.ok(samples.some(x=>x.hidden&&x.inert),'rail becomes inert while moving')
 assert.ok(samples.at(-1).hidden===false&&!samples.at(-1).inert,'rail and controls return after stopping')
 assert.ok(Math.max(...samples.map(x=>Math.abs(x.roadGap)))<=2,'road joins HUD without a gap')
 assert.ok(Math.max(...samples.map(x=>Math.abs(x.railGap)))<=2,'HUD and rail slide together')
 assert.ok(Math.max(...samples.map(x=>x.overlay))-samples[0].overlay>50,'road expands into freed rail space')
 assert.ok(frames.length>10,'captured actual presented frames')
 if(mode==='car')assert.ok(stats.every(x=>x.bright>.18),'no black frame in race view')
 assert.deepEqual(errors,[])
 console.log(mode+' UI transition passed')
 if(mode==='car'){
   await p.click('[data-rig=wheel]')
   await p.waitForSelector('[data-rig=guide]',{state:'visible'})
   await p.screenshot({path:dest+'/wheel-entry.png'})
   await p.click('[data-rig=guide]')
   await p.waitForSelector('.wheel-guide')
   await p.waitForTimeout(550)
   assert.equal(await p.locator('#dock').isVisible(),false,'wheel tutorial hides garage')
   await p.screenshot({path:dest+'/wheel-guide.png'})
   await p.click('[data-guide=exit]')
   await p.waitForTimeout(550)
   assert.equal(await p.locator('#dock').isVisible(),true,'garage returns after tutorial')
   await p.click('[data-rig=pit]')
   await p.waitForSelector('#pit')
   await p.waitForTimeout(550)
   const gap=await p.evaluate(()=>document.querySelector('#dock').getBoundingClientRect().top-document.querySelector('#pit').getBoundingClientRect().bottom)
   assert.ok(Math.abs(gap)<=2,'pit panel meets bottom rail')
   await p.click('#wheel-stations [data-stop=leave]')
   await p.click('[data-do=end-test]')
   await p.waitForTimeout(550)
   assert.equal(await p.locator('#stand').count(),0)
   assert.equal(await p.locator('#dock').isVisible(),true)
   console.log('Wheel guide, pit, test exit verified')
 }
}finally{await browser.close()}