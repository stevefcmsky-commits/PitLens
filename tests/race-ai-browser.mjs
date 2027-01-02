import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const count=process.argv.includes('--full-grid')?20:6
const target=pathToFileURL(resolve('dist/index.html')).href, out='cache/race-ai'+(count===20?'-full':'')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const errors=[]
async function open(hash,mobile=false){
 const c=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1440,height:883},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
 await c.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(30000)
 await p.goto(target+'#'+hash,{timeout:90000});await p.waitForSelector('#loading',{state:'detached',timeout:60000});await p.waitForSelector('body:not(.busy)');return p
}
const act=(p,id)=>p.locator('#panel [data-act='+id+']').click()
const code=async p=>{await p.waitForFunction(()=>document.querySelector('#race-signal-out')?.value.length>100);return p.locator('#race-signal-out').inputValue()}
try{
 const host=await open('fer/lab/online?seed=12345&laps=3&lead=fer&lang=en&ai=20&driver=44&leadDriver=16&performance=reference')
 await host.waitForSelector('#stage[data-online-ai-cars="20"]');assert.equal(await host.locator('[data-dial=ai]').inputValue(),'20');assert.equal(await host.locator('[data-dial=rival]').inputValue(),'fer');assert.equal(await host.locator('[data-dial=playerNumber]').inputValue(),'44');assert.equal(await host.locator('[data-dial=opponentNumber]').inputValue(),'16');assert.equal(await host.locator('[data-dial=performance]').inputValue(),'reference');await host.screenshot({path:out+'/22-cars-lobby.png'})
 await host.selectOption('[data-dial=ai]','0');await host.waitForSelector('#stage[data-online-ai-cars="0"][data-online-ai="0"]');await host.selectOption('[data-dial=ai]',String(count));await host.waitForSelector('#stage[data-online-ai-cars="'+count+'"]');await host.screenshot({path:out+'/same-team-lobby.png'})
 await act(host,'create');const invite=await host.locator('#race-invite').inputValue(),q=new URLSearchParams(new URL(invite).hash.split('?')[1]);assert.equal(q.get('ai'),String(count));assert.equal(q.get('driver'),'16');assert.equal(q.get('leadDriver'),'44');assert.equal(q.get('performance'),'reference')
 const guest=await open(new URL(invite).hash.slice(1),true);await guest.waitForSelector('#stage[data-online-ai-cars="'+count+'"]')
 await act(host,'manual');await act(host,'offer');const offer=await code(host)
 await act(guest,'manual');await guest.locator('[data-dial=signal]').fill(offer);await act(guest,'answer');const answer=await code(guest)
 await host.locator('[data-dial=signal]').fill(answer);await act(host,'accept')
 await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-verified=true]')))
 await Promise.all([host,guest].map(p=>p.waitForSelector('[data-act=ready]:enabled')))
 await act(host,'ready');await act(guest,'ready');assert.equal(await guest.locator('body').evaluate(e=>e.classList.contains('race-immersive')),false);await host.waitForSelector('[data-act=start]:enabled');await act(host,'start')
 await Promise.all([host,guest].map(p=>p.waitForSelector('#stage[data-online-state=race]')));await Promise.all([host,guest].map(p=>p.waitForSelector('body.race-immersive')))
 await host.keyboard.down('w');await host.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineAiProgress>20);await guest.waitForFunction(()=>+document.querySelector('#stage').dataset.onlineAiProgress>10);await host.keyboard.up('w')
 for(const p of [host,guest]){const rows=await p.locator('.online-field-list li').allTextContents();assert.equal(rows.length,count+2);assert.equal(new Set(rows.map(row=>row.match(/#\d+/)[0])).size,count+2);assert.ok(rows.some(r=>r.includes('#44 FER')));assert.ok(rows.some(r=>r.includes('#16 FER')))}
 const h=+await host.locator('#stage').getAttribute('data-online-ai-progress'),g=+await guest.locator('#stage').getAttribute('data-online-ai-progress');assert.ok(Math.abs(h-g)<75,`${h} ${g}`);await host.screenshot({path:out+'/host-race.png'});await guest.screenshot({path:out+'/guest-race.png'});await host.keyboard.press('Escape');await host.waitForSelector('body:not(.race-immersive)');assert.equal(await host.locator('#stage').getAttribute('data-online-state'),'race');assert.equal(await host.locator('.race-pause-menu').count(),0)
 await guest.context().close();await host.context().close()
 const offline=await open('fer/studio?test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=12&laps=3&performance=reference&lang=en');await offline.waitForSelector('.duel-hud[data-cars="22"][data-laps="3"]');assert.equal(await offline.locator('[data-race-laps]').inputValue(),'3');assert.equal(await offline.locator('[data-race-performance]').inputValue(),'reference');assert.equal(await offline.locator('.race-classification li').count(),22);await offline.screenshot({path:out+'/offline-setup.png'})
 await offline.selectOption('[data-race-laps]','5');await offline.waitForSelector('.duel-hud[data-cars="22"][data-laps="5"]');await offline.click('.grid-lights');await offline.waitForSelector('.duel-hud[data-state=race]');await offline.keyboard.down('w');await offline.waitForFunction(()=>+document.querySelector('.duel-hud').dataset.rollingWheels>60);await offline.keyboard.up('w');await offline.screenshot({path:out+'/offline-race.png'})
 const clear=await offline.evaluate(()=>{const a=document.querySelector('.duel-hud').getBoundingClientRect(),b=document.querySelector('.race-strategy').getBoundingClientRect();return a.bottom<=b.top+.5||b.bottom<=a.top+.5||a.right<=b.left+.5||b.right<=a.left+.5});assert.ok(clear,'classification and strategy do not overlap')
 await offline.keyboard.press('r');await offline.waitForSelector('.duel-hud[data-state=grid]');await offline.click('[data-race-track]');await offline.locator('[name=track-name]').fill('AI Custom GP');await offline.click('[data-track-run]');await offline.waitForSelector('.duel-hud[data-cars="22"][data-laps="5"]');await offline.waitForFunction(()=>document.querySelector('.race-track-choice')?.textContent.includes('AI Custom GP'));await offline.screenshot({path:out+'/offline-custom.png'})
 assert.deepEqual(errors,[]);console.log('PASS mixed field same-team 44/16, 22-car load, 2 humans/'+(count+2)+' cars, shared AI state/roster, real manual WebRTC, 5-lap offline grid and rolling cars')
}finally{await browser.close()}
