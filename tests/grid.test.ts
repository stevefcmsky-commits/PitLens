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
    g.green=true;g.started=true
    for(let i=0;i<3600&&!g.result;i++){
      const h=c.locate(p.x,p.z),cmd=g.line.drive(a,h.at,0)
      a.step(.05,cmd.gas,cmd.brake,cmd.direction)
      g.step(.05)
      assert.ok(g.rank>=1&&g.rank<=22&&Number.isFinite(g.gap))
    }
    assert.deepEqual(g.drivers.map(d=>d.id),order)
    assert.ok(g.result)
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
