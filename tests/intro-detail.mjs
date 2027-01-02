import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const dir=resolve('cache/intro-detail');mkdirSync(dir,{recursive:true})
const teams=(process.argv[2]||'fer,rbr').split(',')
try{
 for(const team of teams){
  const numbers={fer:44,mcl:1,mer:63,rbr:3,amr:14,wil:23,alp:10,haa:87,vca:41,aud:27,cad:11}
  const names={fer:'FERRARI',mcl:'MCLAREN',mer:'MERCEDES',rbr:'RED BULL',amr:'ASTON MARTIN',wil:'WILLIAMS',alp:'ALPINE',haa:'HAAS',vca:'RACING BULLS',aud:'AUDI',cad:'CADILLAC'}
  const number=numbers[team];assert.ok(number,'Unknown team '+team)
  const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'no-preference'})
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))errors.push(m.text())})
  await p.addInitScript(({team,number})=>{
   localStorage.setItem('pitlens-audio','off');localStorage.setItem('pitlens-garage-v1',JSON.stringify({team,number}))
   const real=performance.now.bind(performance);let start
   window.previewOffset=0
   performance.now=()=>{if(document.querySelector('#loading.assembling:not(.ready)')){start??=real();return start+window.previewOffset}return real()}
  },{team,number})
  await p.goto(pathToFileURL(resolve('dist/index.html')).href,{waitUntil:'domcontentloaded',timeout:150000})
  await p.waitForSelector('#loading.assembling',{state:'attached',timeout:90000});await p.waitForTimeout(450)
  assert.equal(await p.locator('.launch-title b').textContent(),String(number))
  assert.equal(await p.locator('.team-wall').textContent(),names[team])
  for(const ms of [0,400,850,1200,1900,2700,3850,4900]){
   // advance in 100 ms steps to keep the production clock's capped elapsed time
   await p.evaluate(async ms=>{for(let next=window.previewOffset;next<ms;){next=Math.min(next+100,ms);window.previewOffset=next;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))) }},ms)
   await p.screenshot({path:resolve(dir,team+'-'+ms+'.jpg'),type:'jpeg',quality:92})
  }
  await p.evaluate(async()=>{window.previewOffset=5001;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
  await p.waitForSelector('#opening[data-state=waiting]',{timeout:30000});await p.screenshot({path:resolve(dir,team+'-hero.jpg'),type:'jpeg',quality:92})
  assert.deepEqual(errors,[]);console.log(team,'all sampled frames and hero passed');await p.close()
 }
}finally{await b.close()}