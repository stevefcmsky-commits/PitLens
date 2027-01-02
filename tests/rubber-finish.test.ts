import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {tyreMaterial,finishRubber,inheritRubberFinish} from '../src/rubber-finish.ts'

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
