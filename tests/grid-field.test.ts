import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {Group} from 'three'
import {gridModel,rollGrid} from '../src/grid-visual.ts'
import {teams} from '../src/teams.ts'

test('all eleven grid LODs retain four separate axles at their original wheel centres',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const scene=(await io.read('assets/field.glb')).getRoot().listScenes()[0]
  for(const {id} of teams){
    const car=scene.listChildren().find(n=>n.getName()===id)!
    const source=(await io.read('assets/cars/'+id+'.glb')).getRoot().listScenes()[0]
    assert.ok(car.listChildren().some(n=>n.getName()==='body'))
    const wheels=car.listChildren().filter(n=>/^(front|rear)-wheels_[LR]$/.test(n.getName()))
    assert.equal(wheels.length,4,id)
    const indices=new Set<number>()
    for(const wheel of wheels){
      const {wheelIndex,radius}=wheel.getExtras() as {wheelIndex:number,radius:number}
      indices.add(wheelIndex)
      assert.ok(radius>.335&&radius<.365,id)
      const original=source.listChildren().find(n=>n.getName()===wheel.getName())!
      const {min,max}=getBounds(original),centre=min.map((v,i)=>(v+max[i])/2)
      for(const [i,v] of wheel.getTranslation().entries())assert.ok(Math.abs(v-centre[i])<.00025,id+' wheel centre')
      const spin=wheel.listChildren()[0]
      assert.equal(spin.getName(),'axle-spin')
      assert.ok(spin.listChildren().some(n=>n.getMesh()),id+' spin contains mesh')
    }
    assert.deepEqual([...indices].sort(),[0,1,2,3])
  }
})

test('wheel runtime drives all four independent tyre meshes and steers the fronts only',()=>{
  const root=new Group()
  for(let i=0;i<4;i++){
    const pivot=new Group(),spin=new Group()
    pivot.position.set(i<2?-1.65:1.65,.35,i%2?-.77:.77)
    pivot.userData={wheelIndex:i,radius:.35};spin.name='axle-spin_'+i
    pivot.add(spin);root.add(pivot)
  }
  const model=gridModel(root)
  assert.equal(rollGrid(model,{wheelTravel:[0,0,0,0],steer:0}),0)
  const travel:[number,number,number,number]=[2.15,2.4,2.15,2.4]
  assert.equal(rollGrid(model,{wheelTravel:travel,steer:.35}),4)
  for(const {pivot,spin,index} of model.wheels){
    assert.ok(Math.abs(spin.rotation.z-travel[index]/.35%(2*Math.PI))<1e-9)
    assert.equal(pivot.rotation.y===0,index>=2)
  }
  assert.equal(rollGrid(model,{wheelTravel:travel,steer:.35}),0)
})
