import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const {p,done}=await setup('fer/studio?test=tcam&course=sprint&seed=12345&lang=en')
const state=async(mode,pos)=>p.waitForFunction(([mode,pos])=>{const s=document.querySelector('#stage');return s?.dataset.aeroMode===mode&&s?.dataset.aeroPosition===pos},[mode,pos])
try{
 await state('auto','corner')
 await p.keyboard.down('w');await state('auto','straight')
 await p.keyboard.down('s');await state('auto','corner');await p.keyboard.up('s');await p.keyboard.up('w')
 await p.keyboard.press('x');await state('manual','straight')
 await p.keyboard.press('Shift+X');await state('auto','corner')
 console.log('Real browser default auto wing, straight opening, braking closure, X override and Shift+X restore passed.')
}finally{await done()}
