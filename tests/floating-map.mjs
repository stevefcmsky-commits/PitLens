import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const {p,shot,done}=await setup('fer/studio?test=tcam&lang=en')
const verify=async()=>{
 const state=await p.locator('#stand button.course-map').evaluate(el=>{
  const style=getComputedStyle(el),canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d')
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data
  let clear=0,marked=0
  for(let i=3;i<data.length;i+=4){if(data[i]===0)clear++;if(data[i]>200)marked++}
  return {bg:style.backgroundColor,border:style.borderTopWidth,shadow:style.boxShadow,clear:clear/(data.length/4),marked,corner:data[3],width:el.clientWidth}
 })
 assert.equal(state.bg,'rgba(0, 0, 0, 0)');assert.equal(state.border,'0px');assert.equal(state.shadow,'none')
 assert.equal(state.corner,0);assert.ok(state.clear>.75,'map has no opaque plate');assert.ok(state.marked>500,'track outline and markers present');assert.ok(state.width>=44,'touch area accessible')
 return state
}
try{
 await p.waitForSelector('#stand button.course-map');await p.keyboard.down('w');await p.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>70)
 console.log('T-Cam transparency',await verify());await shot('floating-map-tcam');await p.keyboard.up('w')
 await p.keyboard.press('v');await p.keyboard.press('v');await p.waitForFunction(()=>document.querySelector('#stage')?.dataset.driveView==='cockpit')
 console.log('Cockpit transparency',await verify());await shot('floating-map-cockpit')
 await p.locator('#stand button.course-map').click();await p.waitForSelector('.route-menu[open]');await p.keyboard.press('Escape');await p.waitForSelector('.route-menu[open]',{state:'hidden'})
 await p.setViewportSize({width:393,height:852});await p.waitForTimeout(350);console.log('Mobile transparency',await verify());await shot('floating-map-mobile')
 await p.locator('#stand button.course-map').click();await p.waitForSelector('.route-menu[open]')
 console.log('Transparent floating minimap and accessible route dialog tested.')
}finally{await done()}
