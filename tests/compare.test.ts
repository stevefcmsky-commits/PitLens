import {test} from 'node:test'
import assert from 'node:assert/strict'
import {teams} from '../src/teams.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'
import {lapSummary,lineupFor,replaceSlot} from '../src/compare-data.ts'
import {flapAngle,mechanism,ramBase,rodJoint,mclRamBase,mclRodJoint,wing} from '../src/wing.ts'

test('fleet limits and swaps keep each car unique and preserve the previous selection',()=>{
  const [a,b,c,d]=teams
  const fleet=lineupFor(a,[a,b,b,c,d,...teams],teams)
  assert.deepEqual(fleet,[a,b,c,d])
  assert.deepEqual(replaceSlot(fleet,0,d),[d,b,c,a])
  assert.deepEqual(replaceSlot(fleet,2,teams[4]),[a,b,teams[4],d])
  assert.deepEqual(fleet,[a,b,c,d])
  assert.deepEqual(lineupFor(b,[b],teams),[b,a])
})

test('comparison links preserve four slots, teammate choices, component, wing and sheet',()=>{
  const ids=teams.map(t=>t.id)
  const parse=(s:string)=>readScene(s,ids,['rear-wing'])
  const link=sceneLink({team:'rbr',mode:'compare',secondary:'fer',extra:['alp','wil'],part:'rear-wing',
    driver:6,rivalDriver:16,extraDrivers:[43,55],metric:'files',aero:42,solo:true,explode:34,pose:'rear'})
  const s=parse(new URL(link).hash)!
  assert.deepEqual([s.team,s.secondary,...s.extra!],['rbr','fer','alp','wil'])
  assert.deepEqual([s.driver,s.rivalDriver,...s.extraDrivers!],[6,16,43,55])
  assert.deepEqual([s.metric,s.aero,s.solo,s.explode,s.part,s.pose],['files',42,true,34,'rear-wing','rear'])
  assert.deepEqual(parse('#fer/compare?against=rbr&c=fer&d=rbr')!.extra,[])
  assert.equal(parse('#fer/compare?against=rbr&sheet=unknown')!.metric,'lap')
})

test('nonuniformly sampled laps are weighted by elapsed seconds, including both ends',()=>{
  const s=lapSummary({duration:10,sectors:[],samples:[[0,100,100,0,4,9500],[2,200,99,0,5,10800],[8,150,0,1,4,10200]]})
  assert.deepEqual(s,{peak:200,minimum:100,average:165,full:50,braking:50,up:1,down:1,rpm:10800})
})

test('RB22 lifts its central attachment while SF-26 turns in the opposite direction',()=>{
  const rb=mechanism.rbr,initial=rodJoint(0)
  for(let n=0;n<=20;n++){
    const t=n/20,turn=flapAngle('rbr',t,true),joint=rodJoint(turn)
    assert.ok(Math.abs(Math.hypot(joint.x-rb.x,joint.y-rb.y)-Math.hypot(initial.x-rb.x,initial.y-rb.y))<1e-9)
    const length=Math.hypot(joint.x-ramBase.x,joint.y-ramBase.y)
    assert.ok(length>.074&&length<.146)
    if(t>0)assert.ok(turn>0&&flapAngle('fer',t,true)<0)
  }
  assert.ok(rodJoint(flapAngle('rbr',1,true)).y>rb.y)
})

test('MCL40 H-wing uses a separate fitted fixed pivot and inverts leading-edge-down by a team-confirmed 180 degrees',()=>{
  const mcl=wing('mcl')!,initial=mclRodJoint(0),R=Math.hypot(initial.x-mcl.x,initial.y-mcl.y)
  assert.equal(mcl.label,'H-wing')
  assert.equal(mcl.turn,180)
  assert.notDeepEqual(mcl,mechanism.rbr)
  assert.notDeepEqual(mcl,mechanism.fer)
  const quarter=mclRodJoint(flapAngle('mcl',.25,true))
  assert.ok(quarter.y<initial.y,'leading point drops during opening')
  for(let n=0;n<=20;n++){
    const theta=flapAngle('mcl',n/20,true),joint=mclRodJoint(theta)
    assert.ok(Math.abs(Math.hypot(joint.x-mcl.x,joint.y-mcl.y)-R)<1e-10)
    const length=Math.hypot(joint.x-mclRamBase.x,joint.y-mclRamBase.y)
    assert.ok(length>.12&&length<.35,'illustrative centre rod must stay finite')
  }
  const open=mclRodJoint(Math.PI)
  assert.ok(Math.abs(open.x+initial.x-2*mcl.x)<1e-10)
  assert.ok(Math.abs(open.y+initial.y-2*mcl.y)<1e-10)
  assert.ok(flapAngle('mcl',1,false)<0)
})
