import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const target=process.argv[2]??'dist/index.html'
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(target)
const transport=process.argv[4]??'manual'
const mobile=process.argv.includes('--mobile')
const dir=process.argv[3]??'cache/online-race'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const errors=[]
const open=async (hash,touch=false)=>{
  const context=await browser.newContext({viewport:touch?{width:844,height:390}:{width:1440,height:900},reducedMotion:'reduce',isMobile:touch,hasTouch:touch})
  await context.addInitScript(()=>{localStorage.setItem('pitlens-audio','off')})
  const page=await context.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(25000)
  url.hash=hash
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000})
  await page.waitForSelector('#loading',{state:'detached',timeout:60000})
  await page.waitForSelector('#stage.online-stage')
  return page
}
const act=(p,name)=>p.locator('#panel [data-act="'+name+'"]').click()
const code=async p=>{
  await p.waitForFunction(()=>document.querySelector('#race-signal-out')?.value?.length>100)
  return p.locator('#race-signal-out').inputValue()
}
try{
  const host=await open('fer/lab/online?lead=rbr&seed=12345&lang=en')
  await host.locator('[data-dial=laps]').selectOption('3')
  await act(host,'track')
  await host.locator('[name=track-name]').fill('Paddock Test GP')
  await host.locator('[data-track-run]').click()
  await host.waitForFunction(()=>document.querySelector('[data-online=track-name]')?.textContent==='Paddock Test GP')
  assert.match(await host.textContent('.online-track'),/3 LAPS/)
  await host.screenshot({path:dir+'/lobby-custom.png'})
  await act(host,transport==='relay'?'relay':'create')
  const invite=await host.locator('#race-invite').inputValue()
  const hash=new URL(invite).hash
  const qp=new URLSearchParams(hash.split('?')[1])
  assert.equal(qp.get('laps'),'3');assert.equal(JSON.parse(qp.get('design')).name,'Paddock Test GP')
  if(transport!=='manual')await host.waitForFunction(()=>document.querySelector('.online-status b')?.textContent==='Waiting for opponent',null,{timeout:25000})
  const guest=await open(hash,mobile)
  assert.equal(await guest.textContent('[data-online=track-name]'),'Paddock Test GP')
  assert.match(await guest.textContent('.online-track'),/3 LAPS/)
  assert.equal(await guest.locator('#lab-team').isDisabled(),true)
  assert.equal(await guest.locator('[data-dial=laps]').count(),0)
  if(transport==='manual'){
    await act(host,'manual');await act(host,'offer')
    const offer=await code(host)
    await act(guest,'manual');await guest.locator('[data-dial=signal]').fill(offer)
    await act(guest,'answer')
    const answer=await code(guest)
    await host.locator('[data-dial=signal]').fill(answer);await act(host,'accept')
  }else await guest.locator('#panel [data-act="'+(transport==='relay'?'relay':'connect')+'"]').first().click()
  await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-verified=true]',{timeout:35000})))
  await Promise.all([host,guest].map(p=>p.waitForFunction(()=>document.querySelector('[data-online=connection]')?.textContent.includes(' ms'))))
  // Re-selecting the current tab must preserve both the peer and room, not
  // recreate the experiment from its public shareable configuration.
  await host.locator('nav [data-mode=lab]').click()
  await guest.locator('nav [data-mode=lab]').click()
  await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-verified=true]')))
  await host.screenshot({path:dir+'/connected.png'})
  await act(host,'ready');await act(guest,'ready')
  await host.waitForSelector('[data-act=start]:enabled')
  await act(host,'start')
  await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-state=countdown]')))
  await host.screenshot({path:dir+'/countdown.png'})
  await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-state=race]')))
  // The two browsers have separate keyboard state, not an injected remote AI driver.
  await host.keyboard.down('w')
  await host.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineSpeed>40)
  await guest.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineRivalSpeed>35)
  await host.keyboard.up('w')
  if(mobile){
    const cdp=await guest.context().newCDPSession(guest)
    const gas=await guest.locator('[data-hold=gas]').boundingBox(),brake=await guest.locator('[data-hold=brake]').boundingBox(),steer=await guest.locator('[data-hold=right]').boundingBox()
    assert.ok(gas&&brake&&steer&&gas.width>=44&&brake.width>=44&&steer.width>=44)
    const point=(b,id)=>({x:b.x+b.width/2,y:b.y+b.height/2,id})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(gas,1)]})
    await guest.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineSpeed>40)
    await host.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineRivalSpeed>35)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(gas,1),point(steer,2)]})
    await guest.waitForSelector('[data-hold=right][aria-pressed=true]')
    await guest.screenshot({path:dir+'/landscape-touch.png'})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(brake,3)]})
    await guest.waitForSelector('[data-hold=brake][aria-pressed=true]')
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    await guest.keyboard.down('w')
    await guest.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineSpeed>40)
    await host.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineRivalSpeed>35)
    await guest.keyboard.up('w')
  }
  // First-lap and race clocks use the same synchronized wall time, even
  // when the renderer is too slow to integrate every millisecond of physics.
  for(const page of [host,guest]){
    const timing=await page.evaluate(()=>{
      const hud=document.querySelector('.online-hud')
      const stamp=k=>hud.querySelector('[data-online="'+k+'"]').textContent
      const parse=s=>{const [m,sec]=s.split(':');return 60*Number(m)+Number(sec)}
      const bounds=[...hud.querySelectorAll('.online-position,.online-time,.online-dash')].map(e=>e.getBoundingClientRect().toJSON())
      const outer=hud.getBoundingClientRect()
      const mapBox=document.querySelector('#overlay button.course-map').getBoundingClientRect(),inputBox=document.querySelector('#lab-deck>.drive-input-panel')?.getBoundingClientRect()
      const mapClear=!inputBox||mapBox.bottom<=inputBox.top+.5||mapBox.right<=inputBox.left||mapBox.left>=inputBox.right
      return {lap:parse(stamp('time')),race:parse(stamp('race-time')),cells:hud.querySelectorAll('[data-online-split]').length,
        active:hud.querySelector('[data-online-split="1"]').dataset.state,
        revs:hud.querySelector('.online-revs i').style.clipPath,
        map:getComputedStyle(document.querySelector('#overlay button.course-map')).backgroundColor,
        mapClear, fits:bounds.every(b=>b.x>=outer.x&&b.y>=outer.y&&b.right<=outer.right+.5&&b.bottom<=outer.bottom+.5),
        clear:bounds.every((a,i)=>bounds.every((b,j)=>i===j||a.right<=b.x||a.x>=b.right||a.bottom<=b.y||a.y>=b.bottom))}
    })
    assert.ok(Math.abs(timing.lap-timing.race)<=.002,JSON.stringify(timing))
    assert.equal(timing.cells,3);assert.equal(timing.active,'running')
    assert.ok(timing.revs.startsWith('inset('))
    assert.equal(timing.map,'rgba(0, 0, 0, 0)');assert.ok(timing.fits&&timing.clear&&timing.mapClear,JSON.stringify(timing))
    console.log('Measured HUD',JSON.stringify(timing))
  }

  await host.screenshot({path:dir+'/race-host.png'})
  await guest.screenshot({path:dir+'/race-guest.png'})
  assert.ok(+await host.locator('#stage').getAttribute('data-online-rival-progress')>4)
  assert.ok(+await guest.locator('#stage').getAttribute('data-online-rival-progress')>4)
  await guest.keyboard.press('c')
  if(mobile)await guest.locator('#lab-deck [data-act=quit]').tap();else await act(guest,'stop')
  await host.waitForSelector('#stage[data-online-state=aborted]')
  await host.screenshot({path:dir+'/disconnected.png'})
  assert.deepEqual(errors,[])
  console.log('Two independent Edge browser contexts: custom track and 3 laps, '+transport+' transport, clock sync, ready/start, both inputs and reciprocal car motion, disconnect abort all verified.')
}finally{await browser.close()}

