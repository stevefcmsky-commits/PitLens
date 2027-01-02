import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const {p,shot,go,done}=await setup('mcl/parts/rear-wing?solo=1&lang=en',['dist/index.html','msedge','cache/mclaren-h-wing'])
try{
  await p.waitForSelector('[data-do=wing-flip][aria-pressed=true]')
  assert.match(await p.locator('.wing-panel').innerText(),/MCL40 · H-wing/)
  assert.match(await p.locator('.wing-panel').innerText(),/180°/)
  await shot('h-closed')
  async function travel(percent,angle){
    await p.locator('#wing-progress').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},percent)
    await p.waitForFunction(expected=>Math.abs(Number((document.getElementById('flaps')?.getAttribute('transform')??'').match(/rotate\(([-\d.]+)/)?.[1])-expected)<.01,angle)
  }
  await travel(50,90);await shot('h-midway')
  await travel(100,180);await shot('h-straight')
  await p.click('[data-do=wing-normal]')
  await travel(100,-21);await shot('standard-demo')
  await p.click('[data-do=wing-flip]')
  await travel(100,180)
  await p.click('[data-do=share]')
  assert.match(new URL(await p.inputValue('#share-url')).hash,/#mcl\/parts\/rear-wing\?.*wing=100/)
  await p.click('[data-do=dismiss]')
  await go('mcl/compare/rear-wing?against=fer&solo=1&sheet=model&wing=100&view=hero&lang=en')
  await p.waitForSelector('[data-metric-table=model]')
  assert.match(await p.locator('table').innerText(),/H-wing · 180°/)
  await shot('compare-straight')
  await go('mcl/wind?speed=240&wing=0&lang=en')
  await p.waitForSelector('[data-aero="0"][aria-pressed=true]')
  await shot('wind-corner')
  await p.click('[data-aero="1"]')
  await p.waitForSelector('[data-aero="1"][aria-pressed=true]')
  await p.waitForTimeout(450)
  await shot('wind-straight')
  console.log('MCL40 H-wing inspection, conventional demo, compare, wind passed')
}finally{await done()}