import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {teams} from '../src/teams.ts'
import {decodeFields,encodeFields} from '../src/flow-data.ts'
import {nx,ny} from '../src/potential.ts'
import {ExhaustWing,tailVariant} from '../src/ftm.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'
import {groups} from '../src/parts.ts'

test('the 66 baked sections have plausible fields, mass flux and smooth transition inputs',()=>{
  for(const {id} of teams){
    const bytes=gunzipSync(readFileSync(new URL('../assets/flows/'+id+'.gz',import.meta.url)))
    const pair=decodeFields(bytes)
    assert.deepEqual(encodeFields(pair),new Uint8Array(bytes))
    assert.equal(pair.length,2)
    for(const field of pair.flat()){
      assert.equal(field.velocities.length,nx*ny)
      assert.ok(field.error<.001,id+' mass spread '+field.error)
      assert.ok(field.residual<.00001,id+' solver residual '+field.residual)
      assert.ok(field.solid.some(x=>x===1))
      assert.ok(field.velocities.some(v=>v>1.15))
      assert.ok(field.paths.every(path=>path.length===nx-1))
      assert.ok(field.paths.every(path=>path.every(point=>point.every(Number.isFinite))))
      for(let i=0;i<field.velocities.length;i++)if(field.solid[i])assert.equal(field.velocities[i],0)
    }
    for(const i of [0,1]){
      const diff=pair[0][i].solid.some((v,j)=>j%nx>=218&&j%nx<=248&&Math.floor(j/nx)>=23&&v!==pair[1][i].solid[j])
      assert.ok(diff,id+' wing is missing or hidden in section '+i)
    }
    assert.ok(pair[0].some((f,i)=>f.velocities.some((s,j)=>s!==pair[1][i].velocities[j])),id)
  }
  assert.throws(()=>decodeFields(new Uint8Array(18)))
})
test('FTM changes geometry for test, high-load and slotted specifications',()=>{
  const ftm=new ExhaustWing()
  function triangles(date:string){
    ftm.set(tailVariant(date))
    let count=0
    ftm.group.traverseVisible(obj=>{
      const mesh=obj as import('three').Mesh
      if(mesh.isMesh)count+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3
    })
    return count
  }
  const full=triangles('2026-05-01'),bare=triangles('2026-06-26'),slot=triangles('2026-09-04')
  assert.ok(full>bare&&slot>full)
  assert.equal(triangles('2026-05-01'),full)
})
test('share links preserve FTM, flow controls and teammate positions and discard bad inputs',()=>{
  const parse=(s:string)=>readScene(s,teams.map(t=>t.id),groups.flatMap(g=>g[2]))
  const hash=(s:ReturnType<typeof readScene>)=>new URL(sceneLink(s!)).hash
  for(const url of ['#fer/parts/ftm?explode=0&date=2026-09-04','#fer/telemetry?driver=16&pair=1&t=82.004','#rbr/wind?speed=315&density=115&slice=2&field=1&wake=1&wing=100','#fer/compare?against=mcl&other=81','#fer/evo?date=2026-07-24&row=1']){
    assert.equal(hash(parse(url)),url)
  }
  assert.equal(parse('#bad/studio'),undefined)
  assert.equal(parse('#fer/constructor'),undefined)
  assert.equal(parse('#fer/wind?speed=900')?.airspeed,undefined)
  assert.equal(parse('#fer/parts/bogus')?.part,undefined)
})
