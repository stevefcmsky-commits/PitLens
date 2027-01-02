import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {setup} from './lab-browser.mjs'
import {componentCatalogue} from '../src/component-catalogue.ts'
import {teams,seasonNumbers} from '../src/teams.ts'
const [target='dist/index.html',out='cache/component-catalogue']=process.argv.slice(2)
const {p,go,click,act,done,shot}=await setup('fer/lab/build?built=0.1&driver=44&lang=en',[resolve(target),'msedge',out])
try{
 let roster=0,localized=0,nested=0
 for(const {id} of teams){
  const expected=componentCatalogue(id)
  for(const [lang,i] of [['en',1],['zh-CN',0]]){
   await go(id+'/lab/build?built=0.1&driver='+seasonNumbers[id][i]+'&lang='+lang)
   await p.waitForFunction(lang=>document.documentElement.lang===lang&&document.querySelector('.assembly-inspector'),lang)
   // Exercise native select change handlers for every actual option in every
   // operation, including locked and completed operations. Verify the card
   // was updated by the real UI, not a copy of the source dictionary.
   const records=await p.evaluate(()=>{
    const set=(selector,value)=>{
     const el=document.querySelector(selector)
     el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}))
    }
    const stages=Array.from(document.querySelectorAll('[data-dial=component-step] option')).map(o=>o.value)
    const out=[]
    for(const stage of stages){
     set('[data-dial=component-step]',stage)
     const opts=Array.from(document.querySelectorAll('[data-dial=component-info] option')).map(o=>[o.value,o.textContent])
     for(const [key,label] of opts){
      set('[data-dial=component-info]',key)
      const card=document.querySelector('.component-description')
      out.push([Number(stage),key,label,card.dataset.componentKey,card.querySelector('[data-component-title]').textContent,card.querySelector('[data-component-note]').textContent])
     }
    }
    return out
   })
   const missing=expected.filter(e=>!records.some(r=>r[1]===e.key)).map(x=>x.key)
   assert.deepEqual(missing,[],id+' '+lang+' missing actual geometry-backed UI entry')
   assert.equal(records.length,expected.length,id+' exact catalogue coverage')
   for(const row of records){
    const [step,key,label,actual,title,note]=row,e=expected.find(e=>e.key===key)
    assert.ok(e,id+' unexpected '+key)
    assert.deepEqual([step,actual,label,title,note],[e.step,key,e.name[i],e.name[i],e.note[i]],id+' '+lang+' '+key)
   }
   localized+=records.length
   if(i===1){roster+=records.length;nested+=records.filter(r=>r[1].includes('/')).length}
  }
  console.log(id,expected.length,'all operation entries in both languages')
 }
 // Exercise the other entry point for every actual top-level part and every
 // layer on Ferrari and Alpine, plus McLaren/RB22-specific cooling hardware.
 let exploded=0
 for(const team of ['fer','alp','mcl','rbr']){
  const entries=componentCatalogue(team)
  const parts=entries.filter(e=>!e.layer&&(team==='fer'||team==='alp'||['v6','engine-cover','sidepods','rain-light'].includes(e.part)))
  for(const part of parts){
   await go(team+'/parts/'+part.part+'?solo=1&split=85&lang=en&driver='+seasonNumbers[team][0])
   await p.waitForSelector('[data-component-key="'+part.key+'"]')
   const basics=await p.locator('[data-component-key="'+part.key+'"]').evaluate(card=>[card.querySelector('[data-component-title]').textContent,card.querySelector('[data-component-note]').textContent])
   assert.deepEqual(basics,[part.name[1],part.note[1]],team+' exploded '+part.key)
   exploded++
   for(const e of entries.filter(e=>e.part===part.part&&e.layer)){
    await p.locator('[data-layer="'+e.layer+'"]').click()
    const box=p.locator('[data-component-key="'+e.key+'"]')
    await box.waitFor()
    assert.deepEqual(await box.evaluate(card=>[card.querySelector('[data-component-title]').textContent,card.querySelector('[data-component-note]').textContent]),[e.name[1],e.note[1]],team+' exploded '+e.key)
    exploded++
   }
  }
  console.log(team,'exploded menus and actual selection descriptions passed')
 }
 // Select a completed operation's structural component, jump to the exact
 // isolate state and return to the same completed work by Back.
 await go('fer/lab/build?built=0.1.2&lang=en&driver=16')
 await p.selectOption('[data-dial=component-step]','0')
 await p.selectOption('[data-dial=component-info]','chassis/locators')
 await shot('assembly-locators')
 await act('open-component');await p.waitForSelector('[data-layer=locators][aria-pressed=true]')
 assert.equal(await p.getAttribute('[data-do=only]','aria-pressed'),'true')
 assert.match(await p.url(),/driver=16/)
 await shot('locators-isolated')
 await p.goBack()
 await p.waitForSelector('.build-list [data-value="2"]:disabled')
 await p.waitForSelector('.assembly-inspector')
 console.log('Exact isolate link and restored assembly progress passed')
 console.log({roster,nested,localized,exploded,teams:11})
}finally{await done()}