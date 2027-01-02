import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {finishMechanical,spindleFinish} from '../src/intro-finish.ts'
test('factory finish preserves real Color state and restores the original shared material',()=>{
 const m=new T.MeshStandardMaterial({name:'Cast alloy',color:0xc1c9cc,metalness:.8,roughness:.33})
 m.userData.base=m.color.clone();m.userData.emission=m.emissive.clone()
 const mesh=new T.Mesh(new T.BoxGeometry(),m),g=new T.Group()
 g.add(mesh)
 const restore=finishMechanical([g])
 assert.notEqual(mesh.material,m)
 assert.ok(mesh.material.userData.base instanceof T.Color)
 assert.ok(mesh.material.userData.emission instanceof T.Color)
 assert.ok(mesh.material.roughness>.33)
 assert.equal(mesh.material.customProgramCacheKey(),'intro-finish-cast')
 restore()
 assert.equal(mesh.material,m)
 assert.equal(m.roughness,.33)
 mesh.geometry.dispose();m.dispose()
})
test('spindle collars stay within the outboard body envelope, never reach the wheel-side socket',()=>{
 for(const sign of [-1,1]){
  const g=new T.Group()
  g.position.set(-1.7,.35,sign*1.3375);g.scale.setScalar(.3725)
  spindleFinish(g,sign);assert.equal(g.children.length,4)
  const box=new T.Box3().setFromObject(g)
  assert.ok(sign>0?box.min.z>1.16:box.max.z< -1.16)
  for(const o of g.children)if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}
 }
})
