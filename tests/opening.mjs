import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge'})
try{
 const p=await b.newPage({reducedMotion:'reduce'})
 const url=pathToFileURL(resolve('dist/index.html')).href
 async function visit(hash=''){
   await p.goto('about:blank')
   await p.goto(url+hash)
   await p.waitForSelector('#loading',{state:'detached',timeout:12000})
   return p.locator('[data-car][aria-pressed=true]').getAttribute('data-car')
 }
 for(let i=0;i<3;i++){
   assert.equal(await visit(),'fer')
   assert.equal(await p.textContent('.driver strong'),'44')
   assert.equal(await p.locator('#opening').count(),0)
   await p.click('.driver-swap')
   await p.waitForFunction(()=>document.querySelector('.driver strong').textContent==='16')
   assert.equal(await visit('#haa/studio'),'haa')
   assert.equal(await visit('#fer/studio?driver=16'),'fer')
   assert.equal(await p.textContent('.driver strong'),'16')
 }
 console.log('Ferrari 44, teammate change, shared driver and team links passed')
}finally{await b.close()}
