import {chromium,webkit,devices} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const [target='dist/index.html',channel='msedge',dir,subset]=process.argv.slice(2)
const url=/^https?:/.test(target)?new URL(target):pathToFileURL(resolve(target))
const mobile=channel==='webkit'
const browser=mobile?await webkit.launch():await chromium.launch({channel})
try{
  const p=await browser.newPage({...mobile?devices['iPhone 14 Pro']:{viewport:{width:1440,height:805}},reducedMotion:'reduce'})
  if(url.protocol==='file:')await p.route(/^https?:/,r=>r.abort())
  p.setDefaultTimeout(35000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,220)))
  const click=selector=>mobile?p.tap(selector):p.click(selector)
  if(dir)mkdirSync(dir,{recursive:true})
  const photo=async name=>{
    if(!dir)return
    await p.waitForTimeout(400)
    const clip=await p.locator('#overlay').boundingBox()
    await sharp(await p.screenshot({clip})).resize(mobile?393:800).png().toFile(dir+'/'+name+'.png')
  }
  await p.goto(url.href+'#rbr/parts/cockpit?explode=0',{timeout:70000})
  await p.waitForSelector('#loading',{state:'detached'})
  await click('[data-do=plate]')
  await p.waitForSelector('#overlay.closeup')
  await photo('entry')
  await click('[data-do=share]')
  const hash=new URL(await p.inputValue('#share-url')).hash
  assert.match(hash,/#rbr\/studio\?view=plate/)
  await click('[data-do=dismiss]')
  for(const id of (subset||'rbr,mer,amr,fer,mcl,cad,aud,vca,wil,haa,alp').split(',')){
    const plate=!['wil','alp','haa'].includes(id)
    await p.goto(url.href+'#'+id+'/studio?view=plate')
    await p.waitForSelector('body:not(.busy) [data-car='+id+'][aria-pressed=true]')
    await p.waitForSelector(plate?'#overlay.closeup':'#overlay:not(.closeup)')
    await photo(id)
    if(plate&&id==='rbr'){
      if(!mobile){
        const r=await p.locator('#overlay').boundingBox()
        await p.mouse.move(r.x+r.width*.52,r.y+r.height*.5)
        await p.mouse.wheel(0,-135)
        await p.waitForTimeout(860);await photo('zoom')
      }
      await click(mobile?'[data-view=hero]':'[data-do=home]')
      await p.waitForSelector('#overlay:not(.closeup)')
      await p.waitForSelector('#overlay:not(.closeup) .views [data-view=hero][aria-pressed=true]')
    }
    console.log(channel,id,plate?'close-up':'showroom fallback')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
