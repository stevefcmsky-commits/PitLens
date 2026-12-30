import test from 'node:test'
import assert from 'node:assert/strict'
import {Pursuit} from '../src/pursuit.ts'
import {Sector,SectorRun} from '../src/sector.ts'
import {neutral,Recovery} from '../src/handling.ts'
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
