import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,PerspectiveCamera,Vector3} from 'three'
import {TCamera} from '../src/t-camera.ts'

test('T-Cam stays centred on the longitudinal axis at all headings and aspect ratios',()=>{
  const root=new Group()
  const car={
    root,
    specimen:(part:string)=>part==='halo'?{center:new Vector3(-.2,.9,0),size:new Vector3(.7,.3,.6)}:{center:new Vector3(.4,1.15,.09),size:new Vector3(.2,.1,.2)},
    assemblies:{dash:{bounds:new Box3(new Vector3(-.65,.6,-.1),new Vector3(-.45,.8,.1))}}
  } as unknown as ConstructorParameters<typeof TCamera>[0]
  const camera=new PerspectiveCamera(),onboard=new TCamera(car)
  for(const aspect of [.5,1,16/9,2.4])for(const yaw of [0,.4,Math.PI/2,Math.PI]){
    root.position.set(2,0,3);root.rotation.y=yaw;root.updateMatrixWorld(true)
    camera.aspect=aspect;onboard.camera(camera,aspect)
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
    const eye=root.worldToLocal(camera.position.clone())
    assert.ok(Math.abs(eye.z)<1e-10,'camera has a lateral offset')
    const point=root.localToWorld(new Vector3(eye.x-5,.35,0)).project(camera)
    assert.ok(Math.abs(point.x)<1e-10,'car centreline is not aligned with viewport centre')
  }
})