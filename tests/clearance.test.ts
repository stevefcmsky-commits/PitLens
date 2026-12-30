import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {teams} from '../src/teams.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'

test('the inspection view is only available in the showroom',()=>{
  const hash=new URL(sceneLink({team:'rbr',mode:'studio',pose:'plate'})).hash
  assert.equal(readScene(hash,['rbr'],[])?.pose,'plate')
  assert.equal(readScene('#rbr/wind?view=plate',['rbr'],[])?.pose,undefined)
})
test('packed cockpit walls clear all four applied plates and no column pierces the LCD',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  for(const {id} of teams){
    const doc=await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))
    const plate:T.Vector3[]=[],screen=new T.Box3(),solid:number[]=[]
    for(const node of doc.getRoot().listNodes()){
      if(!['chassis','cockpit'].includes(node.getName()))continue
      const m=new T.Matrix4().fromArray(node.getWorldMatrix())
      for(const p of node.getMesh()!.listPrimitives()){
        const name=p.getMaterial()!.getName()
        const pos=p.getAttribute('POSITION')!
        const pt=new T.Vector3()
        for(const i of p.getIndices()!.getArray()!){
          pt.fromArray(pos.getElement(i,[])).applyMatrix4(m)
          if(name==='chassis_plate_decal')plate.push(pt.clone())
          else if(/lcd/i.test(name))screen.expandByPoint(pt)
          else if(p.getMaterial()!.getAlphaMode()==='OPAQUE')solid.push(pt.x,pt.y,pt.z)
        }
      }
    }
    assert.equal(plate.length,['rbr','amr','mer','fer'].includes(id)?30:0,id)
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(solid,3))
    const tree=new MeshBVH(g)
    const normal=new T.Vector3(.2,0,-1).normalize(),ray=new T.Ray()
    for(let i=0;i<plate.length;i+=3){
      const [a,b,c]=plate.slice(i,i+3)
      for(let j=0;j<=15;j++)for(let k=0;k<=15-j;k++){
        // Start just outside the printed surface and look back at it.
        ray.origin.copy(a).multiplyScalar(1-(j+k)/15).addScaledVector(b,j/15).addScaledVector(c,k/15)
        ray.origin.lerp(new T.Triangle(a,b,c).getMidpoint(new T.Vector3()),.012).addScaledVector(normal,.005)
        ray.direction.copy(normal).negate()
        assert.equal(tree.raycastFirst(ray,T.DoubleSide,0,.00498),null,id+' buried label')
      }
    }
    if(id!=='vca'){
      assert.ok(!screen.isEmpty(),id)
      const centre=screen.getCenter(new T.Vector3())
      for(const dz of [-.009,0,.009])for(const dy of [-.012,0,.012]){
        ray.origin.set(centre.x+.04,centre.y+dy,centre.z+dz);ray.direction.set(-1,0,0)
        const blocker=tree.raycastFirst(ray,T.DoubleSide,0,.036)
        assert.ok(!blocker,id+' screen centre obstruction '+blocker?.distance)
      }
    }
  }
})
