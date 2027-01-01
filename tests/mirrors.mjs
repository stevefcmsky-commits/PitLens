import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const {p,click,shot,done}=await setup('rbr/studio?test=driver&duel=sport&against=fer&grid=1&slot=1&course=circuit&seed=93374')
try{
  await p.waitForSelector('.duel-hud[data-cars="22"]')
  await p.waitForSelector('.seat-trim')
  const crop=async()=>{
    const {x,y,width}=await p.locator('#viewer').boundingBox()
    return sharp(await p.screenshot({scale:'css',clip:{x:x+width/2-160,y:y+17,width:320,height:40}})).removeAlpha().raw().toBuffer()
  }
  const change=(a,b)=>a.reduce((n,v,i)=>n+Math.abs(v-b[i]),0)/a.length
  await shot('p1')
  const first=await crop()
  await click('.seat-trim summary')
  await click('[data-mirrors]')
  await p.waitForTimeout(300)
  const off=await crop()
  assert.ok(change(first,off)>5,'magnified glass not visible')
  await click('[data-mirrors]')
  await click('.seat-trim summary')
  await click('.grid-lights')
  await p.waitForSelector('.grid-lights.armed')
  await p.keyboard.down('w')
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)>76,null,{timeout:55000})
  await p.keyboard.up('w')
  await shot('track')
  const on=await crop()
  assert.ok(change(first,on)>3,'rear image did not move')
  await p.keyboard.press('v')
  await p.waitForSelector('.seat-trim',{state:'detached'})
  await shot('outside')
  console.log('mirror display toggle, P1 to track moving pixels, exit',change(first,off).toFixed(1),change(first,on).toFixed(1))
}finally{await done()}
