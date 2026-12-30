import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,click,adjust,act,share,shot,done}=await setup('haa/lab/setup')
try{
 const val=()=>p.textContent('[data-stat=down]')
 const initial=await val()
 await adjust('front',4);await adjust('ride',14);await adjust('wing',65);await adjust('stiff',135)
 assert.notEqual(await val(),initial)
 await shot('setup')
 await act('ref','1')
 assert.equal(await val(),initial)
 await click('.lab-tabs [data-experiment=incident]')
 for(const fault of ['wing','tyre','floor']){
   await act('fault',fault)
   await adjust('ms',fault==='wing'?644:1680)
   await shot(fault)
   assert.ok(Number(await p.textContent('[data-stat=b]'))!==0)
 }
 assert.match(await share(),/fault=floor/)
 await click('nav [data-mode=studio]')
 await shot('exit')
 console.log('Adjustments, reference, three incidents, share passed')
}finally{await done()}