
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {LapTimer} from '../src/course.ts'

function run(timer:LapTimer,dt=.12,offAt=0){
 const length=timer.length
 let at=0
 for(let i=1;i<500;i++){
  at=(at+9)%length
  const done=timer.step(at,offAt===i?9:0,dt)
  if(done)return
 }
 throw Error('lap did not complete')
}
test('sector checkpoints interpolate time, sum to completed lap, and record actual valid PB only',()=>{
 const lap=new LapTimer(300)
 run(lap)
 assert.equal(lap.number,2)
 const {last,lastValid,bestLap}=lap.splits
 assert.ok(lastValid)
 assert.ok(last.every(s=>s!==null))
 assert.ok(Math.abs(last.reduce<number>((sum,s)=>sum+(s??0),0)-lap.last)<1e-7)
 assert.ok(Math.abs((last[0]??0)-100/9*.12)<1e-7)
 assert.equal(lap.splits.current[0],null)
 assert.equal(lap.splits.lastDeltas[0],null)
 assert.equal(lap.best,lap.last)
 assert.ok(Math.abs(bestLap[2]!-lap.best)<1e-7)
})
test('timing compares completed checkpoints only, backwards motion cannot overwrite a split',()=>{
 const lap=new LapTimer(300)
 for(let i=1;i<=30;i++)lap.step(i*10%300,0,.12)
 assert.equal(lap.splits.checkpointDelta(lap),null)
 for(let i=1;i<=10;i++)lap.step(i*10,0,.1)
 const value=lap.splits.current[0]
 assert.ok(value!==null)
 assert.ok(lap.splits.deltas[0]!<0)
 assert.ok(lap.splits.checkpointDelta(lap)!<0)
 lap.step(90,0,.1);lap.step(100,0,.1)
 assert.equal(lap.splits.current[0],value)
})
test('invalid lap and recovery do not contaminate PB or invent skipped segment timings',()=>{
 const lap=new LapTimer(300)
 for(let i=1;i<=30;i++)lap.step(i*10%300,0,.12)
 const old=[...lap.splits.best],pb=lap.best
 for(let i=1;i<=30;i++)lap.step(i*10%300,i===11?9:0,.08)
 assert.equal(lap.last,0)
 assert.equal(lap.best,pb)
 assert.deepEqual(lap.splits.best,old)
 lap.recover(145)
 for(let pos=155;pos<=305;pos+=10)lap.step(pos%300,0,.09)
 assert.equal(lap.splits.lastValid,false)
 assert.equal(lap.splits.last[0],null)
 assert.equal(lap.splits.last[1],null)
 assert.deepEqual(lap.splits.best,old)
})
