import {test} from 'node:test'
import assert from 'node:assert/strict'
import {runSetup,atSetup,setupPresets,setupAtSpeed} from '../src/setup-analysis.ts'
import {neutral} from '../src/handling.ts'
import type {SetupTrack} from '../src/sector.ts'

test('setup A/B trial is deterministic, uses actual sector dynamics and never fabricates data after the endpoint',()=>{
  for(const track of ['technical','fast','sprint'] as SetupTrack[]){
    const a=runSetup(neutral,track),repeat=runSetup({...neutral},track)
    assert.deepEqual(a.frames,repeat.frames)
    assert.equal(a.outcome,'finish')
    assert.equal(a.seconds,repeat.seconds)
    assert.ok(a.frames.length>100)
    assert.ok(a.frames.every((f,i)=>Object.values(f).every(x=>typeof x==='boolean'||Number.isFinite(x))&&(!i||f.distance>=a.frames[i-1].distance)))
    assert.equal(a.frames.at(-1)!.distance,a.plan.distance)
    assert.equal(atSetup(a,a.plan.distance+20),undefined)
    const m=atSetup(a,a.plan.distance/2)!
    assert.ok(m.speed>0&&m.time>0&&m.time<a.seconds!)
  }
  assert.equal(runSetup(neutral,'sprint').cornerSpeed,null)
  assert.ok(runSetup(neutral,'technical').brakingDistance>0)
})
test('lower drag improves a straight, while the same setup sacrifices technical corner grip',()=>{
  const a=runSetup(neutral,'sprint'),b=runSetup(setupPresets.straight,'sprint')
  assert.ok(b.seconds!<a.seconds!, 'less simulated straight time')
  assert.ok(b.topSpeed>a.topSpeed+5, 'higher speed trap reading')
  assert.ok(b.dragWork<a.dragWork*.9)
  const ca=runSetup(neutral,'technical'),cb=runSetup(setupPresets.straight,'technical')
  assert.ok(cb.cornerSpeed!<ca.cornerSpeed!-2)
  assert.ok(cb.seconds!>ca.seconds!+.4)
})
test('floor-clearance metrics respond to ride and spring changes and are not cosmetic',()=>{
  const a=runSetup(neutral,'fast'),b=runSetup(setupPresets.kerb,'fast')
  assert.ok(a.strikeDistance>10)
  assert.ok(b.strikeDistance<a.strikeDistance)
  assert.ok(b.minClearance>a.minClearance+3)
  const p=setupAtSpeed(neutral,300),q=setupAtSpeed({...neutral,ride:10},300)
  assert.ok(q.clearance>p.clearance)
  assert.notEqual(q.down,p.down)
})