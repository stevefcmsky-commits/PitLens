import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench,releaseCurve} from '../src/bench.ts'
import {DrivePath} from '../src/drive-path.ts'
import {teams} from '../src/teams.ts'
import {DrivingPad,type PadSample} from '../src/gamepad.ts'
import {Pursuit} from '../src/pursuit.ts'
import type {Compound} from '../src/service.ts'

// This road fixture isolates brake physics from the track layout. The
// separate split-surface and pursuit runs retain the real contact path.
class Asphalt extends DrivePath {
  override width(){return 0}
}
function stop(id:typeof teams[number]['id'],speed:number,pressure=1,analog=false,
  temp=75,compound:Compound='soft',wear=0,assist=true,rack=0,path:DrivePath=new Asphalt(3.4)){
  const b=new Bench(id,path)
  b.speed=speed;b.gear=b.rates.findIndex(rate=>speed*rate<11200)+1||8
  b.brakeAssist=assist;b.dynamics.compound=compound
  for(const t of b.dynamics.tyres){t.temperature=t.core=temp;t.wear=wear}
  let locked=0,slip=0,maxBrake=0
  for(let n=0;n<1200&&b.speed>.1;n++){
    b.drive(1/120,0,pressure,b.assisted(rack),analog)
    maxBrake=Math.max(maxBrake,b.brake)
    if(b.speed>8){
      if(b.dynamics.tyres.some(t=>t.locked))locked+=1/120
      slip=Math.max(slip,b.dynamics.frontLock,b.dynamics.rearLock)
    }
  }
  assert.ok(b.speed<=.1)
  return {locked,slip,distance:b.travel,flat:Math.max(...b.dynamics.tyres.map(t=>t.flatSpot)),maxBrake}
}
test('default brake taper keeps all teams rolling on normal dry asphalt across temperatures, compounds and inputs',()=>{
  for(const {id} of teams)for(const speed of [80,160,200,300])
    for(const [temperature,compound,wear] of [[45,'soft',0],[75,'soft',0],[115,'hard',.4],[125,'hard',.6]] as const)
      for(const analog of [true,false]){
        const run=stop(id,speed,1,analog,temperature,compound,wear)
        assert.equal(run.locked,0,id+' '+speed+' km/h / '+temperature+' C / analogue '+analog)
        assert.ok(run.slip<.25&&run.flat===0)
        // Still an effective race stop, not a long coast to avoid lock.
        assert.ok(run.distance<(speed===300?185:speed*speed/320+5))
      }
})
test('pressure remains monotone and light pedal inputs stay direct; warm high-speed braking stays strong',()=>{
  for(const s of [10,80,160,300])for(const rack of [0,.12,.4])for(const condition of [.58,.75,.90,1]){
    for(let n=1;n<=100;n++)assert.ok(releaseCurve(n/100,s,rack,condition)>releaseCurve((n-1)/100,s,rack,condition))
    for(const p of [.04,.22,.42])assert.equal(releaseCurve(p,s,rack,condition),p)
  }
  assert.ok(releaseCurve(1,300,0)>.99)
  assert.ok(releaseCurve(1,200,.06)<releaseCurve(1,200,0))
  assert.ok(releaseCurve(1,160,0,.85)<releaseCurve(1,160,0,1))
  for(const analog of [false,true]){
    const dry=stop('fer',200,1,analog)
    assert.ok(dry.distance>=70&&dry.distance<82)
    assert.ok(stop('fer',200,.70,analog).distance>dry.distance)
  }
})
test('turn-in and actual gamepad braking still retain tyre contact; raw brake and split grip can genuinely lock',()=>{
  const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}))
  const sample:PadSample={id:'braking controller',mapping:'standard',index:0,axes:[0,0,0,0],connected:true,buttons}
  const pad=new DrivingPad();pad.read(sample);pad.read(sample)
  buttons[6].value=.78;pad.read(sample)
  assert.ok(pad.brake>.7&&pad.brake<.85)
  const controlled=stop('fer',200,pad.brake,true,45,'soft',0,true,.32)
  assert.equal(controlled.locked,0)
  assert.ok(controlled.distance>80&&controlled.distance<140)
  const raw=stop('fer',200,1,false,75,'soft',0,false)
  assert.ok(raw.locked>1.5&&raw.slip>.95&&raw.flat>0)
  const split=new DrivePath(3.4);split.x=-20;split.z=5.75
  const splitStop=stop('fer',160,1,false,75,'soft',0,true,0,split)
  assert.ok(splitStop.locked>.1&&splitStop.flat>0)
})
test('dual-car pursuit uses the same temperature-aware brake pressure and rolling tyres',()=>{
  for(const [rack,analog] of [[0,false],[.35,true],[.15,false]] as const){
    const r=new Pursuit(5,10,200,'defend')
    for(const tyre of r.driver.dynamics.tyres)tyre.temperature=tyre.core=45
    r.advance(.04,1,0,0,1)
    for(let i=0;i<90;i++){
      r.advance(1/120,0,1,rack,1,analog)
      assert.ok(!r.result)
      assert.ok(r.driver.dynamics.tyres.every(t=>!t.locked))
    }
    assert.ok(r.driver.speed<160&&r.driver.speed>130)
    assert.ok(r.driver.brake>.45&&r.driver.brake<.85)
  }
})
