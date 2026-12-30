import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench} from '../src/bench.ts'
import {Contact} from '../src/contact.ts'

test('stationary brakes hold against torque, unlocking restores rolling in both directions',()=>{
  for(const dir of [-1,1]){
    const w=new Contact(true,dir)
    w.step(1/240,0,0,2500,0,200,800,'soft')
    assert.equal(w.rim,0)
    w.rim=dir*30
    for(let i=0;i<60;i++)w.step(1/240,dir*30,0,2500,0,0,7500,'soft')
    assert.equal(w.rim,0)
    assert.ok(w.fx*dir<0)
    assert.ok(w.temperature>75&&w.wear>0)
    for(let i=0;i<60;i++)w.step(1/240,dir*30,0,2500,0,0,0,'soft')
    assert.ok(Math.abs(w.rim-dir*30)<.01)
    assert.ok(Math.abs(w.fx)<1)
  }
})

test('brake bias determines which axle locks first and changes stopping distance',()=>{
  const run=(balance:number)=>{
    const b=new Bench('fer'),d=b.dynamics
    b.speed=250;b.gear=7;d.brakeBias=balance
    let first=''
    for(let i=0;i<350&&b.speed;i++){
      b.step(1/60,0,1,0)
      if(!first&&Math.max(d.frontLock,d.rearLock)>.72)first=d.frontLock>d.rearLock?'front':'rear'
      for(const t of d.tyres)assert.ok(Math.hypot(t.fx,t.fy)<=t.grip+.01)
    }
    assert.equal(b.speed,0)
    assert.ok(d.tyres.every(w=>w.rim===0))
    return {first,distance:b.travel}
  }
  const front=run(.65),rear=run(.52)
  assert.equal(front.first,'front')
  assert.equal(rear.first,'rear')
  assert.ok(front.distance>rear.distance)
})

test('releasing a locked front axle restores lateral authority before the car stops',()=>{
  function turn(brake:number){
    const b=new Bench('fer')
    b.speed=160;b.gear=4
    b.step(.6,0,1,0)
    assert.equal(b.dynamics.frontLock,1)
    b.step(.2,0,brake,.16)
    return b.dynamics
  }
  const hold=turn(1),lift=turn(0)
  assert.ok(lift.frontLock<.03&&hold.frontLock>.9)
  assert.ok(Math.abs(lift.yaw)>Math.abs(hold.yaw)+.06)
  assert.ok(lift.tyres[0].temperature<hold.tyres[0].temperature)
})

test('kerbs and individual split-surface contact patches generate mirrored yaw moments',()=>{
  function stop(z:number){
    const b=new Bench('alp'),d=b.dynamics
    d.path.x=-20;d.path.z=z;b.speed=150;b.gear=4
    b.step(.26,0,1,0)
    return d
  }
  const left=stop(5.4),right=stop(-5.4)
  assert.ok(stop(4.37).kerb>.9)
  assert.ok(Math.abs(stop(0).path.heading)<1e-8)
  assert.ok(left.tyres[0].runoff>.7&&left.tyres[1].runoff===0)
  assert.ok(left.tyres[0].rim<left.tyres[1].rim)
  assert.ok(left.path.heading<-.002&&Math.abs(right.path.heading+left.path.heading)<1e-6)
})

test('thermal cycles, wear, a cancelled stop and a completed service affect individual tyres',()=>{
  const b=new Bench('wil')
  b.gear=7;b.speed=250
  b.step(4,0,1,0)
  const [fl,,rl]=b.dynamics.tyres
  assert.ok(fl.temperature>rl.temperature+10&&fl.wear>rl.wear)
  const hot=fl.temperature,wear=fl.wear
  b.grid(false)
  assert.equal(fl.wear,wear)
  b.step(15,0,0,0)
  assert.ok(fl.temperature<hot-4)
  assert.equal(fl.wear,wear)
  b.grid()
  assert.ok(b.dynamics.tyres.every(w=>w.wear===0&&w.temperature===75))
})

test('a large slide retains speed across a sideways heading and recovers without impulse spikes',()=>{
  const b=new Bench('wil')
  b.speed=180;b.gear=5
  let slip=0,peak=0
  for(let i=0;i<360;i++){
    const previous=b.speed
    b.step(1/60,i<178?1:0,0,i<178?-.7:0)
    const d=b.dynamics
    assert.ok(Math.abs(b.speed/3.6-Math.hypot(d.longitudinal,d.sideSpeed))<.0001)
    slip=Math.max(slip,Math.abs(d.sideSpeed))
    peak=Math.max(peak,Math.abs(previous-b.speed)*60/3.6/9.81)
  }
  assert.ok(slip>14&&peak<5)
})
