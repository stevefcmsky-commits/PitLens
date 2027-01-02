import test from 'node:test'
import assert from 'node:assert/strict'
import {basicFootprint,firstContact,footprint,hull,overlaps,type FootPiece} from '../src/pursuit-collision.ts'
import {Pursuit} from '../src/pursuit.ts'
import {modelFootprint} from '../src/pursuit-footprint.ts'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,Vector3} from 'three'
import type {Car} from '../src/car.ts'

const box=(x0:number,x1:number,z0:number,z1:number,low=0,high=1):FootPiece=>({
  points:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],low,high
})
const pose=(x:number,z=0,playerYaw=0,rivalYaw=0)=>({x,z,playerYaw,rivalYaw})
test('a visible 5 cm lateral gap between two actual 1.90 m wide envelopes is not contact',()=>{
  const a=basicFootprint(5.4,1.9)
  assert.equal(overlaps(a,a,pose(0,1.95)),false)
  assert.equal(firstContact(a,a,pose(2,1.95),pose(0,1.95)),undefined)
  assert.equal(overlaps(a,a,pose(0,1.89)),true)
  assert.equal(overlaps(a,a,pose(5.45,0)),false)
  assert.equal(overlaps(a,a,pose(5.39,0)),true)
})
test('piece-specific shapes leave air around narrow nose and between tyres, with separate height',()=>{
  const a=footprint([
    box(-2.7,-2,-.9,.9,.05,.15),
    box(-2,-1,-.18,.18,.1,.68),
    box(-1.8,-1.2,.6,.92,.05,.7),
    box(-1.8,-1.2,-.92,-.6,.05,.7),
    box(-1,1,-.7,.7,.06,.9),
    box(2,2.65,-.95,.95,.72,.89)
  ])
  const b=footprint([box(-.1,.1,-.1,.1,.09,.12)])
  // Nose flank is empty, and the high rear wing does not intersect a
  // low front wing simply because their overhead projections overlap.
  assert.equal(overlaps(a,b,pose(-1.84,.43)),false)
  assert.equal(overlaps(a,b,pose(2.4,0)),false)
  assert.equal(overlaps(a,b,pose(-2.3,.4)),true)
  assert.equal(overlaps(a,b,pose(-1.5,.76)),true)
})
test('swept contact freezes the exact touching pose even for angled and fast closing cars',()=>{
  const a=basicFootprint(5.4,1.9)
  const hit=firstContact(a,a,pose(-5.48),pose(-5.32))
  assert.ok(hit!==undefined&&Math.abs(hit-.5)<.0002)
  const angled=firstContact(a,a,pose(-5.7,0,.07,-.02),pose(-4.9,0,.07,-.02))
  assert.ok(angled!==undefined&&angled>0&&angled<1)
  const thin=footprint([box(-.015,.015,-.2,.2,.1,.2)])
  const across=firstContact(thin,thin,pose(-.13),pose(.15))
  assert.ok(across!==undefined&&Math.abs(across-(.1/.28))<.001)
  assert.equal(hull([[0,0],[1,0],[1,1],[0,1],[.5,.5],[0,0]]).length,4)
})
test('pursuit advances both cars and freezes at the actual model-specific contact boundary',()=>{
  const body=basicFootprint(5.4,1.8)
  const r=new Pursuit(5.4,.05,240,'sprint',[body,body])
  // Faster player directly approaches the rival from a 5cm air gap.
  r.speed=r.rival+3
  for(let i=0;i<30&&!r.result;i++)r.advance(.01,1,0,0,.48)
  assert.equal(r.result,'contact')
  assert.ok(r.clearGap>=-1e-8&&r.clearGap<.001)
  assert.ok(r.position>0&&r.opponent>0&&r.time>0)
  // The same approach with a 10cm visible lateral gap does not end.
  const clear=new Pursuit(5.4,.03,240,'sprint',[body,body])
  clear.speed=clear.rival+3;clear.z=1.9
  for(let i=0;i<30&&!clear.result;i++)clear.advance(.01,1,0,0,.48)
  assert.notEqual(clear.result,'contact')
})
test('geometry proxy uses actual projected component positions, independent of parked world transform',()=>{
  const root=new Group(),group=new Group()
  root.add(group)
  const nose=new Mesh(new BoxGeometry(2,.3,.35),new MeshBasicMaterial())
  nose.position.set(-1,.35,0);group.add(nose)
  const wing=new Group()
  root.add(wing)
  const surface=new Mesh(new BoxGeometry(.5,.07,1.8),new MeshBasicMaterial())
  surface.position.set(-2.1,.15,0);wing.add(surface)
  root.position.set(5,0,2);root.rotation.y=.26;root.updateMatrixWorld(true)
  const car={root,pieces:[{key:'nose',group},{key:'front-wing',group:wing}]} as unknown as Car
  const shape=modelFootprint(car)
  assert.ok(shape.radius>2.3&&shape.radius<2.6)
  const probe=footprint([box(-.05,.05,-.05,.05,.12,.17)])
  assert.equal(overlaps(shape,probe,pose(-2.1,.8)),true)
  assert.equal(overlaps(shape,probe,pose(-1,.8)),false)
  assert.equal(overlaps(shape,probe,pose(-2.1,.98)),false)
  nose.geometry.dispose();surface.geometry.dispose();nose.material.dispose();surface.material.dispose()
})

test('packed SF-26 and RB22 preserve five centimetres of visible width clearance',async()=>{
  const {NodeIO}=await import('@gltf-transform/core')
  const {ALL_EXTENSIONS}=await import('@gltf-transform/extensions')
  const {MeshoptDecoder}=await import('meshoptimizer')
  const {BufferAttribute,BufferGeometry}=await import('three')
  const {readFileSync}=await import('node:fs')
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const models=[]
  for(const id of ['fer','rbr']){
    const doc=await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))
    const root=new Group(),pieces=[]
    const material=new MeshBasicMaterial()
    for(const node of doc.getRoot().listNodes()){
      const m=node.getMesh()
      if(!m)continue
      const group=new Group()
      root.add(group)
      pieces.push({key:node.getName().split('_')[0],group})
      for(const prim of m.listPrimitives()){
        const attr=prim.getAttribute('POSITION')
        if(!attr)continue
        const positions=new Float32Array(attr.getCount()*3)
        for(let i=0;i<attr.getCount();i++)positions.set(attr.getElement(i,[0,0,0]),i*3)
        const geometry=new BufferGeometry().setAttribute('position',new BufferAttribute(positions,3))
        const ix=prim.getIndices()
        if(ix)geometry.setIndex(new BufferAttribute(ix.getArray()!,1))
        const mesh=new Mesh(geometry,material)
        mesh.matrix.fromArray(node.getWorldMatrix());mesh.matrixAutoUpdate=false
        group.add(mesh)
      }
    }
    const result=modelFootprint({root,pieces} as unknown as Car)
    assert.ok(result.pieces.length>45,result.pieces.length+' model pieces')
    models.push(result)
    root.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()});material.dispose()
  }
  const [sf,rb]=models
  const outer=(a:typeof sf,sign:number)=>Math.max(...a.pieces.flatMap(p=>p.points.map(([,z])=>sign*z)))
  const clear=outer(sf,1)+outer(rb,-1)+.05
  assert.ok(clear>1.85&&clear<2.2)
  assert.equal(overlaps(sf,rb,pose(0,clear)),false)
  assert.equal(firstContact(sf,rb,pose(-3,clear),pose(3,clear)),undefined)
  // Bring the rival alongside along that same lateral line and ensure the
  // swept result sits at a genuinely touching, not separated, configuration.
  const hit=firstContact(sf,rb,pose(0,clear),pose(0,clear-.4))
  assert.ok(hit!==undefined&&hit>0&&hit<1)
  const z=clear-.4*hit
  assert.equal(overlaps(sf,rb,pose(0,z+.003)),false)
  assert.equal(overlaps(sf,rb,pose(0,z-.003)),true)
})


test('separated exterior meshes within a shared convex hull cannot falsely trigger a collision',()=>{
  const form=(positions:number[])=>{
    const root=new Group(),group=new Group(),material=new MeshBasicMaterial()
    root.add(group)
    for(const z of positions){
      const mesh=new Mesh(new BoxGeometry(.5,.12,.3),material);mesh.position.set(0,.16,z);group.add(mesh)
    }
    return modelFootprint({root,pieces:[{key:'front-wing',group}]} as unknown as Car)
  }
  const a=form([-.8,.8]),b=form([0])
  // Both car components have overlapping convex top-view projections,
  // yet the centre gap is empty. The rendered triangles must agree.
  assert.equal(overlaps(a,b,pose(0)),false)
  assert.equal(firstContact(a,b,pose(-1),pose(1)),undefined)
  assert.equal(overlaps(a,b,pose(.49,.8)),true)
  const hit=firstContact(a,b,pose(-.56,.8),pose(-.44,.8))
  assert.ok(hit!==undefined&&Math.abs(hit-.5)<.002)
})

test('collision narrow phase follows steered tyre instead of a stationary enlarged box',()=>{
  const root=new Group(),front=new Group(),rear=new Group(),pivot=new Group(),material=new MeshBasicMaterial()
  root.add(front,rear);front.add(pivot);pivot.position.set(-1.7,.38,.8)
  pivot.add(new Mesh(new BoxGeometry(.78,.7,.3),material))
  const a=modelFootprint({root,pieces:[{key:'front-wheels',center:pivot.position.clone(),group:front},
    {key:'rear-wheels',center:new Vector3(1.7,.38,.8),group:rear}],wheels:[{pivot}]} as unknown as Car)
  const probeRoot=new Group(),probe=new Group();probeRoot.add(probe)
  const mesh=new Mesh(new BoxGeometry(.04,.08,.04),material);mesh.position.y=.38;probe.add(mesh)
  const b=modelFootprint({root:probeRoot,pieces:[{key:'nose',group:probe}]} as unknown as Car)
  const p=pose(-1.39,1.02)
  assert.equal(overlaps(a,b,p),false)
  assert.equal(overlaps(a,b,{...p,playerRack:1}),true)
  assert.equal(overlaps(a,b,{...p,playerRack:-1}),false)
})