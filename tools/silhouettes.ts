import * as T from 'three'
import type {Car} from '../src/car'
import {nx,ny,step,left,bands} from '../src/potential'

// Orthographic silhouettes of three longitudinal bands. Draw the triangles
// with consistent winding so intersecting surfaces cannot cancel each other.
export function silhouettes(car:Car,aero:number){
  car.pose(0,aero)
  const layers=bands.map(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=nx;canvas.height=ny
    return canvas.getContext('2d',{willReadFrequently:true})!
  })
  const p=new T.Vector3()
  car.root.traverseVisible(obj=>{
    if(!(obj instanceof T.Mesh)||obj.material.alphaTest>0||obj.material.transparent)return
    const g=obj.geometry as T.BufferGeometry,position=g.getAttribute('position'),indices=g.index
    const xs=[],ys=[],zs=[]
    for(let j=0;j<position.count;j++){
      p.fromBufferAttribute(position,j).applyMatrix4(obj.matrixWorld)
      xs.push((p.x-left)/step);ys.push(p.y/step);zs.push(p.z)
    }
    // Some display wings are sheets with no thickness. Give those edges
    // sub-cell coverage so an edge-on flap survives rasterisation.
    const sheet=obj.name.startsWith('rear-wing')||obj.parent?.name.startsWith('rear-wing')
    function flush(ctx:CanvasRenderingContext2D){
      ctx.fill()
      if(sheet){ctx.lineWidth=.6;ctx.lineJoin='round';ctx.stroke()}
      ctx.beginPath()
    }
    for(const ctx of layers)ctx.beginPath()
    for(let j=0;j<(indices?.count??position.count);j+=3){
      const a=indices?indices.getX(j):j
      let b=indices?indices.getX(j+1):j+1,c=indices?indices.getX(j+2):j+2
      const zmin=Math.min(zs[a],zs[b],zs[c]),zmax=Math.max(zs[a],zs[b],zs[c])
      if(zmax<0)continue
      if((xs[b]-xs[a])*(ys[c]-ys[a])<(ys[b]-ys[a])*(xs[c]-xs[a]))[b,c]=[c,b]
      for(let k=0;k<3;k++)if(zmax>=bands[k][0]&&zmin<bands[k][1]){
        const ctx=layers[k]
        ctx.moveTo(xs[a],ys[a]);ctx.lineTo(xs[b],ys[b]);ctx.lineTo(xs[c],ys[c]);ctx.closePath()
      }
      if(j%3000===2997)for(const ctx of layers)flush(ctx)
    }
    for(const ctx of layers)flush(ctx)
  })
  return layers.map(ctx=>{
    const pixels=ctx.getImageData(0,0,nx,ny).data
    return Uint8Array.from({length:nx*ny},(_,i)=>Number(pixels[4*i+3]>82))
  })
}
