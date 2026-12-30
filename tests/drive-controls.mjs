import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const {p,shot,click,go,done}=await setup('haa/studio?test=driver')
const heading=selector=>p.locator(selector).evaluate(el=>Number(el.textContent.match(/\d+/)?.[0]))
async function turnRight(){
  const box=await p.locator('#overlay').boundingBox()
  const cx=box.x+box.width/2,cy=box.y+box.height*.65
  const radius=box.height*.19
  await p.mouse.move(cx+radius,cy)
  await p.mouse.down()
  for(let i=1;i<=12;i++)await p.mouse.move(cx+radius*Math.cos(.1*i),cy+radius*Math.sin(.1*i))
}
try{
  await p.waitForSelector('.driving')
  await turnRight()
  await p.waitForFunction(()=>parseInt(document.querySelector('[data-angle]').textContent.slice(2))>20)
  assert.equal(await heading('[data-heading]'),0,'turning at rest must not spin the chassis')
  await p.keyboard.down('w')
  await p.waitForFunction(()=>parseInt(document.querySelector('[data-heading]').textContent.match(/\d+/)[0])>16)
  // Test free steering recovery. Holding full power through the screenshot
  // delay can carry the car across a split-grip edge with rear wheelspin.
  await p.keyboard.up('w')
  await shot('drag')
  await p.mouse.up()
  await p.waitForFunction(()=>document.querySelector('[data-angle]').textContent==='0°')
  // Rack centring precedes yaw decay. Observe the settled direction over
  // successive rendered frames instead of expecting a snap to zero yaw.
  const released=await heading('[data-heading]')
  assert.ok(released>16&&released<175)
  await p.waitForTimeout(860)
  const course=await heading('[data-heading]')
  assert.ok(Math.abs(course-released)<16,'the car should settle after steering is released')
  await p.waitForTimeout(490)
  assert.ok(Math.abs(await heading('[data-heading]')-course)<=1,'heading lost after settling')
  await click('[data-rig=seat]')
  await p.keyboard.down('s')
  await p.waitForFunction(()=>document.querySelector('[data-speed]').textContent==='0')
  await p.keyboard.up('s')
  await shot('halt')
  await click('[data-rig=pit]')
  await p.waitForSelector('[data-stop=manual]')
  await click('#wheel-stations [data-stop=leave]')
  await p.waitForFunction(()=>document.querySelector('[data-heading]').textContent.includes('000'))
  await click('[data-do=end-test]')
  assert.equal(await p.locator('.course-map').count(),0)
  await go('alp/lab/phone')
  await p.waitForSelector('#crew-heading')
  await click('[data-act=seat]')
  await p.keyboard.down('w')
  await p.keyboard.down('a')
  await p.waitForFunction(()=>document.querySelector('#crew-heading').textContent.match(/\d+/)[0]>270)
  await p.keyboard.up('a')
  await p.waitForTimeout(700)
  assert.ok(await heading('#crew-heading')>180)
  await p.keyboard.up('w')
  await shot('linked')
  console.log('Cockpit drag, stopped steering, sustained heading, pit reset and linked driving passed')
}finally{await done()}
