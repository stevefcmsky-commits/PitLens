import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceMechanicalAngle,mechanicalRates,defaultMechanicalRate,teachingAngularSpeed,mechanicalRateOf} from '../src/mechanical-playback.ts'

test('mechanical presets have visible teaching-rate ratios and preserve the original slow speed',()=>{
 assert.deepEqual(mechanicalRates,[.5,1,2])
 assert.equal(defaultMechanicalRate,.5)
 assert.equal(teachingAngularSpeed*defaultMechanicalRate,2.25)
 for(const rate of mechanicalRates){
  assert.equal(mechanicalRateOf(rate),rate)
  assert.equal(mechanicalRateOf(String(rate)),rate)
  for(const hz of [30,60,120]){
   let theta=0
   for(let i=0;i<hz;i++)theta=advanceMechanicalAngle(theta,1/hz,rate,true)
   assert.ok(Math.abs(theta-teachingAngularSpeed*rate)<1e-9)
  }
 }
 for(const bad of ['', 'fast',-1,0,.25,3,Infinity,NaN])assert.equal(mechanicalRateOf(bad),undefined)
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