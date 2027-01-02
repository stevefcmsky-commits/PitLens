import {DrivePath} from '../src/drive-path.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench,StartLights,limit,roadAngle} from '../src/bench.ts'
import {teams} from '../src/teams.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'

test('all eleven rigs shift through all eight gears and stop with brake priority',()=>{
  const ratios=new Set<string>()
  for(const team of teams){
    const rig=new Bench(team.id)
    ratios.add(rig.rates.join('/'))
    const shifts=[rig.gear]
    rig.straight=true
    for(let i=0;i<40*60;i++){
      rig.step(1/60,true,false,0)
      if(rig.gear!==shifts.at(-1))shifts.push(rig.gear)
      assert.ok(rig.rpm<=limit)
    }
    assert.deepEqual(shifts,[1,2,3,4,5,6,7,8])
    assert.equal(rig.shift(1),false)
    for(let i=0;i<5*60;i++){
      const before=rig.speed
      rig.step(1/60,true,true,0)
      assert.ok(rig.speed>=0&&rig.speed<=before)
    }
    assert.equal(rig.speed,0)
    assert.equal(rig.gear,1)
    assert.equal(rig.shift(-1),false)
  }
  assert.equal(ratios.size,teams.length)
})
test('manual shifting rejects over-revs and steering returns progressively',()=>{
  const b=new Bench('wil')
  assert.ok(b.shift(1))
  // Run the over-rev check in a straight line. Full lock now scrubs speed.
  for(let i=0;i<240;i++)b.step(1/60,true,false,0)
  assert.equal(b.auto,false)
  assert.equal(b.gear,2)
  assert.equal(b.shift(-1),false)
  b.grid()
  for(let i=0;i<60;i++)b.step(1/60,false,false,-1)
  assert.equal(b.steer,-1)
  b.step(1/60,false,false,0)
  assert.ok(b.steer<0&&b.steer>-1)
  for(let i=0;i<50;i++)b.step(1/60,false,false,0)
  assert.equal(b.steer,0)
})
test('front inside wheel turns further, opposite steering mirrors it',()=>{
  const inner=roadAngle(-1,1,3.4,1.6)
  const outer=roadAngle(-1,-1,3.4,1.6)
  assert.ok(inner>outer&&outer>0)
  assert.equal(inner,-roadAngle(1,-1,3.4,1.6))
  assert.equal(roadAngle(0,1,3.4,1.6),0)
})
test('test rig links are scoped to the showroom',()=>{
  const read=(hash:string)=>readScene(hash,['wil'],['cockpit'])?.test
  for(const view of ['wheel','guide','car'] as const){
    const url=sceneLink({team:'wil',mode:'studio',test:view})
    assert.equal(read(new URL(url).hash),view)
  }
  assert.equal(read('#wil/parts/cockpit?test=wheel'),undefined)
  assert.equal(read('#wil/studio?test=unknown'),undefined)
})

test('a start is only valid once a rendered frame has extinguished the lights',()=>{
  const lights=new StartLights(1200,900)
  assert.deepEqual([0,520,1040,1560,2080,3499].map(ms=>lights.frame(1200+ms)),[1,2,3,4,5,5])
  assert.equal(lights.reaction(4710),-1)
  assert.equal(lights.frame(4740),0)
  assert.equal(lights.frame(4890),0)
  assert.equal(lights.reaction(4954),214)
  const rig=new Bench('vca')
  for(let i=0;i<150;i++)rig.step(.05,true,false,0)
  assert.ok(rig.gear>1)
  rig.grid()
  assert.equal(rig.speed,0)
  assert.equal(rig.gear,1)
})

test('the model origin follows an arc even with an offset centre of mass',()=>{
  const path=new DrivePath(3.4,1.7)
  path.integrate(10*Math.PI/2,0,Math.PI/2,1.5)
  assert.ok(Math.abs(path.x+9.8)<1e-8)
  assert.ok(Math.abs(path.z-10.2)<1e-8)
  path.reset()
  assert.deepEqual([path.x,path.z,path.heading],[0,0,0])
})

test('moving cars yaw progressively, mirror each other and settle on the new course',()=>{
  for(const [speed,gear] of [[42,1],[120,3],[220,6],[300,8]]){
    const right=new Bench('wil'),left=new Bench('wil')
    const r=right.dynamics,l=left.dynamics
    for(const b of [right,left]){
      b.step(.1,0,0,1)
      assert.equal(b.dynamics.path.heading,0)
      b.grid();b.speed=speed;b.gear=gear
    }
    for(let i=0;i<50;i++){
      right.step(1/60,.22,0,right.assisted(.75))
      left.step(1/60,.22,0,left.assisted(-.75))
    }
    assert.ok(r.path.heading<-.15&&r.path.z< -1)
    assert.ok(Math.abs(l.path.heading+r.path.heading)<1e-8)
    assert.ok(Math.abs(l.path.z+r.path.z)<1e-8)
    const heading=r.path.heading
    right.step(1/60,.22,0,0)
    assert.ok(r.path.heading<heading,'yaw persists when the stick is released')
    for(let i=0;i<120;i++)right.step(1/60,.22,0,0)
    assert.ok(Math.abs(r.yaw)<.002&&Math.abs(r.sideSpeed)<.05)
    const course=r.path.heading
    right.step(.1,.22,0,0)
    assert.ok(Math.abs(r.path.heading-course)<1e-4)
  }
})

test('physical wheel neutral disconnects torque, free revs, and restores first gear',()=>{
 const b=new Bench('fer')
 assert.equal(b.neutral(),true)
 assert.equal(b.gear,0)
 for(let i=0;i<120;i++)b.step(1/60,true,false,0)
 assert.ok(b.speed<.2&&b.rpm>10000&&Number.isFinite(b.rpm))
 assert.equal(b.shift(1),true)
 assert.equal(b.gear,1)
 for(let i=0;i<120;i++)b.step(1/60,true,false,0)
 assert.ok(b.speed>20)
 assert.equal(b.neutral(),false)
})
test('pit limiter tapers torque around the illustrative target; grid resets wheel modes',()=>{
 const b=new Bench('fer')
 b.pitLimiter=true
 let max=0
 for(let i=0;i<720;i++){b.step(1/60,true,false,0);max=Math.max(max,b.speed)}
 assert.ok(max<82&&b.speed>74,'limited top speed '+max)
 b.pitLimiter=false
 for(let i=0;i<240;i++)b.step(1/60,true,false,0)
 assert.ok(b.speed>105)
 b.boost=true;b.displayPage=1;b.pitLimiter=true;b.grid()
 assert.equal(b.boost,false);assert.equal(b.displayPage,0);assert.equal(b.pitLimiter,false)
})
