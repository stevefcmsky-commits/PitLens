import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const dir='cache/race-pause';mkdirSync(dir,{recursive:true})
const errors=[]
const url=pathToFileURL('dist/index.html').href+'#fer/studio?test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=12&laps=3&lang=en'
async function open(mobile=false){
 const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1440,height:883},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile});p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(30000)
 await p.addInitScript(mobile=>{localStorage.setItem('pitlens-audio','off');if(mobile)Object.defineProperty(document,'fullscreenEnabled',{get:()=>false})},mobile)
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:100000});await p.waitForSelector('#loading',{state:'detached',timeout:90000});await p.waitForSelector('.duel-hud[data-cars="22"]');return p
}
const paused=p=>p.waitForSelector('.race-pause-menu:not([hidden])')
const time=p=>p.locator('#stage').getAttribute('data-race-sim-time').then(Number)
const snap=p=>p.evaluate(()=>({time:document.querySelector('#stage').dataset.raceSimTime,speed:document.querySelector('[data-speed]').textContent,wear:document.querySelector('.race-strategy').dataset.wear,order:document.querySelector('.race-classification').textContent,rank:document.querySelector('.duel-row strong').textContent,gap:document.querySelector('.duel-row>b').textContent}))
try{
 const p=await open();assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('race-immersive')),false)
 await p.click('.grid-lights');await p.waitForSelector('body.race-immersive');await p.waitForSelector('.grid-lights.armed');let native=false;try{await p.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:1500});native=true}catch{};if(native)await p.evaluate(()=>document.exitFullscreen());else await p.keyboard.press('Escape');await paused(p);console.log('Native fullscreen exit event verified:',native)
 const red=await p.locator('.grid-lights').textContent();await p.waitForTimeout(1650);assert.equal(await p.locator('.grid-lights').textContent(),red);assert.equal(await p.locator('.duel-hud').getAttribute('data-state'),'grid')
 await p.screenshot({path:dir+'/countdown-paused.png'});await p.click('[data-pause-act=resume]');await p.waitForSelector('.duel-hud[data-state=race]')
 await p.keyboard.down('w');await p.waitForFunction(()=>+document.querySelector('#stage').dataset.raceSimTime>6);await p.keyboard.press('Escape');await paused(p);await p.keyboard.up('w')
 const before=await snap(p);await p.waitForTimeout(1500);assert.deepEqual(await snap(p),before,'pause freezes physical speed, wear, rank, gap and clock')
 await p.screenshot({path:dir+'/paused.png'})
 await p.click('[data-pause-act=rewind]');const after=await snap(p);const rewind=+await p.locator('#stage').getAttribute('data-race-rewind');assert.ok(rewind>=4.7&&rewind<=5.4,`${rewind}`);assert.ok(+after.time<+before.time-4.7);assert.notDeepEqual(after,before);assert.equal(await p.locator('.race-pause-menu').isVisible(),true)
 await p.waitForTimeout(500);assert.deepEqual(await snap(p),after,'rewind leaves entire simulation paused');await p.screenshot({path:dir+'/rewound.png'})
 await p.click('[data-pause-act=fullscreen]');assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('race-immersive')),false)
 await p.click('[data-pause-act=resume]');await p.waitForFunction(t=>+document.querySelector('#stage').dataset.raceSimTime>t+.35,+after.time)
 await p.bringToFront();await p.evaluate(()=>{const pad=window.testPad={id:'Standard controller',mapping:'standard',index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})})
 await p.waitForTimeout(500);const press=async i=>{await p.evaluate(i=>Object.assign(window.testPad.buttons[i],{pressed:true,value:1}),i);await p.waitForTimeout(160);await p.evaluate(i=>Object.assign(window.testPad.buttons[i],{pressed:false,value:0}),i);await p.waitForTimeout(170)}
 await press(9);await paused(p);await press(13);assert.equal(await p.locator(':focus').getAttribute('data-pause-act'),'rewind');await press(9);await p.waitForSelector('.race-pause-menu',{state:'hidden'});await press(9);await paused(p)
 await p.click('[data-pause-act=restart]');await p.waitForSelector('.duel-hud[data-cars="22"][data-state=grid]');assert.equal(await time(p),0);await p.keyboard.press('Escape');await paused(p);await p.click('[data-pause-act=quit]');await p.waitForSelector('#stand',{state:'detached'});assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('race-immersive')),false);await p.close()
 const m=await open(true);await m.tap('.grid-lights');await m.waitForSelector('body.race-immersive');assert.equal(await m.evaluate(()=>!!document.fullscreenElement),false);await m.tap('.race-pause-trigger');await paused(m);await m.screenshot({path:dir+'/mobile-fallback.png'});await m.tap('[data-pause-act=quit]');await m.waitForSelector('#stand',{state:'detached'});assert.deepEqual(errors,[])
 console.log('PASS actual grid native/immersive start, countdown freeze, paused physical state, 5s rewind, Escape, standard gamepad, restart, quit and mobile fullscreen fallback')
}finally{await browser.close()}
