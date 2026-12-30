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
  const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1440,height:830}},reducedMotion:'reduce'})
  if(url.protocol==='file:')await p.route(/^https?:/,route=>route.abort())
  p.setDefaultTimeout(25000)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message.slice(0,240));console.error(errors.at(-1))})
  p.on('console',m=>{if(m.type()==='error'&&/SHADER|WebGL|THREE/i.test(m.text()))errors.push(m.text().slice(0,240))})
  const click=selector=>mobile?p.tap(selector):p.click(selector)
  const count=n=>p.waitForSelector('body:not(.busy) .count-'+n)
  async function shot(name){
    if(!dir)return
    mkdirSync(dir,{recursive:true})
    await p.waitForTimeout(800)
    await sharp(await p.screenshot()).resize(mobile?393:1024).png().toFile(dir+'/'+name+'-'+channel+'.png')
  }
  const lineup=()=>p.locator('[data-car-view]').evaluateAll(items=>items.map(el=>el.dataset.carView))
  await p.goto(url.href+'#fer/compare?against=rbr',{timeout:60000})
  await p.waitForSelector('#loading',{state:'detached'})
  await count(2)
  assert.equal(await p.locator('tbody tr').count(),15)
  await shot('two')
  await p.selectOption('#comparison-part','rear-wing')
  await p.locator('#wing-travel').evaluate(el=>{el.value=50;el.dispatchEvent(new Event('input',{bubbles:true}))})
  assert.equal(await p.locator('[data-aero][aria-pressed=true]').count(),0)
  await shot('midway')
  await click('[data-aero="1"]')
  await shot('wings')
  for(const n of [3,4]){
    await click('.comparison-bar [data-do=add-car]')
    await count(n)
    await shot('wings'+n)
  }
  assert.equal(await p.isDisabled('.comparison-bar [data-do=add-car]'),true)
  for(const [i,id] of [[2,'wil'],[3,'haa'],[0,'rbr']]){
    await p.selectOption('[data-compare="'+i+'"]',id)
    await count(4)
  }
  assert.deepEqual(await lineup(),['rbr','fer','wil','haa'])
  assert.equal(await p.locator('thead th').count(),5)
  await click('[data-switch=haa]')
  await click('[data-metric=files]')
  await shot('files')
  await click('[data-do=sheet-size]')
  await shot('table')
  await click('[data-do=sheet-toggle]')
  await shot('closed')
  await click('[data-metric=model]')
  await click('[data-do=share]')
  const hash=new URL(await p.inputValue('#share-url')).hash
  console.log(channel,hash)
  assert.match(hash,/ddriver=/)
  await click('[data-do=dismiss]')
  await p.goto(url.href+hash)
  await p.reload()
  await p.waitForSelector('#loading',{state:'detached'})
  await count(4)
  assert.deepEqual(await lineup(),['rbr','fer','wil','haa'])
  await p.waitForSelector('[data-metric-table=model]')
  await p.waitForSelector('[data-aero="1"][aria-pressed=true]')
  await p.waitForSelector('[data-do=solo][aria-pressed=true]')
  await click('[data-do=solo]')
  await shot('installed')
  await click('[data-do=unselect]')
  await shot('fleet')
  await click('[data-do=explode]')
  await shot('split')
  await p.selectOption('#comparison-part','cockpit')
  await shot('cockpit')
  await p.locator('#explode').evaluate(el=>{el.value=40;el.dispatchEvent(new Event('input',{bubbles:true}))})
  await p.waitForSelector('[data-do=solo][aria-pressed=false]')
  await click('[data-remove-car="2"]')
  await count(3)
  await click('[data-remove-car="0"]')
  await count(2)
  assert.deepEqual(await lineup(),['fer','haa'])
  await click('nav [data-mode=studio]')
  await p.waitForSelector('.pin')
  assert.deepEqual(errors,[])
  console.log(channel,'comparison passed')
}finally{await browser.close()}
