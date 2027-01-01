import test from 'node:test'
import assert from 'node:assert/strict'
import {Service,Suspension,corners,corner} from '../src/service.ts'
import {sceneLink,readScene} from '../src/scene-link.ts'

test('the car must stop and all four wheel nuts must be secured',()=>{
  assert.deepEqual([corner(true,1),corner(true,-1),corner(false,1),corner(false,-1)],corners)
  const s=new Service()
  function advance(){for(let n=0;n<60;n++)s.tick(1/60,0)}
  s.tick(.02,20)
  s.start(false)
  assert.equal(s.phase,'approach')
  advance()
  s.start(false)
  assert.ok(!s.operate(0))
  advance()
  for(let step=0;step<3;step++){
    for(let i=0;i<4;i++){
      if(i===3&&step===2)break
      assert.ok(s.operate(i))
      assert.ok(!s.operate(i))
    }
    advance()
  }
  assert.deepEqual(s.tyres.map(x=>x.stage),[3,3,3,2])
  s.lower()
  assert.equal(s.lift,1)
  assert.equal(s.phase,'work')
  assert.ok(s.operate(3))
  advance()
  assert.ok(s.ready)
  assert.ok(!s.operate(0))
  s.lower()
  advance()
  assert.equal(s.lift,0)
  assert.equal(s.phase,'done')
  const time=s.seconds
  advance()
  assert.equal(s.seconds,time)
})
test('auto finish resumes a partial manual service without redoing a locked wheel',()=>{
  const s=new Service()
  s.tick(.02,0)
  s.start(false)
  for(let i=0;i<23;i++)s.tick(.02,0)
  s.operate(1)
  for(let i=0;i<50;i++)s.tick(.02,0)
  assert.equal(s.tyres[1].stage,1)
  s.auto=true
  for(let i=0;i<200;i++)s.tick(.02,0)
  assert.equal(s.phase,'done')
  assert.ok(s.ready)
  assert.equal(s.lift,0)
})
test('damped pitch, roll and aerodynamic compression decay and stay consistent across frame rates',()=>{
  const run=(fps:number)=>{
    const b=new Suspension()
    for(let i=0;i<fps;i++)b.step(1/fps,200+55/fps,200,.7,false)
    assert.ok(b.pitch>0&&b.roll>0&&b.heave>0)
    const state=[b.pitch,b.roll,b.heave]
    b.step(1/fps,0,0,0,false)
    assert.ok(b.moving)
    for(let i=0;i<2*fps;i++)b.step(1/fps,0,0,0,false)
    assert.ok(!b.moving)
    for(let i=0;i<fps;i++)b.step(1/fps,200-30/fps,200,-.7,true)
    assert.ok(b.pitch<0&&b.roll<0&&b.heave<state[2])
    return state
  }
  const slow=run(24),fast=run(120)
  slow.forEach((n,i)=>assert.ok(Math.abs(n-fast[i])<.00001))
})
test('links open the pit or seat only in the showroom',()=>{
  for(const test of ['pit','driver','tcam'] as const){
    const link=sceneLink({mode:'studio',team:'wil',test})
    assert.equal(readScene(new URL(link).hash,['wil'],[])?.test,test)
    assert.equal(readScene('#wil/parts?test='+test,['wil'],[])?.test,undefined)
  }
})
