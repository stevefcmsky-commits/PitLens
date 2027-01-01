import assert from 'node:assert/strict'
import {setup} from './lab-browser.mjs'
import sharp from 'sharp'
const {p,click,shot,go,done,mobile,dir}=await setup('haa/studio?test=driver')
const previews=[]
try{
  await p.waitForSelector('.seat-trim')
  if(mobile){
    assert.equal(await p.isVisible('.tyre-monitor'),false)
    await click('[data-details]');assert.equal(await p.isVisible('.tyre-monitor'),true)
    await click('[data-details]')
  }
  await click('.seat-trim summary')
  const set=(key,value)=>p.locator('#seat-'+key).evaluate((el,value)=>{
    el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))
  },value)
  await set('forward',45);await set('height',15)
  await shot('adjust')
  await click('.seat-trim summary')
  await click('[data-rig=seat]')
  assert.equal(await p.getAttribute('#stage','data-drive-view'),'tcam')
  await click('[data-rig=seat]')
  await click('[data-rig=seat]')
  assert.equal(await p.inputValue('#seat-forward'),'45')
  await click('.seat-trim summary')
  await click('.seat-trim button')
  await click('.seat-trim summary')
  for(const id of ['haa','alp','wil','vca','rbr','mcl','fer','mer','amr','cad','aud']){
    if(id!=='haa')await go(id+'/studio?test=driver')
    await p.waitForSelector('.seat-trim')
    assert.equal(await p.inputValue('#seat-forward'),'0')
    await p.waitForTimeout(220)
    const clip=await p.locator('#overlay').boundingBox()
    const buf=await p.screenshot({clip})
    const crop=await sharp(buf).resize(mobile?240:400,mobile?216:160,{fit:'fill'}).png().toBuffer()
    const {channels}=await sharp(crop).stats()
    assert.ok(channels[0].stdev>16,id+' view blank')
    const i=previews.length,cols=mobile?4:3
    previews.push({input:crop,left:(i%cols)*(mobile?240:400),top:Math.floor(i/cols)*(mobile?216:160)})
  }
  await sharp({create:{width:mobile?960:1200,height:mobile?648:640,channels:3,background:'#11151b'}}).composite(previews).png().toFile(dir+'/seats.png')
  console.log('Seat controls and 11 driving cameras passed')
}finally{await done()}
