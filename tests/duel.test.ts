import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench} from '../src/bench.ts'
import {Course} from '../src/course.ts'
import {Duel,contact} from '../src/duel.ts'
import {RaceLine,type Level} from '../src/race-line.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'

function prepare(seed:number,level:Level){
  const course=new Course({profile:'circuit',seed})
  const a=new Bench('fer'),b=new Bench('rbr')
  a.dynamics.path.course=course
  return new Duel(a,b,level)
}

test('line interpolates continuously at the timing line and braking starts before a tight turn',()=>{
  const {line}=prepare(12345,'pro')
  assert.deepEqual(line.sample(-8),line.sample(line.course.lap-8))
  const p=line.course.points.find(p=>Math.abs(p.curve)>.015)!
  assert.ok(p&&line.sample(p.at-40).limit<line.sample(0).limit)
  assert.ok(line.sample(p.at).limit<line.sample(p.at-40).limit)
})
test('no launch until throttle, side-by-side racing, braking, full-lap results at different frame rates',()=>{
  for(const [us,them] of [['pro','club'],['club','pro'],['sport','sport']] as const){
    for(const fps of [20,60]){
      const g=prepare(12345,them),b=g.player,p=b.dynamics.path,q=g.rival.dynamics.path
      const pilot=new RaceLine(g.line.course,us)
      const dt=1/fps
      g.step(dt)
      assert.equal(g.time,0);assert.equal(g.gap,8)
      let braking=false,alongside=false
      for(let i=0;i<fps*180&&!g.result;i++){
        const here=pilot.course.locate(p.x,p.z)
        const control=pilot.drive(b,here.at)
        b.step(dt,control.gas,control.brake,control.direction)
        g.step(dt)
        braking||=g.rival.brake>.1
        alongside||=!!g.passingSide
        assert.ok(pilot.course.locate(q.x,q.z).distance<7)
      }
      assert.ok(braking);assert.ok(g.time>60&&g.time<150)
      assert.equal(g.result,us==='club'?'lost':'won')
      if(g.result==='won')assert.ok(alongside)
      assert.equal(g.hits,0);assert.equal(b.dynamics.draft,0)
      const t=g.time;g.step(dt);assert.equal(g.time,t)
    }
  }
})
test('side impacts separate bodies and transfer momentum without adding kinetic energy',()=>{
  const a=new Bench('fer'),b=new Bench('rbr')
  Object.assign(b.dynamics.path,{x:1,z:1.8})
  a.dynamics.longitudinal=b.dynamics.longitudinal=40
  a.dynamics.sideSpeed=5
  const energy=()=>[a,b].reduce((s,b)=>s+b.dynamics.longitudinal**2+b.dynamics.sideSpeed**2+(b.dynamics.yaw*3.4*.39)**2,0)
  const before=energy()
  assert.ok(contact(a,b)>0)
  assert.equal(a.dynamics.sideSpeed+b.dynamics.sideSpeed,5)
  assert.ok(b.dynamics.yaw&&energy()<before)
  assert.equal(contact(a,b),0)
})
test('a penalty is applied once per excursion and jumps do not win a race',()=>{
  const g=prepare(58271,'club'),b=g.player
  b.throttle=1;b.dynamics.path.z=-8
  for(let i=0;i<20;i++)g.step(.02)
  assert.equal(g.penalty,3)
  b.dynamics.path.x=-230;g.step(.02)
  assert.equal(g.result,'out')
})
test('only a different valid car on a closed route can become a shared rival',()=>{
  const link=sceneLink({mode:'studio',team:'fer',test:'driver',secondary:'rbr',duel:'sport',route:{profile:'circuit',seed:12345}})
  const read=(url:string)=>readScene(new URL(url).hash,['fer','rbr'],[])
  assert.equal(read(link)?.duel,'sport')
  assert.equal(read(link.replace('rbr','fer'))?.duel,undefined)
  assert.equal(read(link.replace('circuit','sprint'))?.duel,undefined)
})
