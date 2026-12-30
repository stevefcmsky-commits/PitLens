import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {teams} from '../src/teams.ts'
import {inspection} from '../src/inspection.ts'
import {gearsFor,totalTeeth,outputAngle} from '../src/kinematics.ts'
import rates from '../data/transmission.json' with {type:'json'}

test('each shell has a distinct inlet, exchanger, hose route and compressor connection',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const kit=await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))
  const nodes=kit.getRoot().listNodes()
  for(const item of ['sidepods_duct','sidepods_core','sidepods_lines','engine-cover_inlet']){
    const stations=new Set<string>()
    for(const {id} of teams){
      const [part,layer]=item.split('_')
      assert.ok(inspection(part as 'sidepods'|'engine-cover',id)!.layers.some(l=>l.id===layer))
      const node=nodes.filter(n=>n.getName()===item+'_'+id)
      assert.equal(node.length,1)
      const {min,max}=getBounds(node[0])
      assert.ok(min[1]>.08&&max[1]<1.08&&max[2]<.92,id+' '+item)
      if(part==='sidepods')assert.ok(min[2]>.2)
      else assert.ok(Math.abs(max[0]-.842)<.008,'compressor inlet '+id)
      stations.add([...min,...max].map(x=>Math.round(100*x)).join('/'))
    }
    assert.equal(stations.size,teams.length,item)
  }
})

test('A526 and VF-26 packed cooling components stay within the vertical sidepod envelope',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const kit=(await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))).getRoot()
  for(const id of ['alp','haa']){
    const car=(await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))).getRoot()
    const shell=car.listNodes().find(n=>n.getName()==='sidepods_L')!
    const matrix=new T.Matrix4().fromArray(shell.getWorldMatrix())
    const verts:number[]=[],point=new T.Vector3()
    for(const prim of shell.getMesh()!.listPrimitives()){
      const pos=prim.getAttribute('POSITION')!
      for(const i of prim.getIndices()!.getArray()!){
        verts.push(...point.fromArray(pos.getElement(i,[])).applyMatrix4(matrix).toArray())
      }
    }
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    const shellTree=new MeshBVH(geom)
    const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,1,0))
    for(const layer of id==='alp'?['core','duct','reservoir']:['core','duct']){
      const name='sidepods_'+layer+'_'+id
      const node=kit.listNodes().find(n=>n.getName()===name)!
      matrix.fromArray(node.getWorldMatrix())
      for(const prim of node.getMesh()!.listPrimitives()){
        const pos=prim.getAttribute('POSITION')!
        for(let i=0;i<pos.getCount();i++){
          point.fromArray(pos.getElement(i,[])).applyMatrix4(matrix)
          ray.origin.set(point.x,0,point.z)
          const hits=shellTree.raycast(ray,T.DoubleSide).map(h=>h.point.y)
          assert.ok(point.y>=Math.min(...hits)-.001&&point.y<=Math.max(...hits)+.001,
            name+' outside skin at '+point.toArray().join(','))
        }
      }
    }
  }
})

test('eight gear pairs per car track observed relative speeds and keep pitch velocities equal',()=>{
  for(const {id} of teams){
    const counts=gearsFor(id),{rate,count}=rates[id]
    assert.equal(counts.length,8)
    counts.forEach((n,i)=>{
      assert.ok(count[i]>=10)
      if(i)assert.ok(counts[i-1]<n)
      const target=rate[i]/rate[7]
      assert.ok(Math.abs((totalTeeth-n)/n/target-1)<.05,id+' gear '+(i+1))
      assert.ok(Math.abs(n+outputAngle(i,1,counts)*(totalTeeth-n))<1e-9)
    })
  }
})