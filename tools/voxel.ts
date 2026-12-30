import * as T from 'three'
import type {Car} from '../src/car'

// Cell centres are at (i+.5)*dx. Positive half-width, mirrored at z=0.
// Intersect triangles instead of filling their projected bounding boxes.
export function voxelise(car:Car,wing:number,scale=1){
  car.pose(0,wing)
  const nx=256*scale,ny=72*scale,nz=56*scale,n=nx*ny*nz
  const solid=new Uint8Array(n)
  const box=new T.Box3(),bounds=new T.Box3(),tri=new T.Triangle()
  const size=new T.Vector3(.96,.96,.96),center=new T.Vector3()
  car.root.traverseVisible(obj=>{
    if(!(obj instanceof T.Mesh)||obj.material.alphaTest>0||obj.material.transparent)return
    const g=obj.geometry as T.BufferGeometry,attr=g.getAttribute('position')
    const pts=Array.from({length:attr.count},(_,i)=>{
      const p=new T.Vector3().fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld)
      p.x+=4.96
      return p.multiplyScalar(25*scale)
    })
    const ids=g.index?.array
    for(let j=0;j<(ids?.length??pts.length);j+=3){
      const a=pts[ids?ids[j]:j],b=pts[ids?ids[j+1]:j+1],c=pts[ids?ids[j+2]:j+2]
      if(Math.max(a.z,b.z,c.z)<0)continue
      tri.set(a,b,c)
      bounds.set(a,a).expandByPoint(b).expandByPoint(c)
      for(let z=Math.max(0,Math.floor(bounds.min.z));z<=Math.min(nz-1,bounds.max.z);z++)
      for(let y=Math.max(0,Math.floor(bounds.min.y));y<=Math.min(ny-1,bounds.max.y);y++)
      for(let x=Math.max(0,Math.floor(bounds.min.x));x<=Math.min(nx-1,bounds.max.x);x++){
        const i=(z*ny+y)*nx+x
        if(solid[i])continue
        box.setFromCenterAndSize(center.set(x+.5,y+.5,z+.5),size)
        if(box.intersectsTriangle(tri))solid[i]=1
      }
    }
  })
  // Flood from the inlet so closed bodywork does not contain simulated air.
  const queue=new Int32Array(n)
  let tail=0
  const visit=(i:number)=>{if(solid[i]===0){solid[i]=2;queue[tail++]=i}}
  visit(0)
  for(let head=0;head<tail;head++){
    const i=queue[head],x=i%nx,y=Math.floor(i/nx)%ny
    if(x)visit(i-1)
    if(x<nx-1)visit(i+1)
    if(y)visit(i-nx)
    if(y<ny-1)visit(i+nx)
    if(i>=nx*ny)visit(i-nx*ny)
    if(i<n-nx*ny)visit(i+nx*ny)
  }
  return solid.map(v=>Number(v!==2))
}
