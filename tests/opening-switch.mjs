import {setup} from './lab-browser.mjs'
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {dirname,join} from 'node:path'
import assert from 'node:assert/strict'

// Use HTTP even for a local build. File URLs do not reliably go through
// Playwright's network routes, which can hide the intermediate showroom.
const [target='dist/index.html',...args]=process.argv.slice(2)
let base=target,server
if(!/^https?:/.test(target)){
  server=createServer((req,res)=>{
    const path=req.url
    if(path!=='/'&&!/^\/cars\/[a-z]+\.js$/.test(path)){res.writeHead(404);res.end();return}
    res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':'text/javascript')
    createReadStream(path==='/'?target:join(dirname(target),path)).on('error',()=>res.destroy()).pipe(res)
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  base='http://127.0.0.1:'+server.address().port+'/'
  server.unref()
}
const {p,go,click,mobile,shot,done}=await setup('mer/studio?driver=63',[base,...args])
const choice=no=>'[data-entry][data-no="'+no+'"]'
const open=()=>click('[data-choose]')
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pitlens-garage-v1')))
async function expectCar(team,number,model){
  await p.waitForSelector('#starting-grid[open]',{state:'detached'})
  assert.equal(await p.textContent('.launch-title b'),String(number))
  assert.equal(await p.textContent('.driver strong'),String(number))
  assert.equal(await p.textContent('h1'),model)
  assert.equal(await p.textContent('.launch-meter b'),'000')
  assert.equal(await p.getAttribute('#opening','data-state'),'waiting')
  assert.deepEqual(await saved(),{team,number})
}
async function hold(team,no){
  const pattern=new RegExp('/cars/'+team+'[.]js(?:[?].*)?$')
  let release
  const gate=new Promise(resolve=>{release=resolve})
  await p.route(pattern,async route=>{await gate;await route.continue()},{times:1})
  const request=p.waitForRequest(pattern)
  await click(choice(no))
  await request
  await p.waitForSelector(choice(no)+'[aria-busy=true]',{timeout:3500})
  return async()=>{
    const finished=p.waitForEvent('requestfinished',{predicate:r=>new URL(r.url()).pathname.endsWith('/cars/'+team+'.js'),timeout:55000})
    release()
    await finished
  }
}
try{
  if(!mobile)await p.setViewportSize({width:1706,height:953})
  await p.evaluate(()=>localStorage.setItem('pitlens-garage-v1',JSON.stringify({team:'mer',number:63})))
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.goto('about:blank')
  await go('')
  await expectCar('mer',63,'W17')
  await open()
  await p.evaluate(()=>{
    const film=document.querySelector('#opening')
    const hidden=['#bar','#dock','#overlay'].map(s=>document.querySelector(s))
    window.trace={frames:0,leaks:0}
    function sample(){
      const trace=window.trace
      trace.frames++
      if(!film.isConnected||!document.body.classList.contains('launching')||
        hidden.some(el=>!el.inert||getComputedStyle(el).opacity!=='0'))trace.leaks++
      trace.id=requestAnimationFrame(sample)
    }
    sample()
  })
  const finishHaas=await hold('haa',87)
  await p.waitForTimeout(450)
  await shot('pending')
  assert.equal(await p.textContent('.launch-title b'),'63')
  assert.deepEqual(await saved(),{team:'mer',number:63})
  await finishHaas()
  await expectCar('haa',87,'VF-26')
  await shot('haas')
  await open()
  assert.equal(await p.getAttribute(choice(87),'aria-pressed'),'true')
  await click(choice(31))
  await expectCar('haa',31,'VF-26')

  // An old, delayed response must not undo a second selection.
  await open()
  const finishOld=await hold('mcl',1)
  await click(choice(6))
  await expectCar('rbr',6,'RB22')
  await finishOld()
  await p.waitForTimeout(350)
  await expectCar('rbr',6,'RB22')
  await open()
  const finishCanceled=await hold('wil',55)
  await p.keyboard.press('Escape')
  await finishCanceled()
  await p.waitForTimeout(350)
  await expectCar('rbr',6,'RB22')

  await open()
  await p.route('**/cars/fer.js',route=>route.abort(),{times:1})
  await click(choice(16))
  await p.waitForFunction(()=>document.querySelector('#starting-grid footer').textContent.includes('加载失败'))
  await shot('retry')
  assert.deepEqual(await saved(),{team:'rbr',number:6})
  await click(choice(16))
  await expectCar('fer',16,'SF-26')
  await shot('ferrari')
  const {frames,leaks}=await p.evaluate(()=>{cancelAnimationFrame(window.trace.id);return window.trace})
  assert.ok(frames>10)
  assert.equal(leaks,0)
  console.log('Slow, teammate, superseded, cancel, failure, retry:',frames,'frames;',leaks,'showroom frames')

  await p.keyboard.down('Space')
  await p.waitForSelector('#opening',{state:'detached',timeout:50000})
  await p.keyboard.up('Space')
  assert.equal(await p.textContent('.driver strong'),'16')
  assert.equal(await p.locator('.team-wall,#starting-grid,[inert]').count(),0)
  await shot('showroom')
  console.log('Space launch to chosen showroom passed')

  // The same last-choice rule applies to the showroom rail after handoff.
  const tile=id=>'.garage [data-car="'+id+'"]'
  let release
  const gate=new Promise(resolve=>{release=resolve})
  const source='**/cars/aud.js'
  await p.route(source,async route=>{await gate;await route.continue()},{times:1})
  const request=p.waitForRequest(source)
  await click(tile('aud'))
  await request
  assert.equal(await p.getAttribute(tile('aud'),'aria-busy'),'true')
  await click(tile('amr'))
  await p.waitForSelector(tile('amr')+'[aria-pressed=true]',{timeout:55000})
  const drained=p.waitForEvent('requestfinished',{predicate:r=>r.url().endsWith('/cars/aud.js'),timeout:55000})
  release()
  await drained
  await p.waitForTimeout(500)
  assert.equal(await p.textContent('h1'),'AMR26')
  assert.equal(await p.locator('.garage [aria-busy]').count(),0)
  assert.equal(await p.locator('.garage [aria-pressed=true]').count(),1)
  await click('.driver-swap')
  const driver=await p.textContent('.driver strong')
  assert.equal(await p.textContent('.garage [aria-pressed=true] b'),driver)
  assert.deepEqual(await saved(),{team:'amr',number:Number(driver)})
  await shot('rail')
  console.log('Rapid showroom switch, active team and driver number passed')
}finally{server?.close();await done()}
