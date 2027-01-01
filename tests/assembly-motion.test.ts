import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advanceAssembly,assemblyDuration,assemblyPose,assemblyShot,assemblyLightGate,joints,solveShoulder} from '../src/assembly-motion.ts'
import type {Part} from '../src/car.ts'
const parts:Part[]=['floor','chassis','cockpit','battery','v6','turbo','gearbox','electric','exhaust','front-suspension','rear-suspension','brakes','sidepods','boards','engine-cover','nose','halo','mirrors','front-wing','front-plates','rear-wing','rear-plates','ftm','rain-light','front-wheels','rear-wheels','cameras']
test('assembly never skips to the end after a stalled frame, and duration is eighteen seconds at normal frame rate',()=>{
  let p=0
  p=advanceAssembly(p,4)
  assert.ok(p<.02)
  for(let i=0;i<60*assemblyDuration;i++)p=advanceAssembly(p,1/60)
  assert.equal(p,1)
})
test('all exterior model groups seat exactly at the unchanged showroom geometry and internals close under the panels',()=>{
  const internals=new Set(['v6','turbo','gearbox','electric','battery'])
  for(const key of parts)for(const side of [-1,0,1]){
    const end=assemblyPose(key,side,1)
    assert.equal(end.x,0,key);assert.equal(end.y,0,key);assert.equal(end.z,0,key)
    assert.equal(end.visible,!internals.has(key),key)
    if(!internals.has(key))assert.equal(end.alpha,1,key)
  }
})
test('left and right wheels remain axial throughout their seating stroke',()=>{
  for(const key of ['front-wheels','rear-wheels'] as const){
    let last=Infinity
    for(let i=0;i<=100;i++){
      const p=i/100,l=assemblyPose(key,1,p),r=assemblyPose(key,-1,p)
      assert.equal(l.x,0);assert.equal(l.y,0);assert.ok(Math.abs(l.z+r.z)<1e-9)
      assert.ok(Math.abs(l.z)<=last+1e-9);last=Math.abs(l.z)
    }
  }
})
test('six-axis robot solve is finite on typical working poses and at its reach limit',()=>{
  assert.ok(joints.upper>1&&joints.fore>1)
  for(const radius of [.25,1.2,1.8,2.3,4])for(const height of [.2,.7,1.9])for(const pitch of [0,Math.PI/2]){
    const pose=solveShoulder(radius,height,pitch)
    assert.ok(Object.values(pose).every(Number.isFinite))
    assert.ok(Math.abs(pose.shoulder+pose.elbow+pose.wrist-pitch)<1e-9)
  }
})

test('starts with an empty cell and gradually exposes the mechanical build before bodywork',()=>{
  assert.ok(parts.every(part=>!assemblyPose(part,0,0).visible))
  assert.equal(assemblyPose('floor',0,.125).visible,true)
  assert.equal(assemblyPose('v6',0,.30).visible,true)
  assert.equal(assemblyPose('engine-cover',0,.30).visible,false)
  assert.equal(assemblyPose('front-wheels',1,.61).visible,false)
  assert.equal(assemblyPose('front-wheels',1,1).visible,true)
})
test('seven distinct camera setups are traversed in order and the match cuts are darker',()=>{
  const seen=new Set(Array.from({length:201},(_,i)=>assemblyShot(i/200).index))
  assert.deepEqual([...seen],[0,1,2,3,4,5,6])
  for(const seam of [.15,.29,.45,.61,.76]){
    assert.ok(assemblyLightGate(seam)<.2)
    assert.ok(assemblyLightGate(seam+.04)>.95)
  }
})
