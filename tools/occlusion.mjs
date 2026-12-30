// Bake short-range ambient occlusion into linear vertex colour. The car is
// stationary in model space at this point, before meshopt quantisation.
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'

export function occlusion(doc){
  const prims=doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives())
  const solid=prims.filter(p=>p.getMaterial().getAlphaMode()==='OPAQUE')
  const count=solid.reduce((sum,p)=>sum+p.getIndices().getCount(),0)
  const positions=new Float32Array(count*3)
  let cursor=0
  for(const p of solid){
    const pos=p.getAttribute('POSITION').getArray()
    for(const i of p.getIndices().getArray()){
      positions[cursor++]=pos[i*3]
      positions[cursor++]=pos[i*3+1]
      positions[cursor++]=pos[i*3+2]
    }
  }
  const scene=new T.BufferGeometry()
  scene.setAttribute('position',new T.BufferAttribute(positions,3))
  const bvh=new MeshBVH(scene,{maxLeafSize:8})
  const ray=new T.Ray(),normal=new T.Vector3(),up=new T.Vector3(),across=new T.Vector3()
  const rays=Array.from({length:14},(_,i)=>{
    const f=(i+.5)/14,r=Math.sqrt(f),phi=i*2.399963
    return [r*Math.sin(phi),r*Math.cos(phi),Math.sqrt(1-f)]
  })
  const buffer=doc.getRoot().listBuffers()[0]
  for(const p of prims){
    const pos=p.getAttribute('POSITION').getArray(),norm=p.getAttribute('NORMAL').getArray()
    const values=new Float32Array(pos.length/3)
    for(let i=0;i<values.length;i++){
      normal.fromArray(norm,i*3).normalize()
      ray.origin.fromArray(pos,i*3).addScaledVector(normal,.0025)
      if(normal.lengthSq()<.5){values[i]=1;continue}
      across.set(0,1,0)
      if(Math.abs(normal.y)>.92)across.set(0,0,1)
      across.cross(normal).normalize()
      up.crossVectors(normal,across)
      let shade=0
      for(const [a,b,c] of rays){
        ray.direction.copy(normal).multiplyScalar(c).addScaledVector(across,a).addScaledVector(up,b)
        const hit=bvh.raycastFirst(ray,T.DoubleSide,.002,.46)
        if(hit)shade+=1-Math.sqrt(hit.distance/.46)
      }
      const floor=Math.max(0,1-pos[i*3+1]*5)
      values[i]=Math.max(.23,1-shade/rays.length*.94-.32*floor*floor)
    }
    const sum=new Float32Array(values.length),n=new Uint16Array(values.length)
    const idx=p.getIndices().getArray()
    for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
      const a=idx[i+j],b=idx[i+(j+1)%3]
      sum[a]+=values[b];sum[b]+=values[a];n[a]++;n[b]++
    }
    const color=new Uint8Array(pos.length)
    for(let i=0;i<values.length;i++){
      const light=n[i]?values[i]*.44+.56*sum[i]/n[i]:values[i]
      color.fill(Math.round(255*light),3*i,3*i+3)
    }
    p.setAttribute('COLOR_0',doc.createAccessor().setType('VEC3').setArray(color).setNormalized(true).setBuffer(buffer))
  }
  scene.dispose()
}
