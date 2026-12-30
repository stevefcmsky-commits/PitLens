import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,click,act,shot,done,share,mobile}=await setup('haa/lab/engineer')
try{
 const modes=['engineer','phone','freeze','photo','chase','setup','incident','build']
 for(const mode of modes){
   if(mode!=='engineer'){
     if(mobile)await p.selectOption('#lab-menu',mode)
     else await click('.lab-tabs [data-experiment='+mode+']')
   }
   await p.waitForSelector('body:not(.busy) #stage[data-experiment='+mode+']')
   assert.ok((await share()).includes('/lab/'+mode))
   await shot(mode)
   if(mode==='phone'){
     await act('seat')
     await p.keyboard.down('w')
     await p.waitForFunction(()=>Number(document.querySelector('#crew-speed').textContent)>5)
     await p.keyboard.up('w')
     await shot('driver')
   }
 }
 await click('nav [data-mode=studio]')
 await p.waitForSelector('.hero')
 console.log('All eight workshop scenes and share links passed')
}finally{await done()}