import {chromium,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [target='dist/index.html',dest='cache/s24/steering',subset='wil,vca,haa']=process.argv.slice(2)
const url=target.startsWith('https:')?new URL(target):pathToFileURL(target)
mkdirSync(dest,{recursive:true})
const browser=await chromium.launch({channel:'msedge'})
try{
 for(const mobile of [false,true]){
  const p=await browser.newPage({...mobile?devices['Pixel 7']:{viewport:{width:1420,height:860}},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(16000)
  const click=s=>mobile?p.tap(s):p.click(s)
  const shot=async name=>sharp(await p.screenshot()).resize(mobile?411:1000).png().toFile(dest+'/'+name+(mobile?'-touch':'')+'.png')
  const ids=subset.split(',')
  await p.goto(url.href+'#'+ids[0]+'/parts/cockpit?solo=1&layer=wheel&only=1',{timeout:70000})
  await p.waitForSelector('#loading',{state:'detached'})
  await click('[data-do=wheel-test]')
  await p.waitForSelector('#stand')
  const cdp=await p.context().newCDPSession(p)
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  for(const id of ids){
    if(id!==ids[0])await click('[data-car='+id+']')
    await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
    await p.waitForSelector('#stand')
    await p.waitForTimeout(480)
    const r=await p.locator('#overlay').boundingBox()
    const x=r.x+r.width/2,y=r.y+r.height/2
    const gas=await p.locator('[data-hold=gas]').boundingBox()
    const pedal={x:gas.x+gas.width/2,y:gas.y+gas.height/2,id:1}
    const radius=mobile?81:133
    const rim=t=>({x:x+radius*Math.cos(t),y:y+radius*Math.sin(t),id:2})
    if(mobile){
      await touch('touchStart',pedal)
      await touch('touchStart',pedal,rim(0))
    }else{
      await p.keyboard.down('w')
      await p.mouse.move(x+radius,y)
      await p.mouse.down()
    }
    for(let n=1;n<=10;n++){
      const pos=rim(n*.115)
      if(mobile)await touch('touchMove',pedal,pos)
      else await p.mouse.move(pos.x,pos.y)
    }
    await p.waitForTimeout(660)
    await shot(id+'-held')
    const a=await p.innerText('[data-angle]'), speed=+await p.innerText('[data-speed]')
    console.log(mobile?'touch':'desktop',id,a,speed)
    assert.ok(a.includes('→')&&parseFloat(a.split(' ')[1])>42&&speed>0)
    if(mobile)await touch('touchEnd')
    else{await p.mouse.up();await p.keyboard.up('w')}
    await p.waitForFunction(()=>document.querySelector('[data-angle]').textContent==='0°')
    await p.waitForSelector('[data-hold=gas][aria-pressed=false]')
    await p.waitForTimeout(200)
    await shot(id+'-centre')
    assert.deepEqual(errors,[])
  }
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#stand').count(),0)
  await p.close()
 }
}finally{await browser.close()}
