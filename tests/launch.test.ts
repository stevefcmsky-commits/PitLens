import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {LaunchRun} from '../src/launch-run.ts'
import {Flyby} from '../src/flyby.ts'
import {teams} from '../src/teams.ts'

function drive(id:typeof teams[number]['id'],lift:boolean,fps:number){
  const run=new LaunchRun(id)
  let peak=0,frames=0
  while(!run.done){
    const {progress,travel}=run
    const gas=!lift||progress<.08||progress>.16
    run.tick(1/fps,gas)
    if(!gas)assert.equal(run.pedal,0)
    assert.ok(run.progress>progress && run.travel>=travel)
    assert.ok(++frames<fps*12)
    peak=Math.max(peak,run.car.speed)
    if(progress>.8)assert.ok(run.car.speed<65)
  }
  assert.equal(run.car.speed,0)
  return {seconds:frames/fps,peak,travel:run.travel}
}

test('lift off immediately cuts power, coasts to rest, then waits for another press',()=>{
  const run=new LaunchRun('fer')
  for(let i=0;i<32;i++)run.tick(1/60,true)
  const initial=run.car.speed
  run.tick(.05,false)
  assert.equal(run.pedal,0)
  assert.ok(run.car.speed>0&&run.car.speed<initial)
  for(let i=0;i<1000;i++)run.tick(1/60,false)
  assert.equal(run.car.speed,0)
  assert.equal(run.done,false)
  const pos=run.progress
  run.tick(.2,false)
  assert.equal(run.progress,pos)
  run.tick(.2,true)
  assert.ok(run.progress>pos)
})
test('charge fills, falls independently of tractive power and resumes mid-bar',()=>{
  for(const fps of [15,30,60,144]){
    const run=new LaunchRun('fer')
    const hold=(gas:boolean,n:number)=>{for(let i=0;i<n;i++)run.tick(1/fps,gas)}
    hold(true,Math.round(.55*fps))
    assert.ok(Math.abs(run.charge-.5)<.04)
    hold(true,fps)
    assert.equal(run.charge,1)
    const speed=run.car.speed
    hold(false,Math.round(.69*fps))
    assert.equal(run.pedal,0)
    assert.ok(run.charge>.54&&run.charge<.62&&run.car.speed<speed)
    const before=run.charge
    hold(true,Math.round(.2*fps))
    assert.ok(run.charge>before&&run.charge<.9)
    hold(false,2*fps)
    assert.equal(run.charge,0)
  }
})
test('full run and lift-off work across teams and refresh rates',()=>{
  for(const {id} of teams)assert.ok(drive(id,false,60).peak>300)
  const ref=drive('fer',true,60)
  for(const fps of [15,30,90,144])assert.ok(Math.abs(drive('fer',true,fps).seconds-ref.seconds)<.5)
})
test('camera passes outside the car and blends exactly into the live showroom projection',()=>{
  for(const aspect of [.46,1,1.8,2.6,3.4]){
    const cam=new PerspectiveCamera(27,aspect,.035,90),move=new Flyby()
    const target=new Vector3(-.31,.46,0)
    cam.position.set(-.57,.274,.774).normalize().multiplyScalar(Math.max(3.7,6.84/aspect)/.48).add(target)
    cam.lookAt(target)
    cam.updateMatrixWorld()
    cam.projectionMatrix.elements[9]=aspect>1?-.074:.02
    const hero=cam.clone(),last=cam.quaternion.clone()
    for(let i=0;i<=450;i++){
      cam.copy(hero)
      move.apply(cam,i/450)
      const {x,y,z}=cam.position
      assert.ok(y>1.2||Math.abs(z)>1||Math.abs(x)>3)
      if(i)assert.ok(last.angleTo(cam.quaternion)<.035)
      if(i>445)assert.ok(last.angleTo(cam.quaternion)<.001)
      last.copy(cam.quaternion)
    }
    assert.ok(cam.position.distanceTo(hero.position)<1e-8)
    assert.ok(cam.quaternion.angleTo(hero.quaternion)<1e-6)
    assert.deepEqual(cam.projectionMatrix.elements,hero.projectionMatrix.elements)
  }
})
