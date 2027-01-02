import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--autoplay-policy=no-user-gesture-required']})
const url=pathToFileURL(resolve('dist/index.html')).href
try{
 for(const enabled of [true,false]){
  const p=await b.newPage({viewport:{width:1080,height:620},reducedMotion:'no-preference'})
  try{
   await p.addInitScript(o=>{
    localStorage.setItem('pitlens-audio',o?'on':'off')
    localStorage.setItem('pitlens-garage-v1',JSON.stringify({team:'fer',number:44}))
    const Native=window.Audio;window.introMedia=[]
    window.Audio=function(url){const a=new Native(url);if(String(url).includes('assembly.m4a'))window.introMedia.push(a);return a}
    window.Audio.prototype=Native.prototype
   },enabled)
   await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})
   await p.waitForSelector('#loading.assembling',{state:'attached',timeout:90000})
   if(enabled){
    await p.waitForFunction(()=>window.introMedia.length===1&&window.introMedia[0].currentTime>.2,{},{timeout:20000})
    const m=await p.evaluate(()=>({duration:window.introMedia[0].duration,position:window.introMedia[0].currentTime,paused:window.introMedia[0].paused,readyState:window.introMedia[0].readyState}))
    assert.ok(Math.abs(m.duration-5)<.05)
    assert.equal(m.paused,false);assert.ok(m.readyState>=2)
    console.log('Playback',m)
   }else{
    assert.equal(await p.evaluate(()=>window.introMedia.length),0)
    console.log('Mute: no intro media created')
   }
   await p.keyboard.press('Escape')
   await p.waitForSelector('#loading',{state:'detached',timeout:10000})
   if(enabled){assert.equal(await p.evaluate(()=>window.introMedia[0].paused),true);console.log('Escape: playback paused')}
  }finally{await p.close()}
 }
}finally{await b.close()}