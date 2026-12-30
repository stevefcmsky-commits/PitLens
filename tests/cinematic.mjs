import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,go,click,shot,done}=await setup('haa/studio')
try{
  const film='#opening'
  assert.equal(await p.locator(film).count(),0)
  await click('.reel')
  for(let i=0;i<4;i++){
    await p.waitForSelector(film+'[data-shot="'+i+'"]')
    await p.waitForTimeout(300)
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
  await click(film+' button')
  await p.waitForSelector(film,{state:'detached'})
  await click('nav [data-mode=parts]')
  await p.waitForSelector('body[data-mode=parts]')
  console.log('Four shots, replay, reduced motion, autoplay, skip and teardown passed')
}finally{await done()}
