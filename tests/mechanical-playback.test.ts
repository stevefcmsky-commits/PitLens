import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceMechanicalAngle,minMechanicalRate,maxMechanicalRate,mechanicalRateStep,defaultMechanicalRate,teachingAngularSpeed,mechanicalRateOf} from '../src/mechanical-playback.ts'

test('mechanical rate spans fine slow motion through 12x with consistent simulation-time speed',()=>{
 assert.equal(minMechanicalRate,.25)
 assert.equal(maxMechanicalRate,12)
 assert.equal(defaultMechanicalRate,1.5)
 assert.equal(mechanicalRateStep,.25)
 for(const rate of [.25,.5,1.5,2,3.75,7.5,12]){
  assert.equal(mechanicalRateOf(rate),rate)
  assert.equal(mechanicalRateOf(String(rate)),rate)
  for(const hz of [30,60,120]){
   let theta=0
   for(let i=0;i<hz;i++)theta=advanceMechanicalAngle(theta,1/hz,rate,true)
   assert.ok(Math.abs(theta-teachingAngularSpeed*rate)<1e-9)
  }
 }
 for(const bad of ['', 'fast',-1,0,.24,12.01,Infinity,NaN])assert.equal(mechanicalRateOf(bad),undefined)
})

test('speed changes and pauses keep the accumulated mechanical phase; stalled frames stay capped',()=>{
 let theta=2.3
 theta=advanceMechanicalAngle(theta,.02,.5,true)
 assert.ok(Math.abs(theta-2.345)<1e-12)
 const before=theta
 theta=advanceMechanicalAngle(theta,.02,2,false)
 assert.equal(theta,before)
 theta=advanceMechanicalAngle(theta,.02,2,true)
 assert.ok(Math.abs(theta-before-.18)<1e-12)
 const resumed=theta
 theta=advanceMechanicalAngle(theta,2,1,true)
 assert.ok(Math.abs(theta-resumed-.225)<1e-12)
 assert.equal(advanceMechanicalAngle(theta,0,2,true),theta)
 assert.equal(advanceMechanicalAngle(theta,-1,2,true),theta)
 assert.equal(advanceMechanicalAngle(theta,NaN,2,true),theta)
})