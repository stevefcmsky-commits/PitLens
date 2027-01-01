import jsQR from 'jsqr'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {webkit,devices} from 'playwright-core'
import {setup} from './lab-browser.mjs'
const {p,act,dir,done}=await setup('haa/lab/phone')
const ios=await webkit.launch()
const check=async(page,s,value)=>page.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[s,value],{timeout:18000})
const phone=async(url)=>{
  const q=await ios.newPage({...devices['iPhone 14 Pro']})
  q.setDefaultTimeout(18000)
  q.on('pageerror',e=>console.log('phone',e.message.slice(0,75)))
  await q.addInitScript(()=>Object.defineProperty(window,'RTCPeerConnection',{value:undefined}))
  await q.goto(url)
  return q
}
try{
  await act('pair')
  await p.waitForSelector('#pair-code')
  await p.waitForSelector('.link-note')
  const inline=await sharp(await p.locator('#pair-code').screenshot()).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  assert.equal(jsQR(new Uint8ClampedArray(inline.data),inline.info.width,inline.info.height)?.data,await p.getAttribute('#pair-link','href'))
  await act('enlarge')
  const image=await p.locator('#pair-code').screenshot()
  const {data,info}=await sharp(image).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const qr=jsQR(new Uint8ClampedArray(data),info.width,info.height)
  assert.ok(qr&&qr.data===await p.getAttribute('#pair-link','href'),'QR pixels must decode to the current invitation')
  const base=new URL(qr.data)
  if(p.url().startsWith('http://127.0.0.1:'))base.host=new URL(p.url()).host
  if(p.url().startsWith('http://127.0.0.1:'))base.protocol='http:'
  console.log('Screen QR decoded',info.width,base.origin,base.pathname)
  const lan=base.protocol==='http:'&&base.hostname!=='127.0.0.1'
  if(lan){
    let expired=false,renewed=false
    await p.route('**/api/pitlink',async route=>{
      const op=route.request().postDataJSON().op
      if(!expired&&op==='sync'){
        expired=true
        return route.fulfill({json:{status:'offline'}})
      }
      if(expired&&op==='open')renewed=true
      return route.continue()
    })
    await p.waitForFunction(()=>!!document.querySelector('#pair-code'))
    for(let n=0;!renewed&&n<24;n++)await p.waitForTimeout(160)
    assert.ok(renewed,'host reopened an expired session')
    assert.equal(await p.getAttribute('#pair-link','href'),qr.data)
    await p.unroute('**/api/pitlink')
  }
  const q=await phone(base.href)
  let attempts=0
  if(process.argv.includes('--slow')){
    await q.route('**/api/pitlink',async r=>{
      const parts=JSON.parse(r.request().postData())
      if(parts.op!=='join')return r.continue()
      ++attempts
      if(attempts===1){
        await new Promise(resolve=>setTimeout(resolve,5100))
        const response=await r.fetch()
        assert.equal((await response.json()).status,'ready')
        return r.abort('failed')
      }
      return r.continue()
    })
  }
  await q.tap('#join')
  try{await q.waitForSelector('#controls')}catch(e){console.log('phone',await q.textContent('#pair-state'));throw e}
  if(process.argv.includes('--slow')){assert.equal(attempts,2);console.log('Recovered original seat after a delayed, lost POST response')}
  await check(p,'.crew-code',lan?'局域网':'备用通道')
  await check(q,'#remote header small',lan?'LAN':'HTTPS')
  await q.waitForFunction(()=>document.querySelector('#remote header small').textContent.includes('ms'))
  console.log('Phone, host application and response',await q.textContent('#remote header small'))
  const duplicate=await phone(base.href)
  await duplicate.tap(lan?'#join':'#backup')
  await check(duplicate,'#pair-state','席位')
  await duplicate.close()
  await q.tap('[data-send=wing]')
  await p.waitForSelector('[data-act=wing][aria-pressed=true]')
  await q.waitForTimeout(500)
  assert.equal(await p.getAttribute('[data-act=wing]','aria-pressed'),'true')
  const gas=await q.locator('[data-pad=gas]').boundingBox()
  await q.mouse.move(gas.x+10,gas.y+12)
  await q.mouse.down()
  await check(p,'[data-meter=gas] output','100%')
  await q.waitForFunction(()=>+document.querySelector('#kmh').textContent>9)
  await q.screenshot({path:dir+'/relay.png'})
  await q.context().setOffline(true)
  await p.waitForFunction(()=>document.querySelector('[data-meter=gas] output').textContent==='0%')
  await q.close()
  const refused=await phone(base.href)
  await refused.route('**/api/pitlink',r=>r.fulfill({status:403,body:'Denied'}))
  await refused.tap(lan?'#join':'#backup')
  await check(refused,'#pair-state','网站拒绝')
  await refused.close()
  await act('stop')
  const old=await phone(base.href)
  await old.tap(lan?'#join':'#backup')
  await check(old,'#pair-state','找不到主机')
  console.log('Edge host + WebKit with WebRTC unavailable: relay, busy seat, wing, throttle, lost release and expired QR passed')
}finally{await ios.close();await done()}
