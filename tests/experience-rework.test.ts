import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Bench} from '../src/bench.ts'
import {WheelTraining} from '../src/wheel-training.ts'
import {photoShots,shotKeys,shotRig,referenceShots} from '../src/photo-brief.ts'

function run(b:Bench,mission:WheelTraining,seconds:number,gas:number,brake=0){
 let sample=mission.update(b,0)
 for(let i=0;i<seconds*100&&sample.status==='running';i++){
  b.drive(.01,gas,brake,0)
  sample=mission.update(b,.01)
 }
 return sample
}

test('wheel training: an actual pit limiter holds the target rather than merely flipping a button',()=>{
 const b=new Bench('fer'),m=new WheelTraining()
 m.select('pit');m.start(b);b.pitLimiter=true
 const result=run(b,m,16,1)
 assert.equal(result.status,'passed')
 assert.ok(b.speed>=74&&b.speed<=80.5)
 assert.ok(result.secondary>=.9)
})
test('wheel training: actual shift event above 9000 rpm is required',()=>{
 const b=new Bench('fer'),m=new WheelTraining()
 m.select('shift');m.start(b);b.auto=false
 let sample=m.update(b,0)
 for(let i=0;i<1500&&b.rpm<9400;i++){b.drive(.01,1,0,0);sample=m.update(b,.01)}
 assert.equal(sample.status,'running')
 assert.ok(b.shift(1))
 sample=m.update(b,.01)
 assert.equal(sample.status,'passed')
})
test('wheel training: a real boost run crosses electric-power threshold',()=>{
 const b=new Bench('fer'),m=new WheelTraining()
 m.select('energy');m.start(b);b.boost=true
 const result=run(b,m,16,1)
 assert.equal(result.status,'passed')
 assert.ok(result.secondary<4)
})
test('wheel training: starting setup controls the brake exercise and observes real stopping distance',()=>{
 const b=new Bench('fer'),m=new WheelTraining()
 m.select('brake');m.start(b);b.dynamics.brakeBias=.575
 for(let i=0;i<1500&&b.speed<103;i++){b.drive(.01,1,0,0);m.update(b,.01)}
 const result=run(b,m,10,0,1)
 assert.ok(['passed','retry'].includes(result.status))
 assert.ok(result.value>0&&result.secondary>=100)
 assert.ok(b.speed<=8)
})
test('photo presets include four orthographic-style reference directions and focal length compensation',()=>{
 assert.equal(shotKeys.length,6)
 assert.deepEqual(referenceShots,['side','top','front','rear'])
 for(const id of shotKeys){
  const shot=photoShots[id],a=shotRig(id,16/9,shot.mm),b=shotRig(id,16/9,shot.mm*2)
  assert.equal(a.zoom,b.zoom*2)
  assert.ok(a.elevation>=0&&a.elevation<=Math.PI/2)
 }
})