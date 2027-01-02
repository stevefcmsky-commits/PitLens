import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,act,adjust,share,shot,go,done}=await setup('mcl/lab/photo?weather=rain&rainIntensity=0')
const levels=async()=>[...(await p.locator('#studio-surface-level').textContent()).matchAll(/(\d+)%/g)].map(x=>+x[1])
try{
  await p.waitForTimeout(700)
  assert.equal((await levels())[0],0)
  await adjust('rainIntensity',100)
  await p.waitForFunction(()=>+document.querySelector('#studio-surface-level').textContent.match(/(\d+)%/)[1]>5)
  await shot('heavy-rain')
  await adjust('rainIntensity',20)
  assert.match(await share(),/rainIntensity=20/)
  await go('mcl/lab/photo?weather=snow&snowIntensity=0')
  await p.waitForTimeout(700)
  assert.equal((await levels())[1],0)
  await adjust('snowIntensity',100)
  await p.waitForFunction(()=>+Array.from(document.querySelector('#studio-surface-level').textContent.matchAll(/(\d+)%/g))[1][1]>5)
  await shot('heavy-snow')
  await adjust('snowIntensity',15)
  assert.match(await share(),/snowIntensity=15/)
  await act('rain')
  assert.equal(await p.locator('[data-dial=rainIntensity]').count(),1)
  console.log('Photo weather strength: zero precipitation, adjustable rain/snow, accumulation and saved settings verified')
}finally{await done()}
