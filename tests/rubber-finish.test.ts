import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {tyreMaterial,finishRubber,inheritRubberFinish,driveRubber,tyreTreadKind} from '../src/rubber-finish.ts'

test('rubber classification covers all eleven car wheel groups without coating metal hardware',async()=>{
 await MeshoptDecoder.ready
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
 const dir=new URL('../assets/cars/',import.meta.url)
 const files=readdirSync(dir).filter(f=>f.endsWith('.glb'))
 assert.equal(files.length,11)
 for(const f of files){
  const doc=await io.read(fileURLToPath(new URL(f,dir)))
  const wheels=doc.getRoot().listNodes().filter(n=>/^(front|rear)-wheels/.test(n.getName()))
  assert.ok(wheels.length>=4,f+' wheel groups')
  for(const n of wheels){
   const names:string[]=[];const crawl=(node:typeof n)=>{for(const primitive of node.getMesh()?.listPrimitives()??[])names.push(primitive.getMaterial()?.getName()??'');for(const c of node.listChildren())crawl(c)};crawl(n)
   assert.ok(names.some(tyreMaterial),`${f} ${n.getName()} missing rubber`)
   assert.ok(names.filter(name=>/hub|rim|metal|carbon/i.test(name)).every(name=>!tyreMaterial(name)),`${f} hardware incorrectly classified`)
  }
 }
})

test('rubber finish and compound swaps preserve mesh geometry, source textures and independent shader programs',()=>{
 const normal=new T.Texture(),map=new T.Texture(),mat=new T.MeshStandardMaterial({name:'tyre_sides',map,normalMap:normal,roughness:.76,metalness:0})
 const geo=new T.SphereGeometry(.35,12,8),mesh=new T.Mesh(geo,mat)
 assert.equal(finishRubber(mesh),true)
 assert.equal(mat.map,map);assert.equal(mat.normalMap,normal);assert.equal(mesh.geometry,geo)
 assert.equal(mat.metalness,0);assert.ok(mat.userData.emission instanceof T.Color)
 const swap=mat.clone();assert.equal(inheritRubberFinish(mat,swap,new T.Color('#ff0000')),true)
 assert.equal(swap.map,map);assert.equal(swap.normalMap,normal);assert.notEqual(swap.customProgramCacheKey(),mat.customProgramCacheKey())
 assert.equal(finishRubber(new T.Mesh(geo,new T.MeshStandardMaterial({name:'wheel_hub_metal'}))),false)
})

test('driving rubber receives independent wheel telemetry, survives compound replacement and resets in studio',()=>{
 const geo=new T.SphereGeometry(.35,12,8)
 const fixture=(side:number)=>{
  const pivot=new T.Group();pivot.position.set(-1,0,side)
  const mat=new T.MeshStandardMaterial({name:'tyre_sides'})
  const mesh=new T.Mesh(geo,mat);pivot.add(mesh);assert.ok(finishRubber(mesh));return {pivot,mesh,mat}
 }
 const left=fixture(-1),right=fixture(1)
 const uniform=(mat:T.MeshStandardMaterial)=>{
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  ;(mat.onBeforeCompile as unknown as (shader:unknown)=>void)(shader)
  return (shader.uniforms as {rubberDrive:{value:T.Vector4}}).rubberDrive.value
 }
 const a=uniform(left.mat),b=uniform(right.mat)
 driveRubber([left,right],[{front:true,side:-1,wear:.25,scrub:.1},{front:true,side:1,wear:.02,scrub:.03}],.84)
 assert.deepEqual(a.toArray(),[1,.25,.84,.1]);assert.deepEqual(b.toArray(),[1,.02,.84,.03])
 const replacement=left.mat.clone();assert.ok(inheritRubberFinish(left.mat,replacement,new T.Color('#25ad73'),{center:left.pivot.position.clone(),kind:1}));left.mesh.material=replacement
 assert.equal(uniform(replacement),a)
 assert.equal(left.mesh.geometry,geo)
 driveRubber([left,right],undefined,0,false)
 assert.deepEqual(a.toArray(),[0,0,0,0]);assert.deepEqual(b.toArray(),[0,0,0,0])
})
test('studded compound is a new tread and snow is bounded and isolated from fresh service tyres',()=>{
 assert.deepEqual(['soft','medium','hard','intermediate','wet','snow'].map(tyreTreadKind),[0,0,0,1,2,3])
 const pivot=new T.Group();pivot.position.set(-1,0,1)
 const mat=new T.MeshStandardMaterial({name:'tyre_sides'})
 const mesh=new T.Mesh(new T.SphereGeometry(.33,12,8),mat);pivot.add(mesh);assert.ok(finishRubber(mesh))
 const fitted=mat.clone(),fresh=mat.clone()
 const tread={center:pivot.position.clone(),kind:3}
 assert.ok(inheritRubberFinish(mat,fitted,new T.Color('#bce8f4'),tread))
 assert.ok(inheritRubberFinish(mat,fresh,new T.Color('#bce8f4'),tread,true))
 const shader=(m:T.MeshStandardMaterial)=>{
  const p={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <normal_fragment_maps>'}
  ;(m.onBeforeCompile as unknown as (shader:unknown)=>void)(p)
  return p as typeof p&{uniforms:{rubberSnow:{value:number}}}
 }
 const a=shader(fitted),b=shader(fresh)
 mesh.material=fitted;driveRubber([{pivot}],undefined,0,true,2)
 assert.equal(a.uniforms.rubberSnow.value,1);assert.equal(b.uniforms.rubberSnow.value,0)
 assert.match(a.fragmentShader,/metalnessFactor=mix\(metalnessFactor,.62,metalStud\)/)
 assert.match(a.fragmentShader,/studSeat/);assert.match(a.fragmentShader,/snowPocket/)
 driveRubber([{pivot}],undefined,0,false,1);assert.equal(a.uniforms.rubberSnow.value,0)
})