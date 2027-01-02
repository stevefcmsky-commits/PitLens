import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const target=pathToFileURL(resolve('dist/index.html')).href
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const out='cache/race-strategy-online'
mkdirSync(out,{recursive:true})
const errors=[]
async function open(hash,mobile=false){
  const c=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1440,height:883},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  await c.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  const p=await c.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(30000)
  await p.goto(target+'#'+hash,{timeout:90000})
  await p.waitForSelector('#loading',{state:'detached',timeout:60000})
  return p
}
const action=(p,id)=>p.locator('#panel [data-act='+id+']').click()
const code=async p=>{await p.waitForFunction(()=>document.querySelector('#race-signal-out')?.value.length>100);return p.locator('#race-signal-out').inputValue()}
try{
  const host=await open('fer/lab/online?seed=12345&laps=3&lead=rbr&lang=en')
  await host.selectOption('[data-dial=weather]','light')
  await host.waitForFunction(()=>document.querySelector('[data-dial=weather]')?.value==='light')
  await host.selectOption('[data-dial=time]','16')
  await host.waitForFunction(()=>document.querySelector('[data-dial=time]')?.value==='16')
  await action(host,'create')
  const invite=await host.locator('#race-invite').inputValue(),params=new URLSearchParams(new URL(invite).hash.split('?')[1])
  assert.equal(params.get('weather'),'light');assert.equal(params.get('time'),'16')
  const guest=await open(new URL(invite).hash.slice(1),true)
  await action(host,'manual');await action(host,'offer')
  const offer=await code(host)
  await action(guest,'manual');await guest.locator('[data-dial=signal]').fill(offer);await action(guest,'answer')
  const answer=await code(guest)
  await host.locator('[data-dial=signal]').fill(answer);await action(host,'accept')
  await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-verified=true]')))
  await Promise.all([host,guest].map(p=>p.waitForSelector('[data-act=ready]:enabled')))
  await action(host,'ready');await action(guest,'ready')
  await host.waitForSelector('[data-act=start]:enabled');await action(host,'start')
  await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-state=race]')))
  for(const p of [host,guest]){
    const strategy=p.locator('.race-strategy')
    await strategy.waitFor()
    await p.waitForFunction(()=>document.querySelector('.race-strategy')?.dataset.hour==='16')
    assert.equal(await strategy.getAttribute('data-water'),'37')
    assert.match(await p.locator('[data-strategy-weather]').textContent(),/^RAIN/)
  }
  await host.selectOption('[data-strategy-next]','wet')
  await host.click('[data-strategy-box]')
  await host.keyboard.down('w')
  await host.waitForFunction(()=>+document.querySelector('.race-strategy').dataset.wear>0)
  await guest.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineRivalSpeed>30)
  await host.keyboard.up('w')
  assert.equal(await host.locator('.race-strategy').getAttribute('data-phase'),'requested')
  assert.equal(await guest.locator('.race-strategy').getAttribute('data-phase'),'idle')
  for(const p of [host,guest]){
    const dash=p.locator('.online-dash');assert.equal(await dash.locator('.rev-segment').count(),24)
    const rpm=+((await dash.locator('[data-online=rpm]').textContent()).replaceAll(',',''))
    const lit=await dash.locator('.rev-segment.lit').count()
    assert.ok(Math.abs(lit-Math.round(24*Math.min(1,rpm/12000)))<=1,'RPM arc follows measured engine speed')
    const energy=+((await dash.locator('[data-online=energy]').textContent()).replace('%',''))
    const arc=parseFloat(await dash.locator('.online-ers-arc').evaluate(el=>el.style.strokeDasharray))
    assert.ok(Math.abs(energy-arc)<2,'ERS arc follows measured battery')
    const bounds=await dash.boundingBox();assert.ok(bounds.width/bounds.height>1.03&&bounds.width/bounds.height<1.14)
    assert.ok(bounds.x>=0&&bounds.x+bounds.width<=p.viewportSize().width)
  }
  await host.screenshot({path:out+'/host.png'});await guest.screenshot({path:out+'/guest.png'})
  assert.deepEqual(errors,[])
  console.log('PASS two independent browsers: invite and handshake share light-rain 37% wetness and 16:00, live tyre wear rises, pit request remains local and remote motion synced.')
}finally{await browser.close()}
