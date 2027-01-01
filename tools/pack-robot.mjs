// Convert the pinned ROS-Industrial IRB 4600 40/2.55 visuals. Each mesh is
// expressed in its link's local frame, with ROS Z up. Keep the joint origins.
import {readFileSync,writeFileSync} from 'node:fs'
import {Document,NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {weld,meshopt} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {BufferGeometry,BufferAttribute} from 'three'
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'

const revision='45f4769d826cf3ac62a65495f2db67b78b0c81df'
const source='https://raw.githubusercontent.com/ros-industrial/abb/'+revision+'/abb_irb4600_support/'
const folder=process.argv[2] // optional, local copies of the seven DAEs and LICENSE
async function read(path){
  if(folder)return readFileSync(folder+'/'+path.split('/').pop(),'utf8')
  const res=await fetch(source+path)
  if(!res.ok)throw Error(path+' '+res.status)
  return res.text()
}
const doc=new Document()
const scene=doc.createScene('IRB4600')
const buffer=doc.createBuffer()
const attr=(data)=>doc.createAccessor().setBuffer(buffer).setType('VEC3').setArray(data)
for(let i=0;i<7;i++){
  const name=i?'link_'+i:'base_link'
  const dae=await read('meshes/'+(i<2?'irb4600':'irb4600_40_255')+'/visual/'+name+'.dae')
  // These specific MeshLab exports contain one untransformed triangle list
  // and a face normal per triangle. Reconstruct smooth normals at cast edges.
  const positions=Float32Array.from(dae.match(/<float_array[^>]+-positions-array[^>]*>([^<]+)</)[1].trim().split(/\s+/))
  const indices=dae.match(/<p>([^<]+)<\/p>/)[1].trim().split(/\s+/).filter((_,j)=>j%2===0).map(Number)
  if(indices.length!==Number(dae.match(/<triangles count="(\d+)"/)[1])*3||Math.max(...indices)*3>=positions.length)throw Error(name)
  const g=toCreasedNormals(new BufferGeometry().setAttribute('position',new BufferAttribute(positions,3)).setIndex(indices),.54)
  const prim=doc.createPrimitive().setAttribute('POSITION',attr(g.attributes.position.array)).setAttribute('NORMAL',attr(g.attributes.normal.array))
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
}
await MeshoptEncoder.ready
await doc.transform(weld(),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:14,quantizationVolume:'mesh'}))
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
await io.write('assets/irb4600.glb',doc)
writeFileSync('assets/irb4600-LICENSE.txt',`IRB 4600 40/2.55 support meshes, ROS-Industrial / abb
Jonathan Meyer (SwRI), Rik Tonnaer (SAM|XL), Levi Armstrong (SwRI) and contributors.
https://github.com/ros-industrial/abb/tree/${revision}/abb_irb4600_support
Modified for PitLens: converted geometry, edge normals, compression, materials,
end effectors and animation. No affiliation or endorsement implied.

`+await read('LICENSE'))
