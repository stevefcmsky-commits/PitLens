import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {inspection} from '../src/inspection.ts'
import {islands,linkLayer} from '../src/links.ts'
import {frontAxle} from '../src/front-axle.ts'
import {teams,seasonNumbers} from '../src/teams.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'
import rounds from '../data/rounds.json' with {type:'json'}
import monza from '../data/monza.json' with {type:'json'}

test('each available session has two usable qualifying laps for every car',()=>{
  assert.ok(rounds.length>=20)
  assert.equal(new Set(rounds.map(r=>r.slug)).size,rounds.length)
  for(const round of rounds){
    const grid:typeof monza=round.payload?JSON.parse(gunzipSync(Buffer.from(round.payload,'base64')).toString()):monza
    const seen=new Set<number>()
    for(const team of teams){
      const pair=grid[team.id]
      const reserve=['netherlands','italy'].includes(round.slug)
      const expected=reserve&&team.id==='rbr'?[3,30]:reserve&&team.id==='vca'?[41,22]:
        team.id==='haa'&&round.slug==='mexico'?[87,50]:
        team.id==='haa'&&['brazil','las-vegas','qatar','abu-dhabi'].includes(round.slug)?[87,51]:
        seasonNumbers[team.id]
      assert.deepEqual(pair.map(l=>l.number).sort(),[...expected].sort(),round.slug+' '+team.id)
      for(const lap of pair)if([6,22,30,41].includes(lap.number)){
        assert.equal(lap.abbr,({6:'HAD',22:'TSU',30:'LAW',41:'LIN'} as Record<number,string>)[lap.number])
      }
      assert.equal(pair.length,2)
      assert.ok(pair.some(l=>l.number===team.no))
      for(const l of pair){
        seen.add(l.number)
        assert.ok(Math.abs(l.sectors.reduce((a,b)=>a+b)-l.duration)<.003)
        assert.ok(l.samples.length>=190)
        assert.ok(l.samples[0][0]<=1.5&&l.duration-l.samples.at(-1)![0]<=1.5)
        l.samples.forEach((s,i)=>{
          assert.ok(s.length===6&&s.every(Number.isFinite))
          if(i)assert.ok(s[0]>l.samples[i-1][0]&&s[0]-l.samples[i-1][0]<=2)
        })
      }
    }
    assert.equal(seen.size,22)
  }
})
test('replay and comparison links retain session and drivers',()=>{
  for(const mode of ['compare','telemetry'] as const){
    assert.equal(readScene(new URL(sceneLink({mode,team:'rbr',round:'italy',driver:30})).hash,['rbr'],[])!.round,'italy')
    const hash=new URL(sceneLink({mode,round:'china',team:'rbr',secondary:'vca',driver:6,rivalDriver:30,time:90.23})).hash
    const scene=readScene(hash,['rbr','vca'],[])!
    assert.equal(scene.round,'china')
    assert.equal(scene.driver,6)
    if(mode==='compare')assert.equal(scene.rivalDriver,30)
    else assert.equal(scene.time,90.23)
  }
})
test('all front and rear suspension groups retain every source triangle on all eleven cars',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const kit=(await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))).getRoot().listNodes()
  for(const {id} of teams){
    const doc=await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))
    for(const key of ['front-suspension','rear-suspension'] as const){
      const node=doc.getRoot().listNodes().find(n=>n.getName()===key+'_L')!
      const m=new T.Matrix4().fromArray(node.getWorldMatrix()),keys=new Set<string>()
      const linkage:number[][]=[]
      const contacts=new Set<string>()
      for(const primitive of node.getMesh()!.listPrimitives()){
        const pos=primitive.getAttribute('POSITION')!,index=primitive.getIndices()!.getArray()!
        const parts=islands(index,i=>new T.Vector3().fromArray(pos.getElement(i,[])).applyMatrix4(m).toArray())
        const tris=(a:ArrayLike<number>)=>Array.from({length:a.length/3},(_,j)=>[a[3*j],a[3*j+1],a[3*j+2]].join(',')).sort()
        assert.deepEqual(tris(parts.flatMap(k=>k.indices)),tris(index))
        for(const piece of parts){
          const name=linkLayer(piece.lo,piece.hi,key==='front-suspension',id,piece.inner)
          if(key==='front-suspension'&&piece.inner){
            for(const k of ['rod','rack'] as const){
              if(Math.hypot(...piece.inner.map((v,i)=>1000*v-frontAxle[id][k][i]))>4)continue
              contacts.add(k)
              if(k==='rod'){
                assert.equal(name,'links',id+' operating rod')
                const outer=[...new Set(piece.indices)].map(i=>new T.Vector3().fromArray(pos.getElement(i,[])).applyMatrix4(m)).filter(p=>p.z>piece.hi[2]-.015)
                const y=outer.reduce((s,p)=>s+p.y,0)/outer.length
                assert.equal(y>piece.inner[1],frontAxle[id].pull,id+' rod slope')
              }
            }
          }
          keys.add(name)
          if(name==='links')linkage.push(piece.lo.map((x,i)=>(x+piece.hi[i])*.5))
        }
      }
      if(key==='front-suspension'&&(id==='alp'||id==='haa')){
        assert.equal(linkage.length,3,id+' rod and two joints')
        const [inside,,outside]=linkage.sort((a,b)=>a[2]-b[2])
        assert.ok((id==='alp'?1:-1)*(outside[1]-inside[1])>.21,id+' actuator direction')
      }
      if(key==='front-suspension'){
        assert.deepEqual([...contacts].sort(),['rack','rod'],id+' inboard pickups')
        for(const layer of ['rocker','damper','rack']){
          const nodes:typeof kit=kit.filter(n=>n.getName()===key+'_'+layer+'_'+id)
          assert.equal(nodes.length,1,id+' '+layer)
          assert.ok(nodes[0].getMesh()!.listPrimitives().length>=3)
          keys.add(layer)
        }
      }
      assert.deepEqual([...keys].sort(),inspection(key,id)!.layers.map(l=>l.id).sort(),id+' '+key)
    }
  }
})
