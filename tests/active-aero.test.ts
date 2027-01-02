import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench} from '../src/bench.ts'
import {Course} from '../src/course.ts'
import {automaticStraight} from '../src/active-aero.ts'

const rig=()=>{
 const b=new Bench('fer');b.dynamics.path.course=new Course({profile:'sprint',seed:12345});b.speed=145;return b
}
test('default auto opens on long straight under power; brakes, wet conditions, pit limiter and stop close it',()=>{
 const b=rig();assert.equal(b.aeroAuto,true)
 assert.equal(b.updateAero(1,0,0),true);assert.equal(b.straight,true)
 assert.equal(b.updateAero(1,.1,0),true);assert.equal(b.straight,false)
 b.updateAero(1,0,0);b.pitLimiter=true;b.updateAero(1,0,0);assert.equal(b.straight,false)
 b.pitLimiter=false;b.updateAero(1,0,0);b.speed=0;b.updateAero(1,0,0);assert.equal(b.straight,false)
 const p=b.dynamics.path
 assert.equal(automaticStraight({path:p,speed:145,gear:4,gas:1,brake:0,steer:0,water:.25,blocked:false,open:true}),false)
})
test('explicit X override remains manual until reenabled',()=>{
 const b=rig();b.toggleAero();assert.equal(b.aeroAuto,false);assert.equal(b.straight,true)
 b.updateAero(0,1,0,true);assert.equal(b.straight,true)
 b.setAeroAuto(true);assert.equal(b.straight,false);b.updateAero(1,0,0);assert.equal(b.straight,true)
})
test('lookahead closes before curve; station, misalignment and steering prevent automatic opening',()=>{
 const b=rig(),path=b.dynamics.path;path.course=new Course({profile:'mixed',seed:12345});const course=path.course
 const pt=course.points.find(p=>p.curve===0&&course.locate(p.x,p.z).ahead>20&&course.locate(p.x,p.z).ahead<55)!
 assert.ok(pt);Object.assign(path,{x:pt.x,z:pt.z,heading:pt.heading});b.straight=true;b.updateAero(1,0,0);assert.equal(b.straight,false)
 path.course=undefined;b.updateAero(1,0,0);assert.equal(b.straight,false)
 const c=rig();c.dynamics.path.heading=.3;c.updateAero(1,0,0);assert.equal(c.straight,false)
 c.dynamics.path.heading=0;c.updateAero(1,0,.3);assert.equal(c.straight,false)
})
