import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import sharp from 'sharp'
const roster={fer:[44,16],mcl:[1,81],mer:[63,12],rbr:[3,6],amr:[14,18],wil:[23,55],alp:[10,43],haa:[87,31],vca:[41,30],aud:[27,5],cad:[11,77]}
const [target='dist/index.html',out='cache/precision-fleet']=process.argv.slice(2)
const {p,go,act,click,done}=await setup('fer/parts/chassis?solo=1&split=70&driver=44',[resolve(target),'msedge',out])
try{
 for(const [team,numbers] of Object.entries(roster)){
  for(const driver of numbers){
   await go(team+'/parts/chassis?solo=1&split=90&layer=locators&only=1&driver='+driver+'&lang=en')
   await p.waitForSelector('[data-layer=locators][aria-pressed=true]')
   await p.waitForSelector('[data-do=only][aria-pressed=true]')
   await p.waitForFunction(({team,driver})=>document.querySelector('[data-car="'+team+'"][aria-pressed=true] .identity b')?.textContent===String(driver),{team,driver})
   const clip=await p.locator('#overlay').boundingBox()
   const png=await p.screenshot({clip})
   const {channels}=await sharp(png).stats()
   assert.ok(channels[0].stdev>8,team+' #'+driver+' blank internal model')
   await sharp(png).resize(520,350,{fit:'cover'}).png().toFile(resolve(out,team+'-'+driver+'-locators.png'))
  }
  await go(team+'/lab/build?built=0.1&driver='+numbers[1]+'&lang=en')
  await p.waitForSelector('.build-list [data-value="2"][aria-pressed=true]')
  await act('fit')
  await p.waitForFunction(()=>document.querySelector('.assembly-status small')?.textContent.includes('Subassembly'))
  await p.waitForSelector('.build-list [data-value="2"]:disabled',{timeout:30000})
  await p.waitForSelector('.build-list [data-value="3"][aria-pressed=true]')
  await p.waitForTimeout(300)
  const png=await p.screenshot({clip:await p.locator('#overlay').boundingBox()})
  const {channels}=await sharp(png).stats()
  assert.ok(channels[0].stdev>7,team+' blank workshop')
  await sharp(png).resize(520,350,{fit:'cover'}).png().toFile(resolve(out,team+'-fitted.png'))
  console.log(team,numbers.join('/'),'both driver inspections and actual package fitting passed')
 }
 console.log('11 teams, 22 exact-number inspection routes, 11 assembled power-unit tests passed')
}finally{await done()}