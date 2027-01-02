import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--autoplay-policy=no-user-gesture-required']})
const groups=[['fer',44,'ferrari'],['mer',63,'mercedes'],['rbr',3,'red-bull-ford'],['amr',14,'honda'],['aud',27,'audi']]
try{
 for(const [team,number,id] of groups){
  const page=await browser.newPage({viewport:{width:1024,height:576}})
  try{
   await page.addInitScript(({team,number})=>{
    localStorage.setItem('pitlens-audio','on')
    localStorage.setItem('pitlens-garage-v1',JSON.stringify({team,number}))
    const Original=window.Audio
    window.puIntro=[]
    window.Audio=function(url){const audio=new Original(url);if(String(url).includes('/intro/assembly-'))window.puIntro.push(audio);return audio}
    window.Audio.prototype=Original.prototype
   },{team,number})
   await page.goto(pathToFileURL(resolve('dist/index.html')).href,{waitUntil:'domcontentloaded',timeout:90000})
   await page.waitForFunction(()=>window.puIntro?.length===1&&window.puIntro[0].readyState>=2,{},{timeout:90000})
   const result=await page.evaluate(()=>({src:window.puIntro[0].src,duration:window.puIntro[0].duration,count:window.puIntro.length}))
   assert.ok(new URL(result.src).pathname.endsWith('assembly-'+id+'.m4a')&&new URL(result.src).searchParams.get('v')==='volume-20270103',JSON.stringify(result))
   assert.ok(result.duration>6.05&&result.duration<6.15)
   assert.equal(result.count,1)
   console.log(team,id,result.duration)
  }finally{await page.close()}
 }
}finally{await browser.close()}