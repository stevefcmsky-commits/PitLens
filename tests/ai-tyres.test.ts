import test from 'node:test'
import assert from 'node:assert/strict'
import {AiTyres} from '../src/ai-tyres.ts'
import {GridRace} from '../src/grid-race.ts'
import {Course} from '../src/course.ts'
import {Bench} from '../src/bench.ts'
import {packState,validatePack} from '../src/pack-state.ts'
import type {Compound} from '../src/service.ts'

test('AI compounds are selected at grid, then only changed by completed parked service',()=>{
 const tyres=new AiTyres(43)
 tyres.start(0);assert.equal(tyres.compound,'medium')
 const first=tyres.getGrip(.85,60)
 assert.ok(first<.5)
 for(let i=0;i<100;i++)tyres.decide(1500,45,0,0,.85,3200,9600,.05,55+i*.05)
 assert.equal(tyres.phase,'queued');assert.equal(tyres.compound,'medium');assert.equal(tyres.next,'wet')
 assert.ok(tyres.stopAt>3200)
 assert.equal(tyres.stops,0)
 // Wet weather may be selected before lights out, without any stop.
 const wetGrid=new AiTyres(44);wetGrid.start(.85)
 assert.equal(wetGrid.compound,'wet');assert.equal(wetGrid.stops,0)
})

function run(count:number,time:number){
 const a=new Bench('fer'),course=a.dynamics.path.course=new Course({profile:'circuit',seed:12345})
 const g=new GridRace(a,new Bench('rbr'),'sport','fer',1,{laps:5,count})
 type Trace={compound:Compound,stop?:number,travel:number,wet:number,intermediate:number,atService?:number}
 const log=new Map(g.drivers.map(d=>[d.number,{compound:'medium',travel:0,wet:0,intermediate:0} as Trace]))
 for(let tick=0;tick<=time*20;tick++){
   const t=tick*.05
   a.dynamics.water=t<35?0:t<165?.86:.34
   g.sharedStep(.05,t,[])
   for(const d of g.drivers){
     const tr=log.get(d.number)!,tyre=d.tyres
     assert.ok(Number.isFinite(d.at)&&Number.isFinite(d.speed)&&d.speed>=0)
     assert.ok(tyre.wear>=0&&tyre.wear<=1)
     if(tyre.phase==='service'){
       assert.ok(d.speed<.12,'AI stopped in service')
       assert.ok(d.lane< -2.6&&d.lane> -4.25,'marked right bay')
       if(tr.stop===undefined){tr.stop=t;tr.atService=d.at}
     }
     if(tr.compound!==tyre.compound){
       assert.ok(tr.stop!==undefined&&t-tr.stop>=2.85,'compound change only after timed stop')
       assert.ok(Math.abs(d.at-tr.atService!)<2,'no position reset when changing tyres')
       assert.ok(tyre.wear<.005,'fresh tyre after actual service')
       if(tyre.compound==='wet')tr.wet++
       if(tyre.compound==='intermediate')tr.intermediate++
       tr.compound=tyre.compound;tr.stop=undefined;tr.atService=undefined
     }else if(tyre.phase==='exit'&&tr.stop!==undefined){ // same-spec worn tyre stop
       assert.ok(t-tr.stop>=2.85);tr.stop=undefined;tr.atService=undefined
     }
     tr.travel=d.travel
   }
 }
 return {g,log,course}
}

test('six autonomous drivers retain dry tyres until they pit, then change wet to intermediate as rain eases',()=>{
 const {g,log,course}=run(6,278)
 for(const tr of log.values()){assert.ok(tr.wet>=1&&tr.intermediate>=1);assert.ok(tr.travel>2*course.lap)}
 assert.ok(g.drivers.every(d=>d.tyres.stops>=2&&d.speed>0))
 const states=g.drivers.map(packState)
 assert.ok(validatePack(states,states.length,course.lap,5))
 assert.ok(validatePack([{...states[0],compound:'snow'},...states.slice(1)],states.length,course.lap,5))
 assert.equal(validatePack([{...states[0],compound:'invalid'},...states.slice(1)],states.length,course.lap,5),undefined)
 assert.equal(validatePack([{...states[0],wear:1.5},...states.slice(1)],states.length,course.lap,5),undefined)
 assert.equal(validatePack([{...states[0],pit:'warp'},...states.slice(1)],states.length,course.lap,5),undefined)
})

test('twenty computer opponents queue multiple bay positions, avoid static overlap, and keep racing in heavy rain',()=>{
 const {g,log,course}=run(20,280)
 // Late arrivals may correctly choose intermediates directly after the rain eases.
 assert.ok([...log.values()].filter(x=>x.wet>=1).length>=12)
 assert.ok([...log.values()].every(x=>x.wet+x.intermediate>=1&&x.travel>course.lap))
 assert.ok(g.drivers.every(x=>x.at>course.lap&&x.travel>course.lap))
 assert.ok(g.drivers.every(x=>x.tyres.stops>=1))
 // Same-distance occupied bays remain separated front-to-rear even in traffic.
 for(const [i,d] of g.drivers.entries())for(const o of g.drivers.slice(i+1))
  assert.ok(Math.abs(d.lane-o.lane)>1.93||Math.abs(d.at-o.at)>=5.3)
})

test('AI chooses snow tyre only at the grid or a queued physical crossover stop',()=>{
 const a=new AiTyres(44);a.start(0,.9);assert.equal(a.compound,'snow')
 const b=new AiTyres(43);b.start(0)
 for(let i=0;i<100;i++)b.decide(1500,30,0,0,0,3200,9600,.05,55+i*.05,.85)
 assert.equal(b.phase,'queued');assert.equal(b.next,'snow');assert.equal(b.compound,'medium')
 assert.ok(a.getGrip(0,35,1)>b.getGrip(0,35,1))
})
