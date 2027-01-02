import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench,reverseLimit,gearLabel} from '../src/bench.ts'
import {ContinuousRun} from '../src/moment.ts'
import {teams} from '../src/teams.ts'
import {Course} from '../src/course.ts'
import {DrivePath} from '../src/drive-path.ts'
import {railReach} from '../src/barrier.ts'

const dt=1/120
function tick(b:Bench,seconds:number,gas=0,brake=1,steer=0,allow=true){for(let i=0;i<seconds/dt;i++)b.drive(dt,gas,brake,steer,false,allow)}

test('holding a brake at rest enters reverse after a dwell, but ordinary brake and launch/AI remain stationary',()=>{
  const b=new Bench('fer')
  tick(b,2,0,1,0,false);assert.equal(b.gear,1);assert.equal(b.speed,0)
  tick(b,.2);assert.equal(b.gear,1);assert.equal(b.speed,0)
  tick(b,.2,0,0);tick(b,.2);assert.equal(b.gear,1)
  tick(b,3);assert.equal(gearLabel(b.gear),'R')
  assert.ok(b.dynamics.path.x>3)
  assert.ok(b.dynamics.longitudinal<0)
  assert.ok(b.dynamics.tyres.every(t=>t.rim<0&&t.travel<0))
  assert.ok(b.speed>10&&b.speed<=reverseLimit+.3)
})

test('all teams brake forward before reversing and brake backwards before W drives forwards',()=>{
 for(const team of teams){
  const b=new Bench(team.id)
  tick(b,4,1,0)
  assert.ok(b.speed>75)
  for(let n=0;n<1000&&b.speed>.12;n++){
    b.drive(dt,0,1,0,false,true)
    if(b.speed>.12)assert.ok(b.gear>0)
  }
  assert.ok(b.speed<=.12)
  const stopped=b.dynamics.path.x
  tick(b,3);assert.equal(b.gear,-1)
  assert.ok(b.dynamics.path.x>stopped+3)
  assert.ok(!b.shift(1))
  const initial=b.dynamics.longitudinal
  b.drive(dt,1,0,0,false,true)
  assert.ok(b.dynamics.longitudinal<0&&b.dynamics.longitudinal>=initial-.04)
  tick(b,2,1,0)
  assert.ok(b.gear>0&&b.dynamics.longitudinal>0&&b.speed>25)
 }
})

test('reverse steering mirrors the bicycle path; release holds the car still and manual choice persists',()=>{
  const a=new Bench('fer'),b=new Bench('fer')
  a.auto=b.auto=false
  tick(a,3,0,1,.75)
  tick(b,3,0,1,-.75)
  assert.ok(a.dynamics.path.heading>0&&b.dynamics.path.heading<0)
  assert.ok(Math.abs(a.dynamics.path.z+b.dynamics.path.z)<1e-8)
  tick(a,2,0,0);assert.equal(a.gear,1);assert.equal(a.speed,0);assert.equal(a.auto,false)
  const stopped=a.dynamics.path.pose()
  tick(a,1,0,0);assert.deepEqual(a.dynamics.path.pose(),stopped)
  a.grid();assert.equal(a.gear,1);assert.equal(a.speed,0)
})

test('reverse rear contact uses the real guardrail and the car can recover forwards',()=>{
  const p=new DrivePath(3.4);p.course=new Course({profile:'sprint',seed:12345})
  const b=new Bench('fer',p);p.x=-43;p.z=8;p.heading=-Math.PI/2
  let hit=false
  for(let i=0;i<1200;i++){b.drive(dt,0,1,0,false,true);hit||=b.dynamics.barrierImpact>0}
  assert.ok(hit);assert.ok(p.z<railReach-2.65)
  const before=p.z
  tick(b,2,1,0)
  assert.ok(p.z<before-1)
})

test('reverse time-freeze preserves the direction and resumes forward only from rest',()=>{
 const start={speed:12,gear:-1,rpm:5200,steer:0,wing:0,travel:-2,heave:0,pitch:0,roll:0}
 const run=new ContinuousRun('fer',start)
 const moving=run.sample(1200),stopped=run.sample(2600),forward=run.sample(4200)
 assert.equal(moving.gear,-1);assert.ok(moving.travel<start.travel)
 assert.equal(stopped.gear,1);assert.equal(stopped.speed,0)
 assert.ok(forward.gear>0&&forward.speed>0)
 for(const frame of [moving,stopped,forward])assert.ok(Object.values(frame).every(Number.isFinite))
})
