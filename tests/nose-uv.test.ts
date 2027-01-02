import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {NodeIO,type Node,type Primitive} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'

test('scratch-built noses never bridge separate livery atlas strips',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  for(const id of ['alp','haa']){
    const doc=await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))
    const nose=doc.getRoot().listNodes().find(n=>n.getName()==='nose')!
    let tested=0
    for(const p of nose.getMesh()!.listPrimitives()){
      if(!['paint-atlas','a526_nose_paint','haa_nose_cheek_paint'].includes(p.getMaterial()?.getName()??''))continue
      const uv=p.getAttribute('TEXCOORD_0')!,ix=p.getIndices()
      const v=(i:number)=>uv.getElement(ix?ix.getScalar(i):i,[0,0])[1]
      for(let i=0;i<(ix?.getCount()??uv.getCount());i+=3){
        const t=[v(i),v(i+1),v(i+2)]
        assert.ok(Math.max(...t)-Math.min(...t)<.20,id+' nose triangle crosses the atlas')
        tested++
      }
    }
    assert.ok(tested>(id==='alp'?1500:3000),id+' paint triangles not loaded')
  }
})

type Point=[number,number,number]
type Triangle=[Point,Point,Point]
function points(node:Node,p:Primitive):Point[]{
  const a=p.getAttribute('POSITION')!,m=node.getWorldMatrix()
  return Array.from({length:a.getCount()},(_,i)=>{
    const [x,y,z]=a.getElement(i,[0,0,0])
    return [0,1,2].map(j=>m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12]) as Point
  })
}
function triangles(node:Node,p:Primitive):Triangle[]{
  const a=points(node,p),ix=p.getIndices(),result:Triangle[]=[]
  for(let i=0;i<(ix?.getCount()??a.length);i+=3){
    result.push([0,1,2].map(j=>a[ix?ix.getScalar(i+j):i+j]) as Triangle)
  }
  return result
}
// The inboard joint is allowed to intersect the body deliberately, but the
// end cap must be hidden inside the skin. Test the exported mesh, not a CAD claim.
function cover(hull:Triangle[],[x,y,z]:Point,hand:number){
  let outer=-Infinity
  for(const [a,b,c] of hull){
    if(x<Math.min(a[0],b[0],c[0])||x>Math.max(a[0],b[0],c[0])||
       y<Math.min(a[1],b[1],c[1])||y>Math.max(a[1],b[1],c[1]))continue
    const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if(Math.abs(det)<1e-12)continue
    const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/det
    const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/det
    if(u>=-1e-6&&v>=-1e-6&&1-u-v>=-1e-6)
      outer=Math.max(outer,hand*(u*a[2]+v*b[2]+(1-u-v)*c[2]))
  }
  return outer-hand*z
}
test('Alpine and Haas front inboard suspension caps are covered by their bodywork',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  for(const id of ['alp','haa']){
    const nodes=(await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))).getRoot().listNodes()
    const hull=nodes.filter(n=>['nose','chassis'].includes(n.getName())).flatMap(n=>
      n.getMesh()!.listPrimitives().flatMap(p=>triangles(n,p))).filter(t=>t.some(p=>p[0]<-.85))
    for(const side of ['L','R']){
      const n=nodes.find(n=>n.getName()==='front-suspension_'+side)!
      const caps=n.getMesh()!.listPrimitives().filter(p=>p.getMaterial()?.getName()==='edge_carbon')
        .flatMap(p=>points(n,p)).filter(p=>Math.abs(p[2])<.3)
      assert.ok(caps.length>500,id+' '+side+' inboard caps not loaded')
      const exposed=caps.filter(p=>cover(hull,p,side==='L'?1:-1)<.001)
      assert.equal(exposed.length,0,id+' '+side+' exposed inboard cap vertices')
    }
  }
})

test('nose service panel and Halo foot share positions and normals with the body skin',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  for(const [id,nodeName,finish,minX,maxX] of [
    ['alp','chassis','a526_nose_rose_paint',-1.022,-.78],
    ['haa','nose','carbon_weave',-1.48,-1.10],
  ] as const){
    const nodes=(await io.readBinary(readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url)))).getRoot().listNodes()
    const node=nodes.find(n=>n.getName()===nodeName)!
    const mesh=node.getMesh()!
    const paint=new Map<string,number[][]>()
    const key=(v:Point)=>v.map(n=>Math.round(n*100000)).join(',')
    for(const prim of mesh.listPrimitives().filter(p=>p.getMaterial()?.getName()==='paint-atlas')){
      const normal=prim.getAttribute('NORMAL')!
      points(node,prim).forEach((v,i)=>{
        if(v[0]>=minX&&v[0]<=maxX&&v[1]>.49){
          const k=key(v),list=paint.get(k)??[];list.push(normal.getElement(i,[0,0,0]));paint.set(k,list)
        }
      })
    }
    const shared=new Set<string>()
    for(const prim of mesh.listPrimitives().filter(p=>p.getMaterial()?.getName()===finish)){
      const normal=prim.getAttribute('NORMAL')!
      points(node,prim).forEach((v,i)=>{
        const k=key(v),a=paint.get(k)
        if(!a)return
        const b=normal.getElement(i,[0,0,0])
        assert.ok(a.some(n=>n.reduce((q,v,j)=>q+v*b[j],0)/(Math.hypot(...n)*Math.hypot(...b))>.98),id+' discontinuous skin normal')
        shared.add(k)
      })
    }
    assert.ok(shared.size>=20,id+' finish is not joined to the body skin')
  }
})

test('Alpine front surfaces retain separate painted and exposed carbon sections',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const nodes=(await io.readBinary(readFileSync(new URL('../assets/cars/alp.glb',import.meta.url)))).getRoot().listNodes()
  for(const [part,paint] of [['nose','a526_nose_paint'],['front-wing','a526_mainplane_paint'],['front-wing_F','a526_wing_paint']] as const){
    const mesh=nodes.find(n=>n.getName()===part)!.getMesh()!
    const materials=mesh.listPrimitives().map(p=>p.getMaterial()?.getName())
    assert.ok(materials.includes(paint),part+' paint not preserved')
    assert.ok(materials.includes('carbon_weave'),part+' exposed carbon not preserved')
  }
})

test('A526 Melbourne specification retains full-span wing planes and covered wheel faces',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const nodes=(await io.readBinary(readFileSync(new URL('../assets/cars/alp.glb',import.meta.url)))).getRoot().listNodes()
  const get=(name:string)=>nodes.find(n=>n.getName()===name)!
  const span=(node:Node)=>Math.max(...node.getMesh()!.listPrimitives().map(p=>
    points(node,p).reduce((n,q)=>Math.max(n,Math.abs(q[2])),0)))
  // Photo-derived shape regression, not a manufacturer dimension: the fixed
  // mainplane reaches the outboard shoulder and the moving flaps are just inside it.
  assert.ok(span(get('front-wing'))>.88)
  assert.ok(span(get('front-wing_F'))>.82&&span(get('front-wing_F'))<span(get('front-wing')))
  for(const end of ['front','rear'])for(const side of ['L','R']){
    const n=get(end+'-wheels_'+side)
    assert.ok(n.getMesh()!.listPrimitives().some(p=>p.getMaterial()?.getName()==='a526_wheel_cover'))
    assert.ok(n.getMesh()!.listPrimitives().some(p=>p.getMaterial()?.getName()==='a526_wheel_rim_pink_paint'),'Melbourne rim ring missing')
  }
})
test('A526 nose cheek atlas and separated wing halves survive export',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const nodes=(await io.readBinary(readFileSync(new URL('../assets/cars/alp.glb',import.meta.url)))).getRoot().listNodes()
  const get=(name:string)=>nodes.find(n=>n.getName()===name)!
  const nose=get('nose')
  const flank=nose.getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='a526_nose_flank')!
  assert.ok(flank?.getMaterial()?.getBaseColorTexture(),'separate nose cheeks absent')
  const uv=flank.getAttribute('TEXCOORD_0')!,ix=flank.getIndices()
  let faces=0
  for(let i=0;i<(ix?.getCount()??uv.getCount());i+=3){
    const v=[0,1,2].map(j=>uv.getElement(ix?ix.getScalar(i+j):i+j,[0,0])[1])
    assert.ok(Math.max(...v)-Math.min(...v)<.2,'flank face crosses left/right texture strip')
    faces++
  }
  assert.ok(faces>1600,'flank triangles missing')
  // Melbourne photographs show a real central gap, bridged by separate
  // short carbon webs on either side. Check actual exported geometry.
  const low=nose.getMesh()!.listPrimitives().flatMap(p=>points(nose,p)).filter(([x,y])=>x< -2.545&&y<.147)
  for(const hand of [-1,1])assert.ok(low.some(([,y,z])=>y<.103&&z*hand>.022&&z*hand<.074),'missing nose mounting web')
  assert.ok(!low.some(([,y,z])=>y>.103&&Math.abs(z)<.017),'central passage must remain open')
  const moving=get('front-wing_F'),paint=moving.getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='a526_wing_paint')!
  assert.ok(points(moving,paint).every(([, ,z])=>Math.abs(z)>.11),'moving skin crosses the centre nose')
  for(const hand of ['L','R']){
    const suspension=get('front-suspension_'+hand)
    const all=suspension.getMesh()!.listPrimitives().flatMap(p=>points(suspension,p))
    assert.ok(all.every(([,y])=>y<.66),'2025-style over-tyre brow must not be copied onto the 2026 car')
  }
})