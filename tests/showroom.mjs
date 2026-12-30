import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,click,mobile,done,shot}=await setup('fer/studio')
try{
  const ids=await p.locator('.garage [data-car]').evaluateAll(list=>list.map(el=>el.dataset.car))
  assert.equal(ids.length,11)
  for(const id of ids){
    await click('[data-car='+id+']')
    await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
    await p.waitForSelector('#pins:not([hidden]) .lead:not([hidden])')
    const points=await p.locator('#pins .pin').evaluateAll(pins=>pins.map(pin=>{
      const r=pin.getBoundingClientRect()
      return [pin.dataset.part,document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')?.dataset.part]
    }))
    assert.equal(points.length,id==='fer'?5:4)
    for(const [part,target] of points)assert.equal(target,part,id+' '+part)
    if(!mobile)await p.mouse.move(8,12)
    await shot(id)
    const pin='#pins [data-part=front-wing]'
    if(!mobile){
      await p.hover(pin)
      await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#pins .lead span')).opacity)>.95)
    }
    await click(pin)
    await p.waitForSelector('body[data-mode=parts]')
    assert.ok(await p.locator('#panel').innerText())
    await click('nav [data-mode=studio]')
  }
  console.log('Showroom markers and component navigation passed on all 11 cars')
}finally{await done()}
