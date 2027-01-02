import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

const target=pathToFileURL(resolve('dist/index.html')).href
const baseline=process.argv.includes('--baseline')
const browser=await chromium.launch({channel:'msedge'})
const failures=[]
const assertCase=(value,label)=>{console.log(value?'PASS':'FAIL',label);if(!value)failures.push(label)}
const setup=async(viewport,mobile=false)=>{
  const page=await browser.newPage({viewport,reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile})
  const errors=[]
  page.setDefaultTimeout(25000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  const go=async(hash)=>{
    await page.goto(target+'#'+hash,{waitUntil:'domcontentloaded',timeout:90000})
    await page.waitForSelector('#loading',{state:'detached',timeout:55000})
    await page.waitForSelector('body:not(.busy)')
  }
  return {page,go,errors}
}
const invite='rbr/lab/online?lead=fer&seed=12345&room=0123456789abcdef0123&key=0123456789abcdef0123456789abcdef&laps=3&lang=en'
try{
  const {page:p,go,errors}=await setup({width:1440,height:883})
  await go(invite)
  assert.equal(await p.locator('#lab-team').isDisabled(),true)
  const before=await p.evaluate(()=>{window.auditOnlineDeck=document.querySelector('#lab-deck');return document.title})
  await p.locator('#bar nav [data-mode=lab]').click()
  await p.waitForTimeout(500)
  assertCase(await p.evaluate(()=>window.auditOnlineDeck===document.querySelector('#lab-deck')&&document.querySelector('#lab-team').disabled),'reselecting the current Workshop tab preserves the invited room')
  assert.equal(await p.title(),before)
  if(!baseline){
    await p.locator('#panel [data-act=stop]').click()
    await p.waitForSelector('#lab-team:enabled')
    assert.equal(await p.locator('[data-dial=laps]').inputValue(),'3')
    await p.locator('nav [data-mode=studio]').click()
    await p.waitForSelector('.hero')
    await p.locator('[data-do=tour]').click()
    await p.waitForSelector('#tour')
    await p.locator('.tour-primary').click()
    await p.waitForSelector('[data-chapter="1"][aria-current=step]')
    await p.locator('.tour-secondary').click()
    await p.waitForSelector('body[data-mode=parts] #panel')
    assert.equal(await p.locator('#tour').count(),0)
    await p.locator('nav [data-mode=studio]').click()
    await p.waitForSelector('.hero')
    await p.locator('nav [data-mode=wind]').click()
    await p.waitForSelector('#speed')
    await p.locator('#speed').evaluate(el=>{el.value='120';el.dispatchEvent(new Event('input',{bubbles:true}))})
    assert.equal(await p.locator('#speed').inputValue(),'120')
    await p.locator('nav [data-mode=compare]').click()
    await p.waitForSelector('#comparison-part')
    await p.selectOption('#comparison-part','rear-wing')
    await p.waitForSelector('[data-metric-table=model]')
    await p.locator('nav [data-mode=telemetry]').click()
    await p.waitForSelector('#round')
    await p.selectOption('#round','china')
    assert.equal(await p.locator('#round').inputValue(),'china')
    await p.locator('nav [data-mode=lab]').click()
    await p.waitForSelector('#lab-team')
    await p.locator('[data-experiment=build]').click()
    await p.waitForSelector('#stage[data-experiment=build]')
    await p.locator('[data-experiment=online]').click()
    await p.waitForSelector('#stage[data-experiment=online] #panel [data-act=create]')
    await p.locator('nav [data-mode=studio]').click()
    await p.waitForSelector('.hero')
    await p.locator('[data-do=test]').click()
    await p.waitForSelector('#stand')
    await p.locator('nav [data-mode=studio]').click()
    await p.waitForSelector('#stand',{state:'detached'})
    await p.locator('[data-car=mcl]').click()
    await p.waitForSelector('body:not(.busy) [data-car=mcl][aria-pressed=true]')
    assert.equal(await p.locator('.hero h1').innerText(),'MCL40')
    assert.deepEqual(errors,[])
    console.log('PASS actual navigation: invitation → showroom → tour → part → wind → compare → telemetry → workshop → race → showroom → driving → car selection')
  }
  await p.close()
  const m=await setup({width:390,height:844},true)
  await m.go(invite)
  const guest=m.page.locator('#panel [data-act=stop]')
  assertCase(await guest.count()>0&&await guest.isVisible(),'portrait guest has a visible Leave room action before the race')
  if(!baseline){
    await guest.tap()
    await m.page.waitForSelector('#lab-team:enabled')
    assert.equal(await m.page.locator('[data-dial=laps]').inputValue(),'3')
    assert.ok(await m.page.locator('#panel [data-act=create]').isVisible())
    assert.deepEqual(m.errors,[])
    console.log('PASS mobile guest exit unlocks local lobby without changing configured laps')
  }
  await m.page.close()
}finally{await browser.close()}
if(!baseline)assert.deepEqual(failures,[])