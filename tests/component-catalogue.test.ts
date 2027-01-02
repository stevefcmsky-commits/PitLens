import test from 'node:test'
import assert from 'node:assert/strict'
import {componentCatalogue,componentInfo} from '../src/component-catalogue.ts'
import {teams} from '../src/teams.ts'
import {guide} from '../src/parts.ts'
import {inspection,layerId} from '../src/inspection.ts'
import type {Part} from '../src/car.ts'
import {readFileSync} from 'node:fs'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'

test('all roster models have unique bilingual entries for every assembly part and its logical inspection layers',()=>{
 let total=0,layers=0
 for(const {id} of teams){
  const records=componentCatalogue(id)
  assert.equal(new Set(records.map(c=>c.key)).size,records.length,id+' duplicate key')
  const p=records.filter(c=>!c.layer),nested=records.filter(c=>c.layer)
  assert.equal(p.length,Object.keys(guide).length-(id==='fer'?0:1),id+' entire top-level inventory')
  for(const part of Object.keys(guide) as Part[]){
   if(part==='ftm'&&id!=='fer')continue
   const kit=inspection(part,id)
   assert.ok(componentInfo(part,id),id+' '+part)
   for(const layer of kit?.layers??[])assert.ok(records.find(c=>c.part===part&&c.layer===layer.id),id+' '+part+'/'+layer.id)
  }
  for(const info of records){
   assert.ok(/\p{Script=Han}/u.test(info.name[0])&&/[A-Za-z]/.test(info.name[1]),id+' '+info.key+' name')
   assert.ok(/\p{Script=Han}/u.test(info.note[0])&&info.note[0].length>=12&&info.note[1].trim().length>=36,id+' '+info.key+' note')
   assert.ok(!/\b(?:TODO|TBD|placeholder)\b/i.test(info.note[1]))
   assert.ok(info.step>=0&&info.step<11)
  }
  assert.equal(new Set(records.map(c=>c.note[0])).size,records.length,id+' duplicate Chinese explanation')
  assert.equal(new Set(records.map(c=>c.note[1])).size,records.length,id+' duplicate English explanation')
  total+=records.length;layers+=nested.length
 }
 console.log('Catalogue:',total,'team-indexed records,',layers,'nested; each has bilingual name and unique bilingual introduction')
})

test('every packed logical mechanism is covered by its corresponding part or layer entry',async()=>{
 await MeshoptDecoder.ready
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
 const doc=await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))
 for(const node of doc.getRoot().listNodes().filter(n=>n.getMesh())){
  const [part,,variant]=node.getName().split('_')
  const id=layerId(node.getName()),partKey=part as Part
  const eligible=teams.filter(t=>!variant||variant===t.id||part==='gearbox'&&/^\d+$/.test(variant))
  assert.ok(eligible.length,node.getName()+' unrecognised variant')
  for(const team of eligible){
   const item=componentInfo(partKey,team.id,id)??componentInfo(partKey,team.id)
   assert.ok(item,node.getName()+' missing '+team.id)
   if(inspection(partKey,team.id))assert.equal(item.layer,id,node.getName()+' not independently represented '+team.id)
  }
 }
})