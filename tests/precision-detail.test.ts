import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {teams} from '../src/teams.ts'
import {inspection} from '../src/inspection.ts'
import {workshopOrder,workshopTiming} from '../src/fitting.ts'

test('the more detailed packages are genuine independently packed geometries and selectable on every model',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const kit=await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))
  const byName=new Map(kit.getRoot().listNodes().map(n=>[n.getName(),n]))
  const newParts={chassis:['bulkhead','locators','services'],v6:['mount','water'],battery:['control','lid'],gearbox:['finaldrive','differential','couplings','tail']} as const
  for(const [part,ids] of Object.entries(newParts)){
    for(const id of ids){
      const node=byName.get(part+'_'+id)!
      assert.ok(node?.getMesh(),part+'_'+id+' genuine mesh')
      const vertices=node.getMesh()!.listPrimitives().reduce((sum,p)=>sum+p.getAttribute('POSITION')!.getCount(),0)
      assert.ok(vertices>250,part+'_'+id+' fine geometry '+vertices)
      for(const {id:team} of teams)assert.ok(inspection(part as keyof typeof newParts,team)?.layers.some(l=>l.id===id),team+' '+part+'_'+id)
    }
  }
  const studs=getBounds(byName.get('chassis_locators')!)
  const mount=getBounds(byName.get('v6_mount')!)
  for(const z of [-.165,.165])assert.ok(studs.min[2]<z&&studs.max[2]>z)
  assert.ok(mount.min[0]+.516<studs.max[0]&&mount.max[0]+.516>studs.max[0])
  assert.ok(mount.min[1]+.254<studs.min[1]&&mount.max[1]+.254>studs.max[1])
  const finaldrive=getBounds(byName.get('gearbox_finaldrive')!)
  const couplings=getBounds(byName.get('gearbox_couplings')!)
  assert.ok(finaldrive.max[0]>.44&&couplings.min[2]<-.21&&couplings.max[2]>.21)
})
test('detailed subassemblies seat before transport and all old dependency routes can complete',()=>{
  assert.ok(workshopOrder.v6!.includes('mount')&&workshopOrder.gearbox!.includes('differential'))
  for(const step of [1,2,3,7]){
    let last=workshopTiming(step,0)
    assert.equal(last.phase,0);assert.equal(last.fit,0)
    for(let i=1;i<=100;i++){
      const t=workshopTiming(step,i/100)
      assert.ok(t.phase>=last.phase&&t.fit>=last.fit-1e-8&&t.transfer<=last.transfer+1e-8)
      assert.ok(t.phase>=1||t.fit===0,'module cannot start transport before fitting')
      assert.ok(t.transfer===0||t.fit===0,'battery must transfer beneath cell before seating')
      last=t
    }
    assert.ok(Math.abs(last.phase-1)<1e-8&&Math.abs(last.fit-1)<1e-8&&last.transfer===0)
  }
  assert.deepEqual(workshopTiming(8,.5),{phase:1,fit:.5,transfer:0})
})