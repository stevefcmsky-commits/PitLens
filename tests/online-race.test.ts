import test from 'node:test'
import assert from 'node:assert/strict'
import {RaceClock,snapshot,interpolate,result,type RaceSnapshot} from '../src/race-sync.ts'
const v:RaceSnapshot={seq:1,time:31,x:12,z:-23,heading:Math.PI-.02,speed:180,steer:0,travel:450,wing:0,progress:405,penalty:0,finish:null}
test('race clock estimates remote monotonic offset and rejects stale pong',()=>{
 const c=new RaceClock();c.ping(1000)
 assert.equal(c.pong(1000,1810,1020),true)
 assert.equal(c.rtt,20);assert.equal(c.offset,800);assert.equal(c.local(9000),8200)
 c.ping(2000);assert.equal(c.pong(1000,1810,2020),false)
})
test('validate finite multiplayer snapshots and multi-lap bounds',()=>{
 assert.ok(snapshot(v,800))
 assert.equal(snapshot({...v,speed:NaN},800),undefined)
 assert.equal(snapshot({...v,progress:1100},800),undefined)
 assert.ok(snapshot({...v,progress:1600,travel:1650,time:90},800,3))
 assert.equal(snapshot({...v,finish:80},800),undefined)
 assert.equal(snapshot({...v,penalty:-3},800),undefined)
})
test('interpolation crosses yaw seam without rotating the long way',()=>{
 const b={...v,x:22,heading:-Math.PI+.02}
 const mid=interpolate(v,b,.5)
 assert.equal(mid.x,17);assert.ok(Math.abs(Math.abs(mid.heading)-Math.PI)<.01)
})
test('classification includes track penalties and dead heat',()=>{
 assert.equal(result(40,3,42,0),'loss')
 assert.equal(result(40,0,42,0),'win')
 assert.equal(result(40.01,0,40,0),'tie')
})


import {Bench} from '../src/bench.ts'
import {Course} from '../src/course.ts'
import {RaceLine} from '../src/race-line.ts'
import {compileTrack,trackSeed,type TrackDesign} from '../src/custom-track.ts'
import {RaceTiming} from '../src/race-sync.ts'
test('real Bench drives closed circuit to one-lap and three-lap classifications',()=>{
 const design:TrackDesign={version:1,name:'Test mini GP',vertices:[{x:-180,z:-180,r:60},{x:180,z:-180,r:60},{x:180,z:180,r:60},{x:-180,z:180,r:60}]}
 assert.ok(compileTrack(design).ok)
 const course=new Course({profile:'circuit',seed:trackSeed(design),design})
 const run=(laps:number,id:'fer'|'rbr',pace:'club'|'sport')=>{
   const car=new Bench(id),p=car.dynamics.path
   p.course=course;p.z=id==='fer'?-1.8:1.8
   const timer=new RaceTiming(course.lap,laps),line=new RaceLine(course,pace),dt=1/30
   let brake=false
   for(let i=1;i<30*420*laps&&timer.finish===null;i++){
     const here=course.locate(p.x,p.z),cmd=line.drive(car,here.at)
     car.drive(dt,cmd.gas,cmd.brake,cmd.direction,true)
     const there=course.locate(p.x,p.z)
     timer.step(there.at,there.distance,dt,i*dt)
     brake||=car.brake>.1
     if(timer.timer.number<=laps)assert.equal(timer.finish,null)
   }
   assert.ok(brake);assert.ok(timer.finish!==null&&timer.finish>10)
   assert.equal(timer.timer.number,laps+1);assert.equal(timer.progress,laps*course.lap)
   assert.equal(timer.penalty,0)
   return timer
 }
 const one=run(1,'fer','sport'),a=run(3,'fer','sport'),b=run(3,'rbr','club')
 assert.ok(a.finish!>one.finish!*2.5)
 assert.equal(result(a.finish!,a.penalty,b.finish!,b.penalty),'win')
 assert.equal(result(b.finish!,b.penalty,a.finish!,a.penalty),'loss')
})


// Online race timestamps follow the synchronized monotonic wall clock, not
// capped rendering/physics time. Feed the same real motion to two clocks.
test('slow-render online laps use elapsed wall time and valid split totals',()=>{
 const design:TrackDesign={version:1,name:'Timed mini GP',vertices:[{x:-180,z:-180,r:60},{x:180,z:-180,r:60},{x:180,z:180,r:60},{x:-180,z:180,r:60}]}
 assert.ok(compileTrack(design).ok)
 const course=new Course({profile:'circuit',seed:trackSeed(design),design})
 const car=new Bench('fer'),p=car.dynamics.path
 p.course=course;p.z=-1.8
 const physical=new RaceTiming(course.lap,3),wall=new RaceTiming(course.lap,3),line=new RaceLine(course,'sport')
 const dt=1/30,periods=[.120,.045,.140,.034,.180]
 let elapsed=0,lapSum=0,lapCount=0
 for(let i=1;i<30*420*3&&wall.finish===null;i++){
   const here=course.locate(p.x,p.z),cmd=line.drive(car,here.at)
   car.drive(dt,cmd.gas,cmd.brake,cmd.direction,true)
   const there=course.locate(p.x,p.z),before=wall.timer.number
   elapsed+=periods[i%periods.length]
   physical.step(there.at,there.distance,dt,i*dt)
   wall.step(there.at,there.distance,dt,elapsed)
   if(wall.timer.number>before){
      lapCount++
      assert.ok(wall.timer.last>0)
      assert.ok(wall.timer.splits.last.every(v=>v!==null&&v>0))
      const splitSum=wall.timer.splits.last.reduce<number>((acc,v)=>acc+(v??0),0)
      assert.ok(Math.abs(splitSum-wall.timer.last)<1e-6)
      lapSum+=wall.timer.last
   }
 }
 assert.equal(lapCount,3)
 assert.ok(wall.finish!==null&&physical.finish!==null)
 assert.ok(wall.finish!>physical.finish!*2.5)
 assert.ok(Math.abs(wall.finish!-lapSum)<1e-6)
 assert.ok(elapsed-wall.finish!>=0&&elapsed-wall.finish!<=Math.max(...periods)+1e-7)
})
test('online clock resists backward timing and still rejects implausible jumps',()=>{
 const timing=new RaceTiming(300,1)
 timing.step(3,0,.03,.10)
 timing.step(4,0,.03,.08)
 assert.equal(timing.elapsed,.1)
 assert.equal(timing.timer.elapsed,.1)
 timing.step(90,0,.03,5.1)
 assert.equal(timing.timer.valid,false)
})

