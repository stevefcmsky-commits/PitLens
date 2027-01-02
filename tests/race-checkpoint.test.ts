import test from 'node:test'
import assert from 'node:assert/strict'
import {GridRace} from '../src/grid-race.ts'
import {Bench,StartLights} from '../src/bench.ts'
import {Course} from '../src/course.ts'
import {CheckpointHistory,raceState,restoreRace,flatState,restoreFlat} from '../src/race-checkpoint.ts'
import {Service} from '../src/service.ts'

function setup(){const a=new Bench('fer'),p=a.dynamics.path;p.course=new Course({profile:'circuit',seed:12345});const g=new GridRace(a,new Bench('rbr'),'sport','fer',12,{laps:3});g.started=g.green=true;return g}
function advance(g:GridRace,frames:number){for(let i=0;i<frames&&!g.result;i++){
 const p=g.player.dynamics.path,h=p.course!.locate(p.x,p.z),cmd=g.line.drive(g.player,h.at,0)
 g.player.drive(.04,cmd.gas,cmd.brake,cmd.direction,true);g.step(.04)
}}
test('checkpoint restores actual 22-car dynamics, all tyre measurements, AI service, splits, penalties and timing',()=>{
 const g=setup();advance(g,175);g.player.dynamics.tyres[0].temperature=92;g.player.dynamics.tyres[0].wear=.43
 g.drivers[0].tyres.wear=.42;g.drivers[0].tyres.phase='queued';g.drivers[0].tyres.next='wet';g.drivers[0].tyres.stopAt=g.line.course.lap+66
 const state=raceState(g);advance(g,120);const expected=raceState(g)
 g.penalty+=6;g.player.dynamics.tyres[0].wear=.91;g.timer.splits.current[0]=12;g.finish('out')
 restoreRace(g,state);assert.deepEqual(raceState(g),state);assert.equal(g.result,undefined)
 advance(g,120);assert.deepEqual(raceState(g),expected,'same physical inputs replay the same actual race state')
})
test('checkpoint history is bounded and rewinds from actual recorded state, deleting the abandoned future',()=>{
 const h=new CheckpointHistory<number>(8,.25)
 for(let i=0;i<=100;i++)h.record(i*.25,()=>i)
 assert.ok(h.seconds>=7.75&&h.seconds<=8.25)
 const r=h.rewind(25,5)!;assert.equal(r.time,20);assert.equal(r.state,80);assert.equal(r.seconds,5)
 assert.ok(h.target(20,5)!.time>=16.5);h.record(20.25,()=>901);assert.equal(h.target(20.5,.25)?.state,901)
 h.clear();assert.equal(h.rewind(0),undefined)
})
test('paused countdown is postponed and a mid-service tyre checkpoint resumes exact animation stage',()=>{
 const lights=new StartLights(1000,1000);assert.equal(lights.frame(2000),2);lights.postpone(5000);assert.equal(lights.frame(7000),2);assert.equal(lights.frame(8800),5);assert.equal(lights.frame(9600),0)
 const s=new Service();s.compound='wet';s.phase='ready';s.start(true);for(let i=0;i<45;i++)s.tick(.02,0)
 const state=flatState(s),tyres=s.tyres.map(flatState);for(let i=0;i<120;i++)s.tick(.02,0);const end=flatState(s),endTyres=s.tyres.map(flatState)
 restoreFlat(s,state);s.tyres.forEach((t,i)=>restoreFlat(t,tyres[i]));for(let i=0;i<120;i++)s.tick(.02,0);assert.deepEqual(flatState(s),end);assert.deepEqual(s.tyres.map(flatState),endTyres)
})
