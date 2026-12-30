import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge'})
try{
 const p=await b.newPage({reducedMotion:'reduce'})
 const url=pathToFileURL(resolve('dist/index.html')).href
 const seen=[]
 async function visit(hash=''){
   await p.goto('about:blank')
   await p.goto(url+hash)
   await p.waitForSelector('#loading',{state:'detached',timeout:12000})
   return p.locator('[data-car][aria-pressed=true]').getAttribute('data-car')
 }
 for(let i=0;i<11;i++){
   seen.push(await visit())
   if(i===4)assert.equal(await visit('#haa/studio'),'haa')
 }
 assert.equal(new Set(seen).size,11)
 assert.equal(await visit(),seen[0])
 console.log('Opening rotation and shared links passed',seen.join(' '))
}finally{await b.close()}
