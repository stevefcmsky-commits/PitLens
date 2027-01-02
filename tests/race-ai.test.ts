import test from 'node:test'
import assert from 'node:assert/strict'
import {GridRace} from '../src/grid-race.ts'
import {Bench} from '../src/bench.ts'
import {Course} from '../src/course.ts'
import {identity,rosterWithout,paceFactor,classify,teamPoints,referencePace,roster} from '../src/race-roster.ts'
import {packState,validatePack,interpolatePack} from '../src/pack-state.ts'
import {compileTrack,trackSeed,type TrackDesign} from '../src/custom-track.ts'
const design:TrackDesign={version:1,name:'AI Mini GP',vertices:[{x:-180,z:-180,r:60},{x:180,z:-180,r:60},{x:180,z:180,r:60},{x:-180,z:180,r:60}]}
const course=()=>new Course({profile:'circuit',seed:trackSeed(design),design})
const bench=(id:'fer'|'rbr')=>{const b=new Bench(id);b.dynamics.path.course=course();return b}
test('same-team humans use unique numbered seats and a 20-AI grid excludes both',()=>{
 const h=identity('fer',44),g=identity('fer',16),r=rosterWithout([h,g],12345,20)
 assert.equal(r.length,20);assert.ok(r.every(d=>d.id!=='fer'));assert.equal(new Set([...r,h,g].map(d=>d.number)).size,22)
 assert.deepEqual(rosterWithout([g,h],12345,20),r);assert.equal(roster.length,22)
 const a=bench('fer'),field=new GridRace(a,new Bench('fer'),'sport','fer',1,{number:44,second:g,count:20,laps:3})
 assert.equal(field.drivers.length,20);assert.ok(field.drivers.every(d=>d.id!=='fer'))
})
test('equalized power and gearing really match; reference factors affect the actual Bench',()=>{
 const f=new Bench('fer'),r=new Bench('rbr');f.setPerformance(true);r.setPerformance(true)
 assert.deepEqual(f.rates,r.rates)
 for(let i=0;i<150;i++){f.drive(.02,1,0,0);r.drive(.02,1,0,0)}
 assert.equal(f.speed,r.speed);assert.deepEqual(f.dynamics.tyres.map(t=>t.wear),r.dynamics.tyres.map(t=>t.wear))
 const e=new Bench('cad'),p=new Bench('cad');e.setPerformance(true,1);p.setPerformance(false,paceFactor('cad','reference'))
 assert.notEqual(p.performance,e.performance);assert.equal(referencePace.mer,1)
 for(let i=0;i<250;i++){e.drive(.02,1,0,0);p.drive(.02,1,0,0)}
 assert.ok(Math.abs(p.speed-e.speed)>1)
})
test('custom-circuit full three-lap race never completes at lap one, returns unique real classification',()=>{
 assert.ok(compileTrack(design).ok)
 const a=bench('fer'),g=new GridRace(a,new Bench('rbr'),'club','fer',1,{laps:3,number:16})
 g.green=g.started=true
 let crossedFirst=false
 for(let i=0;i<12000&&!g.result;i++){
   const p=a.dynamics.path,h=p.course!.locate(p.x,p.z),cmd=g.line.drive(a,h.at,0)
   a.step(.05,cmd.gas,cmd.brake,cmd.direction);g.step(.05)
   if(g.timer.number===2){crossedFirst=true;assert.equal(g.result,undefined)}
 }
 assert.ok(crossedFirst);assert.equal(g.timer.number,4);assert.ok(Number.isFinite(g.playerTime));assert.ok(g.result==='won'||g.result==='lost')
 assert.equal(g.drivers.length,21);assert.equal(new Set([g.playerNumber,...g.drivers.map(d=>d.number)]).size,22)
})
test('host AI advances independently on a mixed grid; client packets are finite and interpolation stable',()=>{
 const a=bench('fer'),g=new GridRace(a,new Bench('rbr'),'sport','fer',1,{laps:3,second:identity('rbr',3),count:6})
 const from=g.drivers.map(packState)
 for(let i=1;i<=1000;i++)g.sharedStep(.04,i*.04,[{at:0,lane:-1.8,speed:0},{at:0,lane:1.8,speed:0}])
 const to=g.drivers.map(packState);assert.ok(to.some(d=>d.progress>100));assert.ok(to.every(d=>d.wheelTravel.every(t=>t>0)))
 assert.deepEqual(validatePack(to,6,g.line.course.lap,3),to)
 assert.equal(validatePack([{...to[0],x:NaN},...to.slice(1)],6,g.line.course.lap,3),undefined)
 assert.equal(validatePack(to.slice(0,5),6,g.line.course.lap,3),undefined)
 const mid=interpolatePack(from[0],to[0],.5);assert.ok(Math.abs(mid.x-(from[0].x+to[0].x)/2)<1e-7)
 const result=classify([{id:'fer',number:44,label:'YOU',progress:1000,finish:40,penalty:3},{id:'rbr',number:3,label:'AI',progress:1000,finish:41,penalty:0},{id:'fer',number:16,label:'RIVAL',progress:900,finish:null,penalty:0}]);assert.deepEqual(result.map(r=>r.number),[3,44,16])
})

test('final-only team points combine teammates, correctly include penalties and split tied positions',()=>{
 const rows=[{id:'fer' as const,number:44,label:'YOU',progress:1000,finish:40,penalty:1},{id:'fer' as const,number:16,label:'RIVAL',progress:1000,finish:39,penalty:0},{id:'rbr' as const,number:3,label:'AI',progress:1000,finish:41.01,penalty:0}]
 assert.equal(teamPoints([{...rows[0],finish:null},...rows.slice(1)]),undefined)
 assert.deepEqual(teamPoints(rows),[{id:'fer',points:41.5},{id:'rbr',points:16.5}])
 assert.deepEqual(teamPoints(rows.slice(0,2)),[{id:'fer',points:43}])
})
