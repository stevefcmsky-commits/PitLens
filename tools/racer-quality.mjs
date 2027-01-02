// Rebuild the compact geometry used by race drivers. Source files are CC0
// originals, downloaded from the creators' published free GLB links.
// node tools/racer-quality.mjs <folder containing mint.glb and carve.glb>
import {NodeIO} from '@gltf-transform/core'
import sharp from 'sharp'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const folder=process.argv[2]??'cache/driver-research'
const encode=(type,values)=>Buffer.from(new type(values).buffer).toString('base64')
const f32=a=>encode(Float32Array,a)
const u16=a=>encode(Uint16Array,a)
const pack=(position,normal,index,uv,color)=>({p:f32(position),n:f32(normal),i:u16(index),...uv?{u:f32(uv)}:{},...color?{c:f32(color)}:{}})
const mint=await new NodeIO().read(join(folder,'mint.glb'))
const primitive=mint.getRoot().listMeshes()[0].listPrimitives()[0]
const positions=primitive.getAttribute('POSITION').getArray(),normals=primitive.getAttribute('NORMAL').getArray(),uvs=primitive.getAttribute('TEXCOORD_0').getArray(),indices=primitive.getIndices().getArray()
const mat=primitive.getMaterial(),tex=mat.getBaseColorTexture()
const {data,info}=await sharp(tex.getImage()).raw().toBuffer({resolveWithObject:true})
function pixel(u,v){const x=Math.min(info.width-1,Math.max(0,Math.round(u*(info.width-1)))),y=Math.min(info.height-1,Math.max(0,Math.round(v*(info.height-1))));const i=(y*info.width+x)*info.channels;return [data[i],data[i+1],data[i+2]]}
const helmet=[],min=new T.Vector3(Infinity,Infinity,Infinity),max=new T.Vector3(-Infinity,-Infinity,-Infinity)
function pos(i){return new T.Vector3().fromArray(positions,i*3)}
// The donor is a single connected mesh, so crop the actual dark helmet
// from the white collar at its lower seam using measured positions+paint.
for(let k=0;k<indices.length;k+=3){
 const vi=Array.from(indices.subarray(k,k+3)),pts=vi.map(pos)
 const center=pts.reduce((v,p)=>v.add(p),new T.Vector3()).multiplyScalar(1/3)
 const c=pixel(vi.reduce((s,i)=>s+uvs[i*2],0)/3,vi.reduce((s,i)=>s+uvs[i*2+1],0)/3)
 const dark=Math.max(...c)<130,blue=c[2]-c[0]>27&&c[2]-c[1]>15
 const mask=center.y>.736 || (center.y>.598&&Math.abs(center.x)<.142&&(dark||(blue&&center.y>.70)))
 const lower=p=>.590+.105*Math.max(0,Math.min(1,(.065-p.z)/.235))
 if(!mask||pts.some(p=>p.y<lower(p)||Math.abs(p.x)>.151))continue
 const visor=blue&&center.y>.704&&center.y<.856&&center.z>-.13
 helmet.push({vi,visor})
 for(const p of pts){min.min(p);max.max(p)}
}
const ctr=min.clone().add(max).multiplyScalar(.5),extent=max.clone().sub(min)
const scale=Math.min(.296/extent.z,.305/extent.y,.257/extent.x)
const rotate=p=>new T.Vector3(-p.z,p.y,p.x)
function helmetPart(visor){
 const p=[],n=[],uv=[],idx=[],vertices=new Map()
 for(const {vi,visor:part} of helmet){
  if(part!==visor)continue
  const v=vi.map(i=>rotate(pos(i).sub(ctr)).multiplyScalar(scale))
  const us=v.map(q=>((Math.atan2(q.z,-q.x)/(2*Math.PI))%1+1)%1)
  const seam=Math.max(...us)-Math.min(...us)>.5
  for(let j=0;j<3;j++){
    const u=us[j]+(seam&&us[j]<.5?1:0),key=vi[j]+':'+(u>=1?1:0)
    if(!vertices.has(key)){
      vertices.set(key,p.length/3);p.push(...v[j].toArray())
      n.push(...rotate(new T.Vector3().fromArray(normals,vi[j]*3)).normalize().toArray())
      uv.push(u,(pos(vi[j]).y-min.y)/extent.y)
    }
    idx.push(vertices.get(key))
  }
 }
 console.log(visor?'visor':'shell',idx.length/3,'tri',p.length/3,'vertices')
 return pack(p,n,idx,uv)
}
console.log('helmet source bounds',min.toArray(),max.toArray(),'scale',scale)
const shell=helmetPart(false),visor=helmetPart(true)
// A real closed hand from the Carve 34-bone Drive animation. Bake the
// authored pose at 0.1 s, extract only glove triangles by hand-joint skin
// weights, align the grip bone to each actual wheel, smooth shared corners.
const raw=readFileSync(join(folder,'carve.glb')),gltf=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
let mesh;gltf.scene.traverse(n=>{if(n.isSkinnedMesh)mesh=n})
const mixer=new T.AnimationMixer(gltf.scene);mixer.clipAction(gltf.animations.find(a=>a.name==='Drive')).play();mixer.setTime(.1);gltf.scene.updateMatrixWorld(true);mesh.skeleton.update()
const bones=mesh.skeleton.bones,grip=bones.find(b=>b.name==='LeftGrip').getWorldPosition(new T.Vector3()),wrist=bones.find(b=>b.name==='LeftHand').getWorldPosition(new T.Vector3())
const geometry=mesh.geometry,geoPos=geometry.getAttribute('position'),skinIndex=geometry.getAttribute('skinIndex'),skinWeight=geometry.getAttribute('skinWeight'),colors=geometry.getAttribute('color'),face=geometry.index.array
const handWeights=new Set(['LeftHand','LeftFingers','LeftFingerTips','LeftThumb','LeftGrip'].map(name=>bones.findIndex(b=>b.name===name)))
function weight(i){let v=0;for(let j=0;j<4;j++)if(handWeights.has(skinIndex.array[i*4+j]))v+=skinWeight.array[i*4+j];return v}
let handPos=[],handIndex=[],handColor=[],weld=new Map()
for(let k=0;k<face.length;k+=3){
 const ids=Array.from(face.subarray(k,k+3)),ws=ids.map(weight)
 if(Math.min(...ws)<.30||ws.reduce((s,x)=>s+x,0)<2.18)continue
 for(const i of ids){
   const point=rotate(mesh.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(geoPos,i)).applyMatrix4(mesh.matrixWorld).sub(grip))
   // Tight, FIA-style racing glove scale; dimensions remain close to source.
   point.multiplyScalar(.87)
   const key=point.toArray().map(x=>Math.round(x*10000)).join(',')
   if(!weld.has(key)){
    weld.set(key,handPos.length/3);handPos.push(...point.toArray())
    const c=new T.Color().fromBufferAttribute(colors,i),l=.22*c.r+.7*c.g+.08*c.b
    // The donor suit trim is not copied. Dark fabric with subdued glove pad.
    const gray=Math.min(.72,.27+.48*Math.sqrt(Math.max(0,l)))
    handColor.push(gray,gray,gray)
   }
   handIndex.push(weld.get(key))
 }
}
// One Loop subdivision of the extracted closed hand smooths the donor's
// polygonal knuckles instead of replacing the fingers with primitives.
function subdivide(p,c,idx){
 const edges=new Map(),neighbors=Array.from({length:p.length/3},()=>new Set())
 const key=(a,b)=>a<b?a+':'+b:b+':'+a
 function edge(a,b,o){neighbors[a].add(b);neighbors[b].add(a);const k=key(a,b),entry=edges.get(k)??{a,b,opposite:[]};entry.opposite.push(o);edges.set(k,entry)}
 const faces=[]
 for(let i=0;i<idx.length;i+=3){const [a,b,d]=idx.slice(i,i+3);if(a===b||b===d||d===a)continue;faces.push([a,b,d]);edge(a,b,d);edge(b,d,a);edge(d,a,b)}
 const pp=[],cc=[],ii=[]
 const blend=(values,weights)=>[0,1,2].map(k=>weights.reduce((sum,[i,w])=>sum+values[i*3+k]*w,0))
 for(let i=0;i<p.length/3;i++){
  const ns=[...neighbors[i]],boundary=ns.filter(n=>edges.get(key(i,n)).opposite.length===1)
  let weights
  if(boundary.length===2)weights=[[i,.75],[boundary[0],.125],[boundary[1],.125]]
  else if(!ns.length||boundary.length)weights=[[i,1]]
  else {const beta=ns.length===3?3/16:3/(8*ns.length);weights=[[i,1-ns.length*beta],...ns.map(n=>[n,beta])]}
  pp.push(...blend(p,weights));cc.push(...blend(c,weights))
 }
 for(const entry of edges.values()){
   const {a,b,opposite}=entry,weights=opposite.length===2?[[a,.375],[b,.375],[opposite[0],.125],[opposite[1],.125]]:[[a,.5],[b,.5]]
   entry.i=pp.length/3;pp.push(...blend(p,weights));cc.push(...blend(c,weights))
 }
 for(const [a,b,d] of faces){const ab=edges.get(key(a,b)).i,bd=edges.get(key(b,d)).i,da=edges.get(key(d,a)).i;ii.push(a,ab,da,b,bd,ab,d,da,bd,ab,bd,da)}
 return [pp,cc,ii]
}
;[handPos,handColor,handIndex]=subdivide(handPos,handColor,handIndex)
const smooth=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(handPos,3)).setIndex(handIndex)
smooth.computeVertexNormals();smooth.computeBoundingBox()
const wristLocal=rotate(wrist.sub(grip)).multiplyScalar(.87).toArray()
console.log('glove',handIndex.length/3,'tri bounds',smooth.boundingBox.min.toArray(),smooth.boundingBox.max.toArray(),'wrist',wristLocal)
const hand=pack(handPos,smooth.attributes.normal.array,handIndex,undefined,handColor)
writeFileSync('src/racer-quality-data.ts','// Generated by tools/racer-quality.mjs; cropped Mint/Carve CC0 geometry, no logos.\nexport const qualityData='+JSON.stringify({shell,visor,hand,wristLocal})+' as const\n')
