import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {DebrisBody,DebrisFlight,debrisDt,type DebrisSpec} from '../src/debris-physics.ts'
import {incident,load,neutral,faultTime,sampleMs,Recovery,faults} from '../src/handling.ts'

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const spec:DebrisSpec={size:v(.56,.19,.42),mass:1.15,cd:1.22,restitution:.26,friction:.54,pressureOffset:v(-.013,.017,.009)}
const launch=(speed:number,settings=spec)=>new DebrisBody(settings,v(-2.45,.26,-.77),new Quaternion(),v(-speed,0,0),v(.5,1.1,-(3.5+.026*speed)),v(.14,-.063,.12))

test('fragment inherits release velocity; drag increases with inherited speed and rotation is physical',()=>{
  const slow=launch(80/3.6),fast=launch(350/3.6)
  assert.ok(Math.abs(fast.state.velocity.x+350/3.6-.5)<1e-9)
  assert.ok(Math.abs(slow.state.velocity.x+80/3.6-.5)<1e-9)
  assert.ok(fast.state.omega.length()>0)
  const s0=slow.state.velocity.length(),f0=fast.state.velocity.length()
  slow.step(debrisDt);fast.step(debrisDt)
  assert.ok(f0-fast.state.velocity.length()>4*(s0-slow.state.velocity.length()))
  const q=new Quaternion()
  assert.ok(fast.state.rotation.angleTo(q)>0)
  assert.ok(Math.abs(fast.state.rotation.length()-1)<1e-9)
})

test('quadratic drag, gravity and box-ground impulses prevent floating, penetration and rising energy',()=>{
  const body=launch(250/3.6),startEnergy=body.kinetic()+body.spec.mass*9.81*body.state.position.y
  let hit=false,maxLift=0,min=Infinity
  for(let i=0;i<1500;i++){
    const state=body.step(debrisDt)
    hit||=state.groundHits>0
    maxLift=Math.max(maxLift,state.position.y)
    min=Math.min(min,body.bottom())
    assert.ok(body.kinetic()+body.spec.mass*9.81*state.position.y<startEnergy*1.01)
    assert.ok(Number.isFinite(state.omega.length()))
  }
  assert.ok(hit&&body.state.groundHits>=1)
  assert.ok(min>=-.007,'ground penetration '+min)
  assert.ok(maxLift<1.1,'unphysical hovering '+maxLift)
  assert.ok(body.state.velocity.length()<12)
  assert.ok(body.state.distance>20)
})

test('obstacle contacts use relative velocity and push a fragment outside the proxy',()=>{
  const body=new DebrisBody({...spec,cd:0,pressureOffset:v()},v(-1.3,1,0),new Quaternion(),v(14,0,0),v(),v())
  const obs={centre:v(0,1,0),half:v(.4,.8,.8),rotation:new Quaternion(),velocity:v()}
  for(let i=0;i<100;i++)body.step(debrisDt,v(),[obs])
  assert.ok(body.state.carHits>0)
  assert.ok(body.state.position.x<-.4)
  assert.ok(body.state.velocity.x<=0)
})

test('fixed-step replay and non-monotonic seeks reproduce exactly the same fragment state',()=>{
  const first=new DebrisFlight(launch(250/3.6),()=>v())
  const landing=first.at(.92),early=first.at(.24)
  first.at(1.8)
  const second=new DebrisFlight(launch(250/3.6),()=>v())
  second.at(.14);assert.deepEqual(second.at(.24),early)
  assert.deepEqual(first.at(.92),landing)
  assert.deepEqual(second.at(.92),landing)
  assert.ok(landing.distance>early.distance)
})

test('faults produce independent aerodynamic, mechanical support and axle-lock consequences',()=>{
  const speed=250,healthy=load(speed,neutral)
  const front=load(speed,neutral,1,'wing'),rear=load(speed,neutral,1,'rear-wing')
  assert.ok(front.balance<healthy.balance&&rear.balance>healthy.balance)
  assert.ok(rear.down<front.down)
  assert.ok(rear.drag<healthy.drag)
  const suspension=new Recovery(speed,'suspension'),jam=new Recovery(speed,'drivetrain')
  for(let i=0;i<100;i++){suspension.step(0,0);jam.step(0,0)}
  assert.ok(suspension.last.frontSupport<.31)
  assert.ok(suspension.last.toe>.05)
  assert.ok(suspension.car.tyres[1].load<suspension.car.tyres[0].load*.35)
  assert.ok(jam.last.braking===0&&jam.last.drivetrainDrag>30000)
  assert.ok(jam.last.markRR>.3||jam.last.markRL>.3)
  for(const fault of faults){
    const frames=incident(350,fault,.54)
    assert.ok(frames.length>faultTime/sampleMs+2)
    assert.equal(frames.at(-1)?.v,0,fault+' did not stop')
    assert.ok(frames.every(f=>Object.values(f).every(Number.isFinite)))
  }
})