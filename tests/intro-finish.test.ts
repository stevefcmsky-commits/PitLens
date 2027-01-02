import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {finishMechanical,spindleFinish} from '../src/intro-finish.ts'
import {finishCarbon,isCarbonFinish} from '../src/intro-carbon.ts'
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

test('temporary carbon finish uses clearcoat, keeps texture and restores original material',()=>{
 const root=new T.Group(),g=new T.Group();root.add(g)
 const texture=new T.Texture()
 const original=new T.MeshStandardMaterial({name:'sf25_carbon1',map:texture,color:0x242426,roughness:.47,metalness:.11})
 original.userData.base=original.color.clone()
 original.userData.emission=original.emissive.clone()
 const mesh=new T.Mesh(new T.BoxGeometry(),original)
 g.add(mesh);root.updateMatrixWorld(true)
 assert.ok(isCarbonFinish(original))
 assert.equal(isCarbonFinish(new T.MeshStandardMaterial({name:'Carbon friction'})),false)
 const fade={value:1},restore=finishCarbon([g],root,fade)
 assert.ok(mesh.material instanceof T.MeshPhysicalMaterial)
 assert.equal(mesh.material.map,texture)
 assert.ok(mesh.material.clearcoat>0)
 assert.ok(mesh.material.userData.base instanceof T.Color)
 assert.equal(mesh.material.customProgramCacheKey(),'intro-carbon-twill-v3')
 fade.value=0;restore()
 assert.equal(mesh.material,original)
 assert.equal(mesh.material.roughness,.47)
 original.dispose();texture.dispose();mesh.geometry.dispose()
})
