import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'

const {p,go,act,shot,share,done}=await setup('haa/parts/halo?solo=1&split=90')
try{
  for(const id of ['haa','alp']){
    if(id==='alp')await go(id+'/parts/halo?solo=1&split=90')
    await p.waitForSelector('[data-do=solo][aria-pressed=true]')
    assert.equal(await p.getAttribute('[data-do=solo]','aria-pressed'),'true')
    await p.waitForTimeout(850)
    await shot(id+'-halo')
    assert.match(new URL(await share()).hash,new RegExp('^#'+id+'/parts/halo'))
    await go(id+'/lab/phone')
    await p.waitForSelector('#crew-radio')
    await act('seat')
    await p.waitForTimeout(850)
    await shot(id+'-driver')
    console.log(id,'Halo, shared view and driver seat OK')
  }
}finally{await done()}
