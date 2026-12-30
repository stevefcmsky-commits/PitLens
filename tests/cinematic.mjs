import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,go,click,shot,done}=await setup('fer/studio')
try{
  const film='#opening'
  assert.equal(await p.locator(film).count(),0)
  await click('.reel')
  await shot('ready')
  assert.equal(await p.textContent('.launch-meter b'),'000')
  assert.equal(await p.textContent('.team-wall'),'FERRARI')
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.textContent('h1'),'SF-26')
  await click('[data-launch]')
  const peak=p.waitForFunction(()=>Number(document.querySelector('.launch-meter b')?.textContent)>130)
  for(const i of [0,2,4,6,8]){
    await p.waitForFunction(i=>Number(document.querySelector('#opening')?.style.getPropertyValue('--progress')??1)>=i*.1,i)
    assert.ok(await p.isVisible('#opening'))
    await shot('shot'+i)
  }
  await p.waitForSelector(film,{state:'detached'})
  await peak
  await shot('end')
  assert.equal(await p.locator('.team-wall,[inert]').count(),0)
  await click('.reel')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator(film).count(),0)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.goto('about:blank')
  await go('')
  await p.waitForSelector(film)
  assert.equal(await p.textContent('.driver strong'),'44')
  assert.equal(await p.textContent('h1'),'SF-26')
  await p.keyboard.down('Space')
  await p.waitForFunction(()=>Number(document.querySelector('.launch-meter b')?.textContent)>30)
  await p.keyboard.up('Space')
  await click('[data-skip]')
  await p.waitForSelector(film,{state:'detached'})
  await click('nav [data-mode=parts]')
  await p.waitForSelector('body[data-mode=parts]')
  console.log('One continuous take, replay, reduced motion, Space, click, skip and teardown passed')
}finally{await done()}
