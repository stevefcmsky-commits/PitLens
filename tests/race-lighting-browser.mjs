import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
const {p,shot,done}=await setup('fer/studio?test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=12&laps=3&lang=en')
try{
 await p.waitForSelector('.duel-hud[data-cars="22"]');await shot('22-grid-before-start')
 await p.click('.grid-lights');await p.waitForSelector('.duel-hud[data-state=race]');await p.keyboard.down('w');await p.waitForFunction(()=>+document.querySelector('[data-speed]').textContent>80)
 await shot('22-grid-moving-cockpit')
 const stats=await p.evaluate(()=>new Promise(resolve=>{const v=[];let before=performance.now();const start=before;function tick(t){v.push(t-before);before=t;if(t-start<3500)requestAnimationFrame(tick);else{v.sort((a,b)=>a-b);resolve({frames:v.length,p50:+v[Math.floor(v.length*.5)].toFixed(1),p95:+v[Math.floor(v.length*.95)].toFixed(1)})}}requestAnimationFrame(tick)}))
 assert.ok(stats.frames>15,'render loop remains responsive');console.log('22-car moving RAF ms:',JSON.stringify(stats));await p.keyboard.up('w')
 await p.keyboard.press('v');await shot('22-grid-external');assert.equal(await p.locator('.duel-hud').getAttribute('data-cars'),'22')
}finally{await done()}
