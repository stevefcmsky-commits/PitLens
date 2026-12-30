import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,click,act,adjust,shot,share,done}=await setup('rbr/lab/chase?lead=fer')
try{
 await p.waitForSelector('#chase-map i')
 await shot('close')
 const pressure=()=>p.textContent('[data-stat=pressure]')
 const initial=await pressure()
 await act('top','1')
 await adjust('offset',2.2)
 await shot('offset')
 assert.notEqual(await pressure(),initial)
 await adjust('gap',8)
 await act('wing','1')
 await p.selectOption('[data-dial=lead]','wil')
 await p.waitForSelector('body:not(.busy) #chase-map i')
 await shot('wide')
 assert.match(await share(),/lead=wil/)
 await click('nav [data-mode=studio]')
 await p.waitForSelector('.hero')
 await shot('exit')
 console.log('Chase wake, offset, distance, switch, exit passed')
}finally{await done()}