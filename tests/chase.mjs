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
 await adjust('gap',1.8)
 for(const [mission,length] of [['duel',1200],['defend',950],['braking',900]]){
   await act('mission',mission)
   await act('challenge')
   assert.equal(+await p.textContent('[data-stat=remaining]'),length)
   assert.equal(+await p.textContent('[data-stat=rivalBoost]'),2.45)
   assert.ok(Number.isFinite(+await p.textContent('[data-stat=relative]')))
   await p.keyboard.down('w')
   await p.waitForFunction(()=>+document.querySelector('[data-stat=time]').textContent>.25)
   if(mission==='defend'){
     await p.keyboard.press('x')
     await p.waitForFunction(()=>+document.querySelector('[data-stat=rivalBoost]').textContent<2.45,{},{timeout:40000})
   }
   await p.keyboard.up('w')
   await shot(mission)
   await p.keyboard.press('Escape')
   await p.waitForSelector('#chase-map i')
 }
 await click('nav [data-mode=studio]')
 await p.waitForSelector('.hero')
 await shot('exit')
 console.log('Chase wake, offset, distance, switch, exit passed')
}finally{await done()}
