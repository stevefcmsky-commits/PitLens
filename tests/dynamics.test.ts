import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench} from '../src/bench.ts'
import {roadWidth} from '../src/drive-path.ts'

test('different frame rates reproduce the same rolling start, gear changes and braking point',()=>{
  const run=(hz:number)=>{
    const rig=new Bench('mcl')
    rig.straight=true
    for(let i=0;i<10*hz;i++)rig.step(1/hz,1,0,0)
    assert.equal(rig.gear,8)
    const peak=rig.speed,charge=rig.energy,start=rig.travel
    assert.ok(charge>0&&charge<4)
    for(let i=0;i<5*hz;i++)rig.step(1/hz,0,1,0)
    assert.equal(rig.speed,0)
    assert.ok(rig.energy>charge&&rig.energy<=4)
    return [peak,rig.travel-start]
  }
  const reference=run(120)
  for(const hz of [24,30,60,90,144]){
    const result=run(hz)
    assert.ok(result.every((n,i)=>Math.abs(n-reference[i])<1))
  }
})
test('pressure, traction limits, surface and compounds affect stopping and acceleration',()=>{
  const distance=(tyre:'hard'|'soft',runoff=false)=>{
    const r=new Bench('alp')
    r.speed=180;r.gear=5
    r.dynamics.compound=tyre
    if(runoff)r.dynamics.path.z=11
    for(let i=0;i<240;i++)r.step(1/60,0,1,0)
    return r.travel
  }
  assert.ok(distance('hard')>distance('soft'))
  assert.ok(distance('soft',true)>distance('soft'))
  assert.equal(roadWidth(-96,191),0)
  assert.equal(roadWidth(-48,-19),0)
  const b=new Bench('mer')
  b.step(.04,1,0,0)
  assert.ok(b.throttle>0&&b.throttle<1)
  b.step(.1,.41,0,0)
  assert.equal(b.throttle,.41)
  b.step(.2,.9,.62,0)
  assert.equal(b.brake,.62)
  assert.equal(b.throttle,0)
  b.grid();b.step(.6,1,0,0)
  assert.ok(b.dynamics.rearDistance>b.dynamics.frontDistance)
})
test('braking with steering costs stopping distance and exhausts front grip',()=>{
  const test=(rack:number)=>{
    const b=new Bench('fer')
    b.gear=6;b.speed=240
    b.step(.38,0,1,rack)
    return b
  }
  const turn=test(.24),straight=test(0)
  assert.ok(Math.abs(turn.dynamics.ay)>2)
  assert.ok(turn.dynamics.frontLock>straight.dynamics.frontLock)
  assert.ok(turn.speed>straight.speed)
})
test('at constant road speed the open wing coasts further and hybrid deployment is bounded',()=>{
  const b=new Bench('aud'),c=new Bench('aud')
  for(const r of [b,c]){r.gear=7;r.speed=260}
  b.straight=true
  for(let i=0;i<60;i++){b.step(1/60,0,0,0);c.step(1/60,0,0,0)}
  assert.ok(b.speed>c.speed)
  for(let i=0;i<2400;i++){
    b.step(1/60,1,0,0)
    assert.ok(b.electricKW<=350.001&&b.energy>=0&&b.energy<=4)
  }
})
