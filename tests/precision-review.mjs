import {setup} from './lab-browser.mjs'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const [target='dist/index.html',out='cache/precision-review']=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const {p,go,act,done}=await setup('rbr/parts/v6?solo=1&split=86',[resolve(target),'msedge',out])
try{
 async function capture(name){await p.waitForTimeout(900);await p.screenshot({path:resolve(out,name+'.png')})}
 await capture('engine-exploded')
 await go('rbr/parts/gearbox?solo=1&split=82');await capture('gearbox-exploded')
 await go('rbr/parts/battery?solo=1&split=75');await capture('battery-exploded')
 for(const [part,layer,name] of [
  ['chassis','bulkhead','bulkhead'],
  ['chassis','locators','locating-pins'],
  ['v6','mount','engine-mount'],
  ['gearbox','differential','differential'],
  ['battery','control','battery-controls']
 ]){
  await go('rbr/parts/'+part+'?solo=1&split=100&layer='+layer+'&only=1&lang=en')
  await p.waitForSelector('[data-layer='+layer+'][aria-pressed=true]')
  assert.equal(await p.getAttribute('[data-do=only]','aria-pressed'),'true')
  await capture(name)
 }
 await p.emulateMedia({reducedMotion:'no-preference'})
 await go('rbr/lab/build?built=0.1&lang=en');await p.waitForSelector('.build-list')
 await capture('assembly-powerunit-start')
 await act('fit')
 await p.waitForFunction(()=>document.querySelector('.assembly-status small')?.textContent.includes('Subassembly'))
 // Capture the actual mid-state rather than relying on a stationary mock.
 await p.waitForTimeout(550);await p.screenshot({path:resolve(out,'assembly-powerunit-mid.png')})
 await p.waitForSelector('[data-act=select][data-value="2"]:disabled');await capture('assembly-powerunit-installed')
 console.log('Precision close-ups and actual assembly states captured')
}finally{await done()}