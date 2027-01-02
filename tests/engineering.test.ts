import {test} from 'node:test'
import assert from 'node:assert/strict'
import {align,nearest,lapTime,difference} from '../src/laps.ts'
import {flapAngle,resumeTravel,slowTravel} from '../src/wing.ts'
import {guide} from '../src/parts.ts'
import type {Part} from '../src/car.ts'
import {specs,regulation} from '../src/specs.ts'
import {lastFiling,component,reports} from '../src/filings.ts'
import {teams} from '../src/teams.ts'
import data from '../data/monza.json' with {type:'json'}

const close=(a:number,b:number,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('every functional group links two labelled measurements to a specific FIA article',()=>{
  assert.deepEqual(Object.keys(specs).sort(),Object.keys(guide).sort())
  assert.equal(new URL(regulation).host,'www.fia.com')
  assert.match(regulation,/iss_21.*\.pdf$/)
  for(const id of Object.keys(specs) as Part[]){
    const {page,article,metrics,note}=specs[id]
    assert.ok(page>=1&&page<=213)
    assert.match(article,/^C(?:\d+\.\d+|2 · `19)/)
    assert.ok(note.every(s=>s.length>22))
    for(const [value,zh,en] of metrics)assert.ok(/\d/.test(value)&&zh&&en)
    for(const {id:team} of teams){
      const match=lastFiling(team,id)
      if(match){
        assert.equal(match.report.teams[team][match.index],match.row)
        assert.equal(component(match.row[2],team).part,id)
      }
      assert.equal(match?.report,reports.findLast(r=>r.teams[team].some(row=>component(row[2],team).part===id)))
    }
  }
})
test('Ferrari inverts opposite Red Bull and McLaren, traditional option remains available',()=>{
  close(flapAngle('fer',1,true),-225*Math.PI/180)
  close(flapAngle('rbr',1,true),160*Math.PI/180)
  close(flapAngle('mcl',1,true),Math.PI)
  for(const {id} of teams){
    close(flapAngle(id,0,true),0)
    close(flapAngle(id,1,false),-21*Math.PI/180)
  }
  for(const v of [0,.001,.1,.42,.8,.999,1]){
    close(slowTravel(resumeTravel(v,0)),v)
  }
  for(const clock of [0,.71,2.4,3.56,4.9]){
    close(resumeTravel(slowTravel(clock),clock),clock)
  }
})
test('all teammate axes are monotone and reversible and meet at all timing lines',()=>{
  for(const [a,b] of Object.values(data)){
    const {left,right,splits}=align(a,b)
    const swapped=align(b,a)
    assert.deepEqual(splits,swapped.splits)
    for(const [axis,lap] of [[left,a],[right,b]] as const){
      const marks=[0,lap.sectors[0],lap.sectors[0]+lap.sectors[1],lap.duration]
      for(const [i,t] of marks.entries()){
        close(axis.fraction(t),splits[i])
        close(axis.seconds(splits[i]),t)
      }
      let last=-1
      for(const [t] of lap.samples){
        const x=axis.fraction(t)
        assert.ok(x>last&&x<=1)
        close(axis.seconds(x),t)
        assert.equal(nearest(lap,t)[0],t)
        last=x
      }
      close(axis.seconds(1.01),lap.duration)
      close(axis.seconds(-1),0)
    }
  }
})
test('Ferrari comparison follows recorded split and finish times to the millisecond',()=>{
  const [lec,ham]=data.fer
  const {left,right,splits}=align(ham,lec)
  const deltas=splits.map(x=>difference(left.seconds(x)-right.seconds(x)))
  assert.deepEqual(deltas,['0.000','−0.057','−0.131','+0.007'])
  assert.equal(lapTime(ham.duration),'1:22.011')
  assert.equal(lapTime(lec.duration),'1:22.004')
  assert.equal(lapTime(59.9999),'1:00.000')
})
