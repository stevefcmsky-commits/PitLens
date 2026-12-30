import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {LaunchRun} from '../src/launch-run.ts'
import {Flyby} from '../src/flyby.ts'
import {teams} from '../src/teams.ts'

function drive(id:typeof teams[number]['id'],held:number,fps:number){
  const run=new LaunchRun(id)
  let peak=0,frames=0
  while(!run.done){
    const {progress,travel}=run
    run.tick(1/fps,progress<held)
    assert.ok(run.progress>progress && run.travel>=travel)
    assert.ok(++frames<fps*8)
    peak=Math.max(peak,run.car.speed)
    if(progress>.8)assert.ok(run.car.speed<65)
  }
  assert.equal(run.car.speed,0)
  return {seconds:frames/fps,peak,travel:run.travel}
}

test('holding the accelerator adds speed for every car and still rolls to a stop',()=>{
  for(const {id} of teams){
    const tap=drive(id,0,60),held=drive(id,1,60)
    assert.ok(held.peak>tap.peak+35 && held.peak>300)
    assert.ok(held.seconds<tap.seconds && held.travel>tap.travel)
  }
})

test('releasing the pedal hands off to auto drive, independently of display refresh',()=>{
  const reference=drive('fer',.37,60)
  for(const fps of [15,30,90,144]){
    const run=drive('fer',.37,fps)
    assert.ok(Math.abs(run.peak-reference.peak)<3)
    assert.ok(Math.abs(run.seconds-reference.seconds)<.08)
    assert.ok(Math.abs(run.travel-reference.travel)<4)
  }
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
