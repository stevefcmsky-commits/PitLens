import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,act,shot,click,done}=await setup('wil/lab/phone')
try{
 const teams=await p.locator('#lab-team option').evaluateAll(o=>o.map(t=>[t.value,t.textContent.split(' ·')[0]]))
 assert.equal(teams.length,11)
 for(const [id,car] of teams){
   await p.selectOption('#lab-team',id)
   await p.waitForFunction(c=>document.querySelector('#crew-radio')?.textContent.startsWith(c)&&!document.body.classList.contains('busy'),car)
   await act('seat')
   await p.keyboard.down('w')
   await p.waitForFunction(()=>Number(document.querySelector('#crew-speed').textContent)>8)
   await p.keyboard.up('w')
   await shot(id+'-seat')
   await act('seat')
   await click('.lab-tabs [data-experiment=build]')
   await act('select','2')
   await act('fit')
   await p.waitForSelector('[data-act=select][data-value="2"]:disabled')
   await shot(id+'-engine')
   await click('.lab-tabs [data-experiment=phone]')
   await p.waitForSelector('#crew-radio')
   console.log(id,car,'OK')
 }
 await click('nav [data-mode=studio]')
 await p.waitForSelector('.hero')
}finally{await done()}