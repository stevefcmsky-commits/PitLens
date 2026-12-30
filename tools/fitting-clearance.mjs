// Check for new triangle intersections between originally separate exterior
// meshes along the fitting paths. This does not establish manufacturing
// clearances or check procedural inserts, and ignores display clipping.
import {readFileSync} from 'node:fs'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {teams} from '../src/teams.ts'
import {fitting,stepsFor} from '../src/fitting.ts'

await MeshoptDecoder.ready
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
const frames=160
function shell(node,stages){
  const name=node.getName(),[key,suffix]=name.split('_')
  const stage=stages.findIndex(keys=>keys.includes(key))
  const matrix=new T.Matrix4().fromArray(node.getWorldMatrix()),verts=[],point=new T.Vector3()
  for(const primitive of node.getMesh().listPrimitives()){
    const pos=primitive.getAttribute('POSITION')
    for(const i of primitive.getIndices().getArray()){
      point.fromArray(pos.getElement(i,[])).applyMatrix4(matrix)
      verts.push(point.x,point.y,point.z)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.computeBoundingBox()
  geo.boundsTree=new MeshBVH(geo)
  return {name,key,stage,geo,side:suffix?.startsWith('R')?-1:1}
}
const shift=new T.Vector3(),matrix=new T.Matrix4(),box=new T.Box3()
function crosses(a,b,u,id,enter=1){
  const offset=p=>{
    const moving=p.stage===a.stage
    const v=fitting(p.key,p.side,moving?u:1,id)
    const k=moving&&!['battery','floor'].includes(p.key)&&(p.key!=='boards'||id==='rbr')?1+.19*(1-enter):1
    return new T.Vector3(v.x*k,v.y*k,v.z*k)
  }
  shift.subVectors(offset(b),offset(a))
  if(!box.copy(b.geo.boundingBox).translate(shift).intersectsBox(a.geo.boundingBox))return false
  return a.geo.boundsTree.intersectsGeometry(b.geo,matrix.makeTranslation(shift.x,shift.y,shift.z))
}
let count=0,issues=0
for(const {id} of teams){
  const car=await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))
  const stages=stepsFor(id).map(step=>step[2])
  const parts=car.getRoot().listNodes().filter(n=>n.getMesh()).map(n=>shell(n,stages))
  for(const a of parts)for(const b of parts){
    if(a.stage<1||b.stage<0||b.stage>a.stage||b.stage===a.stage&&a.name>=b.name)continue
    if(crosses(a,b,1,id))continue
    let first=Infinity,last=-Infinity
    for(let frame=-4;frame<=frames;frame++){
      count++
      if(!crosses(a,b,Math.max(0,frame)/frames,id,frame<0?1+frame*.2:1))continue
      first=Math.min(first,frame);last=frame
    }
    if(first!==Infinity){issues++;console.log(id,a.name,b.name,first,last)}
  }
}
console.log(teams.length,'cars,',count,'samples,',issues,'new mesh pair crossings')
if(issues)process.exitCode=1
