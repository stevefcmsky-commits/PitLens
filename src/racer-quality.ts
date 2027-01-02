import {BufferGeometry,BufferAttribute,CatmullRomCurve3,Color,DataTexture,Mesh,MeshStandardMaterial,RepeatWrapping,RGBAFormat,Vector3} from 'three'
import {qualityData} from './racer-quality-data.ts'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function decode<T extends Float32Array|Uint16Array>(base64:string,type:{new(buffer:ArrayBuffer):T}):T{
 const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));return new type(bytes.buffer)
}
type Data={p:string,n:string,i:string,u?:string,c?:string}
function geometry(d:Data){
 const g=new BufferGeometry()
 g.setAttribute('position',new BufferAttribute(decode(d.p,Float32Array),3))
 g.setAttribute('normal',new BufferAttribute(decode(d.n,Float32Array),3))
 if(d.u)g.setAttribute('uv',new BufferAttribute(decode(d.u,Float32Array),2))
 if(d.c)g.setAttribute('color',new BufferAttribute(decode(d.c,Float32Array),3))
 g.setIndex(new BufferAttribute(decode(d.i,Uint16Array),1))
 g.computeBoundingSphere();return g
}
// Original permitted CC0 surface/solid geometry from Mint and Carve;
// source recorded in CREDITS, all shapes cropped, scaled and repainted.
// The donor helmet was extracted in two parts; weld the rendered surface
// together and use a projected optical mask, rather than polygon edges,
// for the continuous curved visor boundary.
export const helmetShell=mergeGeometries([geometry(qualityData.shell),geometry(qualityData.visor)])!
helmetShell.computeBoundingSphere()
export const gripMesh=geometry(qualityData.hand)
export const gripWrist=new Vector3(...qualityData.wristLocal as unknown as [number,number,number])

const rings=31,sides=24
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
function rad(t:number){
 // Shoulder, biceps, bent elbow, forearm and closely fitted wrist cuff.
 return t<.16?mix(.048,.055,smooth(t/.16)):
 t<.47?mix(.055,.039,smooth((t-.16)/.31)):
 t<.66?mix(.039,.042,smooth((t-.47)/.19)):mix(.042,.026,smooth((t-.66)/.34))
}
const weavePixels=new Uint8Array(64*64*4)
for(let y=0;y<64;y++)for(let x=0;x<64;x++){
 const i=(y*64+x)*4,v=Math.round(128+28*Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2)+11*Math.cos((x+y)*Math.PI/2))
 weavePixels.set([v,v,v,255],i)
}
const weave=new DataTexture(weavePixels,64,64,RGBAFormat);weave.wrapS=weave.wrapT=RepeatWrapping;weave.needsUpdate=true
export function sleeve(main:string,accent:string){
 const geometry=new BufferGeometry(),pos=new Float32Array(rings*sides*3),cols=new Float32Array(pos.length),uv=new Float32Array(rings*sides*2),idx:number[]=[]
 geometry.setAttribute('position',new BufferAttribute(pos,3))
 const body=new Color(main),trim=new Color(accent).lerp(body,.84),black=new Color('#17191c')
 for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
   const t=i/(rings-1),theta=j/sides*Math.PI*2,k=i*sides+j
   // Narrow curved shoulder strip & two restrained stitching lines.
   // Garment pattern follows the fabric, including creases at the elbow.
   const stripe=Math.abs(Math.atan2(Math.sin(theta-.65-.2*t),Math.cos(theta-.65-.2*t)))
   const edge=stripe<.12||Math.abs(stripe-.24)<.035
   const seam=j===0||j===sides/2
   const color=(edge?trim:body).clone()
   if(t>.88)color.lerp(black,smooth((t-.88)/.09)*.95)
   if(seam)color.lerp(black,.20)
   color.multiplyScalar(.9+.075*Math.cos(16*t+theta*2)*(Math.exp(-(((t-.48)*6)**2))+.3))
   color.toArray(cols,k*3);uv[k*2]=j/sides*2;uv[k*2+1]=t*5
   if(i){const prev=i*sides+((j+sides-1)%sides),a=prev-sides,b=k-sides;idx.push(a,b,k,a,k,prev)}
 }
 geometry.setAttribute('color',new BufferAttribute(cols,3));geometry.setAttribute('uv',new BufferAttribute(uv,2));geometry.setIndex(idx)
 const mat=new MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.96,metalness:0,bumpMap:weave,bumpScale:.0024})
 return new Mesh(geometry,mat)
}
export function poseSleeve(mesh:Mesh,shoulder:Vector3,elbow:Vector3,wrist:Vector3){
 const guide=new CatmullRomCurve3([
  shoulder,shoulder.clone().lerp(elbow,.52),elbow,elbow.clone().lerp(wrist,.54),wrist
 ],false,'catmullrom',.24)
 const attr=mesh.geometry.getAttribute('position')
 for(let i=0;i<rings;i++){
   const t=i/(rings-1),p=guide.getPoint(t),tangent=guide.getTangent(t).normalize()
   let across=new Vector3(0,1,0)
   if(Math.abs(tangent.dot(across))>.94)across.set(0,0,1)
   across.addScaledVector(tangent,-across.dot(tangent)).normalize()
   const depth=new Vector3().crossVectors(tangent,across).normalize()
   for(let j=0;j<sides;j++){
     const a=j/sides*Math.PI*2
     // Fold geometry is concentrated where fireproof fabric bunches.
     const fold=(.0012+.0032*Math.exp(-(((t-.47)*9)**2))+.0017*Math.exp(-(((t-.87)*12)**2)))*
       (Math.sin(62*t+2*Math.sin(a))+Math.sin(89*t-1.8*Math.cos(a))*.45)
     const rho=rad(t)+fold
     const q=p.clone().addScaledVector(across,Math.cos(a)*rho*.90)
        .addScaledVector(depth,Math.sin(a)*rho*(1+.08*Math.cos(a+3*t)))
     attr.setXYZ(i*sides+j,q.x,q.y,q.z)
   }
 }
 attr.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere()
}

