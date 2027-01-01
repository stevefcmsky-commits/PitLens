import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {DriverLook} from '../src/driver-look.ts'

test('driver horizon and eye stay local over a 360-degree spin',()=>{
  const car=new Group(),cam=new PerspectiveCamera(),look=new DriverLook()
  const eye=new Vector3(.1,.659,0),level=new Vector3(-1,-.227,0).normalize()
  car.position.set(12,.03,-7)
  for(let a=-180;a<=180;a++){
    car.rotation.y=a*Math.PI/180
    look.aim(cam,car,eye,.227)
    assert.ok(car.worldToLocal(cam.position.clone()).distanceTo(eye)<1e-6)
    const f=cam.getWorldDirection(new Vector3()).applyQuaternion(car.quaternion.clone().invert())
    assert.ok(f.distanceTo(level)<1e-6)
  }
})
test('stick and drag give intentional bounded head movement, then recenter',()=>{
  const car=new Group(),cam=new PerspectiveCamera(),eye=new Vector3(),look=new DriverLook()
  function step(x:number,y:number){
    for(let i=0;i<90;i++)look.step(1/60,x,y)
    look.aim(cam,car,eye,.227)
    return cam.getWorldDirection(new Vector3())
  }
  const home=step(0,0)
  assert.ok(step(1,0).z<-.9)
  assert.ok(step(-1,-1).z>.9)
  assert.ok(step(0,0).distanceTo(home)<1e-5)
  look.drag(.75,.5)
  assert.ok(step(0,0).z<-.7)
  look.drag()
  assert.ok(step(0,0).distanceTo(home)<1e-5)
})
