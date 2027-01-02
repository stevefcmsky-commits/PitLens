import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
const dir='cache/apexform-rail'
mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:'msedge',headless:true})
try{
 for(const [name,opts] of [['desktop',{viewport:{width:1440,height:883}}],['mobile',{viewport:{width:393,height:852},isMobile:true,hasTouch:true}],['landscape',{viewport:{width:844,height:390},isMobile:true,hasTouch:true}]]){
  const p=await b.newPage({...opts,reducedMotion:'reduce'})
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>localStorage.setItem('pitlens-audio','off'))
  const url=pathToFileURL('dist/index.html');url.hash='fer/studio?lang=en'
  await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:100000});await p.waitForSelector('#loading',{state:'detached',timeout:90000})
  const metrics=()=>p.evaluate(()=>{const cards=[...document.querySelectorAll('.garage button')], widths=cards.map(c=>c.getBoundingClientRect().width);const s=cards.find(c=>c.getAttribute('aria-pressed')==='true'),bay=s.querySelector('.bay');return {n:cards.length,span:Math.max(...widths)-Math.min(...widths),w:widths[0],id:s.dataset.car,glow:getComputedStyle(bay).boxShadow,selected:cards.filter(c=>c.getAttribute('aria-pressed')==='true').length,strip:document.querySelector('.garage').scrollWidth,view:document.querySelector('.garage').clientWidth}})
  const initial=await metrics();assert.equal(initial.n,11);assert.ok(initial.span<=1.1);assert.equal(initial.glow,'none');assert.equal(initial.selected,1);if(name==='desktop')assert.ok(initial.strip<=initial.view+1)
  const dock=await p.locator('#dock').evaluate(el=>getComputedStyle(el).borderTopColor);assert.equal(dock,'rgba(0, 0, 0, 0)');
  const railControl=await p.locator('#overlay .tools').evaluate(el=>({blur:getComputedStyle(el).backdropFilter,shadow:getComputedStyle(el).boxShadow}));assert.equal(railControl.blur,'none');assert.equal(railControl.shadow,'none');
  await p.screenshot({path:dir+'/'+name+'-ferrari.png'});
  if(name==='desktop'){await p.locator('.views [data-view=side]').click();await p.waitForSelector('.views [data-view=side][aria-pressed=true]');await p.locator('.views [data-view=hero]').click();await p.waitForSelector('.views [data-view=hero][aria-pressed=true]');}
  const choice=p.locator('.garage button[data-car=mcl]'); await choice.scrollIntoViewIfNeeded();await choice.click()
  await p.waitForFunction(()=>document.querySelector('.garage [aria-pressed=true]').dataset.car==='mcl'&&document.title.includes('MCL40'),null,{timeout:90000})
  const changed=await metrics();assert.equal(changed.id,'mcl');assert.ok(changed.span<=1.1);assert.ok(Math.abs(initial.w-changed.w)<1.1);assert.equal(changed.selected,1)
  await p.waitForTimeout(200);await p.screenshot({path:dir+'/'+name+'-mclaren.png'})
  if(name==='mobile'){
   const last=p.locator('.garage button[data-car=cad]'); await last.scrollIntoViewIfNeeded();await last.click();
   await p.waitForFunction(()=>document.querySelector('.garage [aria-pressed=true]').dataset.car==='cad',null,{timeout:90000})
  }
  assert.deepEqual(errors,[]);console.log(name,JSON.stringify({initial,changed}));await p.close()
 }
}finally{await b.close()}
