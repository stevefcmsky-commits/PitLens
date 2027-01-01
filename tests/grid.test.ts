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

test('the same start distinguishes race-craft and true pace without a rubber-band bonus',()=>{
  const stats=[]
  for(const level of ['club','sport','pro'] as const){
    const b=new Bench('fer'),p=b.dynamics.path
    p.course=new Course({profile:'circuit',seed:93374})
    const g=new GridRace(b,new Bench('rbr'),level,'fer',22)
    g.green=g.started=true
    let t100=Infinity,maxSpeed=0,attack=false,defend=false,energySpent=false
    for(let i=0;i<700&&!g.result;i++){
      // Identical reference driver, course and slot at all difficulty levels.
      // Leave the player parked at P22 to measure the pack, not a handicap.
      g.step(.05)
      if(g.drivers.some(d=>d.speed*3.6>=100)&&!Number.isFinite(t100))t100=g.time
      maxSpeed=Math.max(maxSpeed,...g.drivers.map(d=>d.speed))
      if(g.drivers.some(d=>d.intent==='attack'))attack=true
      if(g.drivers.some(d=>d.intent==='defend'))defend=true
      if(g.drivers.some(d=>d.deploy))energySpent=true
    }
    assert.ok(attack&&energySpent,level+' pass and limited deployment')
    assert.equal(defend,level!=='club')
    assert.ok(maxSpeed<=g.difficulty.cap+.12,level+' no above-cap speed bonus')
    assert.ok(g.drivers.every(d=>d.reserve>=0&&d.reserve<=g.difficulty.energy))
    assert.ok(g.drivers.every(d=>d.travel>50&&d.wheelTravel.every(t=>t>0)))
    assert.ok(g.drivers.some(d=>Math.abs(d.wheelTravel[0]-d.wheelTravel[1])>.05),'inside/outside distance differs in corners')
    stats.push({t100,progress:g.drivers.map(d=>d.at).sort((a,b)=>a-b)[10],maxSpeed})
  }
  assert.ok(stats[0].t100>stats[1].t100&&stats[1].t100>stats[2].t100)
  assert.ok(stats[2].progress>stats[1].progress+35&&stats[1].progress>stats[0].progress+35)
  assert.ok(stats[0].maxSpeed<stats[1].maxSpeed&&stats[1].maxSpeed<stats[2].maxSpeed)
})
