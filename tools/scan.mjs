import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import fs from 'node:fs'
import * as T from 'three'
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
export async function scan(id){
  const doc=await io.read('cache/'+id+'.glb')
  const out=[]
  const list=doc.getRoot().listNodes().filter(n=>n.getMesh())
  const world=new T.Matrix4().makeRotationY(-Math.PI/2)
  const tyres=new T.Box3()
  for(const node of list)for(const p of node.getMesh().listPrimitives()){
    if(!/sidewall|tyre|tire|slick|tread/i.test(p.getMaterial().getName()))continue
    const m=world.clone().multiply(new T.Matrix4().fromArray(node.getWorldMatrix()))
    const g=p.getAttribute('POSITION')
    const point=new T.Vector3()
    for(let i=0;i<g.getCount();i++){
      tyres.expandByPoint(point.fromArray(g.getElement(i,[])).applyMatrix4(m))
    }
  }
  if(tyres.isEmpty())throw Error('No tyres')
  const origin=tyres.getCenter(new T.Vector3())
  origin.y=tyres.min.y
  // The VCARB source is pitched nose-up by 51 mm across the wheelbase.
  const level=id==='vca'?new T.Matrix4().makeRotationZ(.01486).setPosition(0,-.02525,0):new T.Matrix4()
  for(const node of list)for(const prim of node.getMesh().listPrimitives()){
    const attr=prim.getAttribute('POSITION'),norm=prim.getAttribute('NORMAL'),uv=prim.getAttribute('TEXCOORD_'+(prim.getMaterial().getBaseColorTextureInfo()?.getTexCoord()??0))
    const raw=attr.getArray(),index=prim.getIndices()?.getArray()??Array.from({length:attr.getCount()},(_,i)=>i)
    const mat=world.clone().multiply(new T.Matrix4().fromArray(node.getWorldMatrix()))
    const normalMatrix=new T.Matrix3().getNormalMatrix(level.clone().multiply(mat))
    const pos=new Float32Array(raw.length),normal=new Float32Array(raw.length),uvs=new Float32Array(attr.getCount()*2)
    const tmp=new T.Vector3()
    const parent=new Uint32Array(raw.length/3)
    const by=new Map()
    const find=i=>parent[i]===i?i:parent[i]=find(parent[i])
    for(let i=0;i<parent.length;i++){
      const {x,y,z}=tmp.fromArray(attr.getElement(i,[])).applyMatrix4(mat).sub(origin).applyMatrix4(level)
      pos.set([x,y,z],i*3)
      if(norm)tmp.fromArray(norm.getElement(i,[])).applyNormalMatrix(normalMatrix).toArray(normal,i*3)
      if(uv)uvs.set(uv.getElement(i,[]),i*2)
      const key=[x,y,z].map(x=>Math.round(x*1e5)).join()
      parent[i]=by.get(key)??i
      by.set(key,i)
    }
    for(let i=0;i<index.length;i+=3){
      const a=find(index[i])
      parent[find(index[i+1])]=a;parent[find(index[i+2])]=a
    }
    const islands=new Map()
    for(let i=0;i<index.length;i+=3){
      const k=find(index[i])
      if(!islands.has(k))islands.set(k,{idx:[],lo:[4,4,4],hi:[-4,-4,-4]})
      const item=islands.get(k)
      for(let j=i;j<i+3;j++){
        const v=index[j]
        item.idx.push(v)
        for(let axis=0;axis<3;axis++){
          item.lo[axis]=Math.min(item.lo[axis],pos[v*3+axis])
          item.hi[axis]=Math.max(item.hi[axis],pos[v*3+axis])
        }
      }
    }
    const pieces=[...islands.values()].sort((a,b)=>b.idx.length-a.idx.length)
    for(const p of pieces){
      p.mid=p.lo.map((a,i)=>(a+p.hi[i])/2)
      p.size=p.lo.map((a,i)=>p.hi[i]-a)
    }
    out.push({name:prim.getMaterial().getName(),node:node.getName(),prim,pos,normal,uvs,pieces})
  }
  return {doc,prims:out}
}
if(process.argv[1].endsWith('scan.mjs')){
  const id=process.argv[2]||'fer'
  const {prims}=await scan(id)
  const lines=[]
  for(const [i,p] of prims.entries()){
    lines.push('--- '+i+' '+p.name+' '+p.pieces.length)
    for(const [j,obj] of p.pieces.entries()){
      lines.push([j,obj.idx.length/3,...[...obj.lo,...obj.hi].map(x=>x.toFixed(3))].join(' '))
    }
  }
  fs.writeFileSync('cache/'+id+'-bounds.txt',lines.join('\n'))
}
