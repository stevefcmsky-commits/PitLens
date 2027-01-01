import test from 'node:test'
import assert from 'node:assert/strict'
import {GridRace} from '../src/grid-race.ts'
import {Course} from '../src/course.ts'
import {Bench} from '../src/bench.ts'
import {teams} from '../src/teams.ts'

test('three standing starts pair all eleven teams; race order survives lap timing',()=>{
  for(const level of ['club','sport','pro'] as const){
    const a=new Bench('fer'),p=a.dynamics.path
    const c=p.course=new Course({profile:'circuit',seed:12345})
    const g=new GridRace(a,new Bench('rbr'),level,'fer',level==='club'?22:level==='sport'?12:1)
    const ids=['fer',...g.drivers.map(d=>d.id)]
    for(const t of teams)assert.equal(ids.filter(id=>id===t.id).length,2)
    const order=g.drivers.map(d=>d.id)
    g.step(.05);assert.equal(g.time,0)
    let cornering=0
    g.green=true;g.started=true
    for(let i=0;i<3600&&!g.result;i++){
      const h=c.locate(p.x,p.z),cmd=g.line.drive(a,h.at,0)
      a.step(.05,cmd.gas,cmd.brake,cmd.direction)
      g.step(.05)
      if(g.drivers.some(d=>Math.abs(d.across)>.45))cornering++
      assert.ok(g.rank>=1&&g.rank<=22&&Number.isFinite(g.gap))
    }
    assert.deepEqual(g.drivers.map(d=>d.id),order)
    assert.ok(g.result==='won'||g.result==='lost')
    assert.ok(cornering>300)
    assert.ok(g.drivers.every(d=>d.at>0))
    assert.ok(g.drivers.every(d=>Number.isFinite(d.car.dynamics.path.x)))
  }
})

test('all 22 grid slots are selectable independently of opponent pace',()=>{
  for(let i=1;i<=22;i++){
    const b=new Bench('fer')
    b.dynamics.path.course=new Course({profile:'circuit',seed:12345})
    const g=new GridRace(b,new Bench('rbr'),'sport','fer',i)
    assert.equal(g.start,i)
    assert.equal(g.drivers.filter(d=>d.at>0).length,i-1)
    assert.equal(g.level,'sport')
  }
})

test('the pack commits to passes and leaves lateral space on different circuits',()=>{
  for(const seed of [93374,55248]){
    const a=new Bench('fer'),p=a.dynamics.path
    const c=p.course=new Course({profile:'circuit',seed})
    const g=new GridRace(a,new Bench('rbr'),'sport','fer',22)
    g.green=g.started=true
    let passes=false
    for(let step=0;step<4800&&!g.result;step++){
      const h=c.locate(p.x,p.z),cmd=g.line.drive(a,h.at,0)
      a.step(.05,cmd.gas,cmd.brake,cmd.direction)
      g.step(.05)
      for(let i=0;i<g.drivers.length;i++){
        const d=g.drivers[i]
        assert.ok(Math.abs(d.lane)<4.5)
        for(let j=0;j<i;j++){
          const o=g.drivers[j]
          if(o.at<d.at)passes=true
          assert.ok(Math.abs(d.lane-o.lane)>1.93||Math.abs(d.at-o.at)>=5.3)
        }
      }
    }
    assert.ok(passes&&Number.isFinite(g.playerTime))
  }
})
