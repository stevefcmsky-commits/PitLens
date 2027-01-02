import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'

const {p,go,click,shot,done,mobile}=await setup('fer/studio?lang=en')
async function ready(){
  await p.waitForSelector('.wheel-guide')
  await p.waitForFunction(()=>document.querySelectorAll('.wg-control').length>=20&&[...document.querySelectorAll('.wg-control')].every(e=>e.style.transform.includes('translate(')))
  assert.equal(await p.locator('.wg-picker').inputValue(),'p4','Direct entry must open free interaction rather than a forced mission')
}
async function firstControl(){
  const element=p.locator('.wg-control').first()
  if(mobile)await element.tap();else await element.click()
  assert.equal(await element.getAttribute('data-selected'),'true')
  assert.match(await p.locator('.wg-picker').inputValue(),/^0$/)
  assert.ok(await p.locator('.wg-reading b').textContent())
}
async function assertParts(){
  await p.waitForSelector('body[data-mode=parts]')
  assert.equal(await p.locator('[data-layer=wheel]').getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('[data-do=only]').getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('#stage.guided').count(),0)
}
try{
  if(!mobile){
    // A rear elevated camera exposes the actual steering wheel behind the halo.
    // Click its geometry rather than an overlay or a synthetic action.
    await click('[data-view=rear]')
    await p.waitForTimeout(350)
    await p.mouse.move(825,360)
    await p.mouse.down()
    await p.mouse.move(875,480,{steps:12})
    await p.mouse.up()
    await p.waitForTimeout(500)
    await p.mouse.move(700,333)
    await p.mouse.wheel(0,-1100)
    await p.waitForTimeout(700)
    await p.mouse.click(703,332)
    await ready();await firstControl();await shot('showroom-physical-control')
    await click('[data-guide=exit]')
    await p.waitForSelector('body[data-mode=studio]')
    assert.equal(await p.locator('#stage.guided').count(),0)
    assert.equal(await p.locator('[data-view][aria-pressed=true]').count(),0,'Free orbit survives Back')
  }
  const ids=await p.locator('.garage [data-car]').evaluateAll(list=>list.map(el=>el.dataset.car))
  assert.equal(ids.length,11)
  for(const id of process.env.PITLENS_WHEEL_SHORT?['fer']:ids){
    await go(id+'/parts/cockpit?solo=1&layer=wheel&only=1&lang=en')
    await p.waitForSelector('[data-layer=wheel][aria-pressed=true]')
    await p.waitForTimeout(450)
    // Actual LCD face of the isolated wheel, no DOM hotspot.
    const box=await p.locator('#overlay').boundingBox()
    const x=box.x+box.width*.5,y=box.y+box.height*.42
    if(mobile)await p.touchscreen.tap(x,y)
    else await p.mouse.click(x,y)
    await ready();await firstControl()
    if(id==='fer'||id==='haa'||id==='alp')await shot(id+'-direct')
    await click('[data-guide=exit]')
    await assertParts()
    await click('nav [data-mode=studio]')
    await p.waitForSelector('body[data-mode=studio]')
    await click('.hero [data-do=wheel-guide]')
    await ready()
    await p.keyboard.press('Escape')
    await p.waitForSelector('body[data-mode=studio]')
    assert.equal(await p.locator('.wheel-guide').count(),0)
    assert.equal(await p.locator('.garage [data-car='+id+']').getAttribute('aria-pressed'),'true')
    console.log(id+' physical wheel / free-control / same-car return passed')
  }
  if(!mobile){
    await p.setViewportSize({width:393,height:852})
    await go('fer/studio?lang=en')
    await click('.hero [data-do=wheel-guide]')
    await ready()
    await firstControl()
    await shot('mobile-wheel-direct')
    await click('[data-guide=exit]')
    await p.waitForSelector('body[data-mode=studio]')
    await go('fer/parts/cockpit?solo=1&layer=wheel&only=1&lang=en')
    await click('[data-do=wheel-guide]')
    await ready()
    await click('[data-guide=exit]')
    await assertParts()
  }
  console.log('Direct interactive wheel, responsive access and preserved source context verified')
}finally{await done()}

