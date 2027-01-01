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
      if(p.getMaterial()?.getName()!=='paint-atlas')continue
      const uv=p.getAttribute('TEXCOORD_0')!,ix=p.getIndices()
      const v=(i:number)=>uv.getElement(ix?ix.getScalar(i):i,[0,0])[1]
      for(let i=0;i<(ix?.getCount()??uv.getCount());i+=3){
        const t=[v(i),v(i+1),v(i+2)]
        assert.ok(Math.max(...t)-Math.min(...t)<.20,id+' nose triangle crosses the atlas')
        tested++
      }
    }
    assert.ok(tested>3000,id+' paint triangles not loaded')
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
