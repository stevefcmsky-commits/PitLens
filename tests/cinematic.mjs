import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,go,click,shot,done}=await setup('fer/studio')
try{
  const film='#opening'
  assert.equal(await p.locator(film).count(),0)
  await click('.reel')
  for(let i=0;i<10;i++){
    await p.waitForFunction(i=>Number(document.querySelector('#opening')?.style.getPropertyValue('--progress')??1)>=i*.1,i)
    assert.ok(await p.isVisible('#opening'))
    await shot('shot'+i)
  }
  await p.waitForSelector(film,{state:'detached'})
  await shot('end')
  await click('.reel')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator(film).count(),0)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.goto('about:blank')
  await go('')
  await p.waitForSelector(film)
  assert.equal(await p.textContent('.driver strong'),'44')
  assert.equal(await p.textContent('h1'),'SF-26')
  await click(film+' button')
  await p.waitForSelector(film,{state:'detached'})
  await click('nav [data-mode=parts]')
  await p.waitForSelector('body[data-mode=parts]')
  console.log('One continuous take, replay, reduced motion, autoplay, skip and teardown passed')
}finally{await done()}
