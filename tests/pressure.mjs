import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'

const {p,shot,done}=await setup('haa/studio?test=driver')
try{
  await p.waitForSelector('#stand .instruments')
  await p.waitForSelector('#loading',{state:'detached'})
  await p.bringToFront()
  const strip=key=>p.locator('[data-meter='+key+'] input')
  const percentage=key=>p.locator('[data-meter='+key+'] output').textContent().then(s=>Number.parseInt(s,10))
  const speed=()=>p.locator('[data-speed]').textContent().then(Number)
  const waitValue=(key,min,max)=>p.waitForFunction(([key,min,max])=>{
    const pressure=parseInt(document.querySelector('[data-meter='+key+'] output').textContent)
    return pressure>=min&&pressure<=max
  },[key,min,max],{timeout:5500})
  const press=async(key,position)=>{
    const {x,y,width,height}=await strip(key).boundingBox()
    await p.mouse.move(x+width*position,y+height/2)
    await p.mouse.down()
  }
  await press('gas',.5)
  await waitValue('gas',45,55)
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)>8)
  await shot('half-throttle')
  assert.equal(await percentage('brake'),0)
  await p.mouse.up()
  await waitValue('gas',0,0)
  await p.keyboard.down('w')
  await waitValue('gas',100,100)
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)>45)
  await p.keyboard.up('w')
  const before=await speed()
  await press('brake',.64)
  await waitValue('brake',59,73)
  await waitValue('gas',0,0)
  await shot('braking')
  assert.ok((await speed())<before)
  await p.mouse.up()
  await waitValue('brake',0,0)
  await p.keyboard.down('s')
  await p.waitForFunction(()=>Number(document.querySelector('[data-speed]').textContent)===0)
  await p.keyboard.up('s')
  await waitValue('brake',0,0)
  const layout=async()=>{
    const overlaps=await p.evaluate(()=>{
      const meters=document.querySelector('.instruments').getBoundingClientRect()
      const visible=el=>{const b=el.getBoundingClientRect()
        return b.width&&b.height&&Math.min(b.right,meters.right)>Math.max(b.left,meters.left)&&Math.min(b.bottom,meters.bottom)>Math.max(b.top,meters.top)}
      return [...document.querySelectorAll('#bar,.bench-mode button,.course-map,.gamepad-guide,.bench-meter,.pedals')].filter(visible).map(e=>e.className||e.textContent)
    })
    assert.deepEqual(overlaps,[])
  }
  await layout()
  await p.setViewportSize({width:844,height:390})
  await p.waitForTimeout(280)
  await shot('landscape')
  await layout()
  await p.setViewportSize({width:390,height:844})
  await p.waitForTimeout(280)
  await layout()
  await shot('portrait')
  console.log('Analogue gas, brake, release, keyboard and responsive positions passed')
}finally{await done()}
