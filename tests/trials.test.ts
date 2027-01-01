import test from 'node:test'
import assert from 'node:assert/strict'
import {Pursuit} from '../src/pursuit.ts'
import {Sector,SectorRun} from '../src/sector.ts'
import {incident,neutral,Recovery,faults,environments} from '../src/handling.ts'
import {Rescue} from '../src/rescue.ts'

test('the identical braking input locks the deflated wheel and changes the path',()=>{
  for(const fault of ['wing','tyre','floor'] as const){
    const r=new Rescue(new Recovery(250,fault),1200)
    for(let i=0;i<720&&!r.result;i++)r.advance(20,i>=75?1:0,0)
    assert.equal(r.reaction,300)
    assert.equal(r.result,fault==='tyre'?'outside':'stopped')
    if(fault==='tyre'){
      assert.ok(r.run.frames.some(f=>f.slip>.8&&f.markFL<.2))
      assert.ok(r.lock>1)
    }
  }
})
test('towing and pulling out early wins, staying in line makes contact before overlap',()=>{
  for(const steer of [0,1]){
    const r=new Pursuit(5.45,5.8,265)
    for(let i=0;i<1400&&!r.result;i++){
      if(r.time>1)r.deploy=true
      r.advance(1/120,1,0,r.separation<9.8&&r.z> -2.2?steer:0,r.z< -1?1:.48)
    }
    assert.equal(r.result,steer?'pass':'contact')
    assert.ok(r.clearGap>=0)
    assert.ok(r.energy>=0&&r.energy<1)
  }
})
test('the same assisted run is repeatable at 30, 60 and 144 Hz, missed braking runs wide',()=>{
  const baseline=new Sector(neutral,true)
  const results=new Set<number>()
  for(const rate of [30,60,144]){
    const r=new SectorRun(baseline)
    while(!r.result)r.advance(1/rate,1,0,true)
    assert.equal(r.result,'finish')
    results.add(r.t)
  }
  assert.equal(results.size,1)
  const r=new SectorRun(baseline)
  while(!r.result)r.advance(1/60,1,0)
  assert.equal(r.result,'wide')
  for(const patch of [{wing:.8},{front:4},{ride:12},{stiff:145}])
    assert.notEqual(new Sector({...neutral,...patch},true).time,baseline.time)
})

test('save energy to defend, counter after a pass and brake for the speed trap',()=>{
  const drive=(mission:'duel'|'defend'|'braking',deploy:number,brake=false)=>{
    const run=new Pursuit(5.45,5.8,265,mission)
    const dir=mission==='duel'?-1:1
    for(let i=0;i<4000&&!run.result;i++){
      if(run.time>deploy)run.deploy=true
      const lift=brake&&run.toLine<run.brakeDistance+6&&run.speed>37
      const move=mission!=='defend'&&run.separation<9.5&&run.z*dir> -2.3
      run.advance(1/120,lift?0:1,lift?1:0,move?dir:0,Math.abs(run.z)>1?1:.48)
    }
    return run
  }
  assert.equal(drive('defend',0).result,'caught')
  assert.equal(drive('defend',7).result,'pass')
  assert.equal(drive('duel',7).result,'pass')
  assert.equal(drive('duel',1).switches,2)
  assert.equal(drive('braking',1).result,'wide')
  assert.equal(drive('braking',1,true).result,'pass')
})

test('changes at individual tyre contacts affect braking, yaw, pressure and temperature',()=>{
  const run=(environment:typeof environments[number],fault:typeof faults[number]='wing')=>{
    const frames=incident(250,fault,.52,3.4,1.55,1.55,1.7,environment)
    assert.ok(frames.every(f=>Object.values(f).every(Number.isFinite)))
    assert.equal(frames.at(-1)?.v,0)
    return frames
  }
  const dry=run('dry'),wet=run('wet'),puddle=run('patch'),wind=run('gust'),leak=run('dry','brake')
  assert.ok(wet.at(-1)!.x>dry.at(-1)!.x+12)
  assert.ok(leak.at(-1)!.x>dry.at(-1)!.x+22)
  assert.ok(leak[112].rearPressure>leak[400].rearPressure&&leak[400].rearPressure<.13)
  assert.ok(Math.abs(puddle[360].rate-dry[360].rate)>.01)
  assert.ok(wind.some(f=>f.crosswind>14)&&wind.at(-1)?.crosswind===0)
  assert.ok(Math.abs(wind[240].side-dry[240].side)>.005)
  for(const condition of environments)for(const fault of faults)run(condition,fault)
})
test('a safe stop can miss the target box or exceed the lock budget',()=>{
  function drive(type:'save'|'box'|'release',aim=0){
    const trial=new Rescue(new Recovery(210,'floor'),500,type,aim)
    for(let i=0;i<900&&!trial.result;i++)trial.advance(16,i>=50?1:0,0)
    return trial
  }
  const baseline=drive('save')
  assert.equal(baseline.result,'stopped')
  assert.equal(drive('box',baseline.distance).result,'stopped')
  assert.equal(drive('box',baseline.distance+40).result,'miss')
  const threshold=drive('release')
  assert.equal(threshold.result,threshold.lock>.45?'locked':'stopped')
})

test('pursuit budgets are finite, brake takes priority and opponents reveal deployment',()=>{
  const run=new Pursuit(5.45,5.8,265,'defend')
  let deployed=false
  for(let i=0;i<4000&&!run.result;i++){
    const before=run.rivalEnergy
    if(run.time>.1)run.deploy=true
    run.advance(1/120,1,0,0,.48)
    assert.ok(run.rivalEnergy>=0&&run.rivalEnergy<=before+1e-9)
    if(run.rivalDeploy)deployed=true
  }
  assert.ok(deployed&&run.rivalEnergy<1)
  assert.ok(run.energy>=0&&run.energy<1)
  const a=new Pursuit(5.45,5.8,265),b=new Pursuit(5.45,5.8,265)
  a.advance(.05,1,1,0,1)
  assert.equal(a.time,0)
  for(const r of [a,b]){r.advance(.05,1,0,0,1);r.deploy=true}
  a.advance(.25,1,1,0,1);b.advance(.25,0,1,0,1)
  assert.equal(a.speed,b.speed)
  assert.equal(a.energy,1)
})
