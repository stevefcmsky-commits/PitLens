import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const [target='dist/index.html',channel='msedge',dir]=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel})
try{
  const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1500,height:940}},reducedMotion:'reduce'})
  if(url.protocol==='file:')await p.route(/^https?:/,r=>r.abort())
  p.setDefaultTimeout(25000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,200)))
  const click=s=>mobile?p.tap(s):p.click(s)
  async function shot(name){
    if(!dir)return
    mkdirSync(dir,{recursive:true})
    await p.waitForTimeout(1150)
    await sharp(await p.screenshot()).resize(mobile?393:1170).png().toFile(dir+'/'+name+'.png')
  }
  await p.goto(url.href+'#wil/parts/v6',{timeout:65000})
  await p.waitForSelector('#loading',{state:'detached'})
  await click('[data-do=solo]')
  assert.equal(await p.inputValue('#split'),'90')
  await shot('v6')
  await click('[data-do=spread]')
  assert.equal(await p.inputValue('#split'),'100')
  await click('[data-do=spread]')
  assert.equal(await p.inputValue('#split'),'0')
  await p.locator('#split').evaluate(el=>{el.value=82;el.dispatchEvent(new Event('input',{bubbles:true}))})
  await click('[data-layer=valve]')
  await click('[data-do=only]')
  await click('[data-do=drive]')
  const frame=async()=>p.screenshot({clip:await p.locator('#overlay').boundingBox()})
  await p.waitForTimeout(1200)
  const first=await frame()
  await p.waitForTimeout(425)
  assert.notDeepEqual(await frame(),first)
  await click('[data-do=drive]')
  await shot('valves')
  await click('[data-do=share]')
  const hash=new URL(await p.inputValue('#share-url')).hash
  console.log(channel,hash)
  assert.match(hash,/split=82&layer=valve&only=1/)
  await click('[data-do=dismiss]')
  await p.goto(url.href+hash)
  await p.reload()
  await p.waitForSelector('#loading',{state:'detached'})
  await p.waitForSelector('[data-do=only][aria-pressed=true]')
  await click('[data-layer=cam]')
  await shot('cams')
  await click('[data-layer=injection]')
  assert.equal(await p.getAttribute('[data-do=only]','aria-pressed'),'true')
  assert.match(await p.locator('.inspection').innerText(),/350 bar/)
  await shot('injection')
  await click('[data-layer=""]')
  assert.equal(await p.inputValue('#split'),'82')
  for(const [part,layer,n] of [['brakes','disc',5],['turbo','rotor',5],['electric','coils',5],['gearbox','selector',8],['battery','modules',6],['sidepods','core',4]]){
    await p.goto(url.href+'#wil/parts/'+part+'?solo=1&split=90')
    await p.waitForSelector('[data-layer='+layer+']')
    assert.equal(await p.locator('[data-layer]').count(),n+1)
    assert.ok(await p.locator('.inspection').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(part==='brakes'){
      await shot('brakes')
      await p.waitForTimeout(1200)
      const box=await p.locator('#overlay').boundingBox()
      // Probe the rendered disc and hub, not just the textual component list.
      for(const u of [.318,.38,.45,.27,.47,.4,.33,.54]){
        await p.mouse.click(box.x+u*box.width,box.y+.5*box.height)
        if(await p.locator('[data-do=only]').count())break
      }
      assert.ok(await p.locator('[data-do=only]').count(),'mesh pick')
      await click('[data-layer=""]')
    }
    await click('[data-layer='+layer+']')
    await click('[data-do=only]')
    await shot(part+'-'+layer)
    await click('[data-do=only]')
    if(part==='sidepods'){
      await click('[data-layer=""]')
      await shot('sidepods')
    }
  }
  await click('[data-do=solo]')
  await p.waitForSelector('#explode')
  await click('[data-car=haa]')
  await p.waitForSelector('body:not(.busy) [data-car=haa][aria-pressed=true]')
  await click('[data-do=solo]')
  await p.waitForSelector('[data-layer=duct]')
  await click('[data-layer=duct]')
  await click('[data-do=only]')
  await shot('haa-duct')
  await p.goto(url.href+'#alp/parts/engine-cover?solo=1&split=90')
  await p.waitForSelector('[data-layer=inlet]')
  await shot('alp-intake')
  assert.deepEqual(errors,[])
  console.log(channel,'all 7 assemblies, motion, mesh picking, sharing, limits and reset passed')
}finally{await browser.close()}
