import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspection,layerId} from '../src/inspection.ts'
import {piston,crankRadius,borePitch,rodLength,valveLift,valvePhase} from '../src/kinematics.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'
import {teams} from '../src/teams.ts'
import type {Part} from '../src/car.ts'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'

const parts:Part[]=['v6','brakes','battery','turbo','electric','gearbox','sidepods','engine-cover']

test('each selectable mechanical group has geometry, and every movable node is mapped',()=>{
  const buf=readFileSync(new URL('../assets/assemblies.glb',import.meta.url))
  const names:string[]=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12))).nodes.map((n:{name:string})=>n.name)
  assert.ok(inspection('sidepods','haa'))
  for(const id of ['wil','alp','haa','fer','rbr','amr','mer','cad','vca','mcl','aud'])for(const part of parts){
    const model=names.filter(n=>n.startsWith(part+'_')&&(!n.split('_')[2]||n.endsWith('_'+id)||part==='gearbox')).map(layerId)
    if(part==='sidepods'||part==='engine-cover')model.push('shell')
    const kit=inspection(part,id)!
    assert.deepEqual([...new Set(model)].sort(),kit.layers.map(l=>l.id).sort())
  }
  for(const id of ['wil','alp','haa','fer','rbr','amr','mer','cad','vca','mcl','aud']){
    assert.equal(inspection('v6',id)!.layers.some(l=>l.id==='cooler'),names.includes('v6_cooler_'+id))
  }
  for(let i=0;i<6;i++)for(let side=0;side<2;side++){
    assert.ok(names.includes('v6_valve'+i+side))
    if(i<2)assert.ok(names.includes('v6_cam'+i+side))
  }
})
test('engine variants have distinct castings, six direct injectors and fitted charge connections',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const doc=await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))
  const nodes=doc.getRoot().listNodes()
  const get=(name:string)=>nodes.find(n=>n.getName()===name)!
  const vertices=(name:string)=>{
    const node=get(name),m=node.getWorldMatrix()
    return node.getMesh()!.listPrimitives().flatMap(prim=>{
      const pos=prim.getAttribute('POSITION')!
      return Array.from({length:pos.getCount()},(_,i)=>{
        const p=pos.getElement(i,[])
        return [0,1,2].map(j=>m[j]*p[0]+m[j+4]*p[1]+m[j+8]*p[2]+m[j+12])
      })
    })
  }
  for(const layer of ['covers','intake']){
    const shapes=new Set(teams.map(t=>vertices('v6_'+layer+'_'+t.id).length))
    assert.ok(shapes.size>=5,layer+' still shares a single casting')
  }
  assert.equal(nodes.filter(n=>/^v6_injection\d+$/.test(n.getName())).length,6)
  for(let i=0;i<6;i++){
    const {x,bank}=piston(i,0)
    assert.ok(vertices('v6_injection'+i).every(([u,,z])=>Math.abs(x-u)<.02&&bank*z>0))
  }
  // Inspect decoded surfaces of both components, including their transforms.
  const joins:Record<string,number[][]>={
    rbr:[[-.17,.322,-.049],[-.17,.322,.049]],amr:[[-.159,.319,-.055],[-.159,.319,.055]],
    mer:[[-.116,.357,0]],fer:[[.142,.358,0]],cad:[[.071,.357,0]]
  }
  for(const [id,ports] of Object.entries(joins)){
    const body=vertices('v6_intake_'+id),hose=vertices('v6_cooler_'+id)
    for(const [x,y,z] of ports){
      const near=body.filter(([u,v,w])=>Math.hypot(x-u,y-v,z-w)<.04)
      assert.ok(near.length>0)
      const touches=hose.some(([u,v,w])=>Math.hypot(x-u,y-v,z-w)<.04&&near.some(([a,b,c])=>Math.hypot(u-a,v-b,w-c)<.005))
      assert.ok(touches,id+' missing charge air joint at '+z)
    }
  }
})
test('bore pitch, displacement and rod dimensions agree with the depicted V6',()=>{
  assert.equal(borePitch,.101)
  assert.equal(rodLength,.12)
  assert.ok(Math.abs(6*Math.PI*.04**2*2*crankRadius-.0016)<1e-8)
  for(let i=0;i<4;i++)assert.ok(Math.abs(piston(i+2,0).x-piston(i,0).x-borePitch)<1e-9)
})
test('two crank turns open each valve once, with clearance to the piston crown',()=>{
  for(let i=0;i<6;i++)for(const intake of [false,true]){
    const lift=(deg:number)=>valveLift(valvePhase(i,intake,deg*Math.PI/180))
    let events=0
    for(let deg=0;deg<720;deg++){
      const {y,z}=piston(i,deg*Math.PI/180)
      assert.ok(Math.abs(lift(deg+720)-lift(deg))<1e-9)
      assert.ok(Math.hypot(y,z)+.024<.1765-lift(deg))
      if(lift(deg)<1e-6&&lift(deg+1)>=1e-6)events++
    }
    assert.equal(events,1)
  }
})
test('the packed front disc contains 1,440 separate through passages',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const doc=await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))
  const disc=doc.getRoot().listNodes().find(n=>n.getName()==='brakes_disc')!
  const vents=disc.getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='Vented carbon')!
  const pos=vents.getAttribute('POSITION')!,idx=vents.getIndices()!,m=disc.getWorldMatrix()
  const points=Array.from({length:pos.getCount()},(_,i)=>{
    const p=pos.getElement(i,[])
    const [x,y,z]=[0,1,2].map(j=>m[j]*p[0]+m[j+4]*p[1]+m[j+8]*p[2]+m[j+12])
    return {r:Math.hypot(x,y),z}
  })
  // Count connected tubes by following only triangles that span both rims.
  const edges=new Map<number,Set<number>>()
  for(let i=0;i<idx.getCount();i+=3){
    const tri=[0,1,2].map(j=>idx.getScalar(i+j))
    if(tri.some(t=>points[t].r>.1649)&&tri.some(t=>points[t].r<.1061)){
      for(const t of tri){
        if(!edges.has(t))edges.set(t,new Set())
        for(const other of tri)edges.get(t)!.add(other)
      }
    }
  }
  let count=0
  for(const key of edges.keys()){
    const group=new Set([key])
    for(const i of group){
      for(const next of edges.get(i)!)group.add(next)
      edges.delete(i)
    }
    const heights=[...group].map(i=>points[i].z)
    assert.ok(Math.abs(Math.max(...heights)-Math.min(...heights)-.0025)<.000015)
    count++
  }
  assert.equal(count,1440)
})
test('inspection links preserve group and split without leaking to compare',()=>{
  const state={team:'wil',part:'v6',split:81,layer:'cam',only:true,solo:true}
  const hash=new URL(sceneLink({...state,mode:'parts'})).hash
  const scene=readScene(hash,['wil'],parts)!
  assert.equal(scene.layer,'cam');assert.equal(scene.split,81);assert.equal(scene.only,true)
  assert.doesNotMatch(sceneLink({...state,mode:'compare'}),/split=|layer=|only=/)
  assert.equal(readScene('#wil/parts/v6?split=-1',['wil'],parts)?.split,undefined)
})
