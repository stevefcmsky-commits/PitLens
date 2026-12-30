import {width,height,depth} from './grid.ts'

export type Point=[number,number,number]
export type VectorField=(x:number,y:number,z:number,out:Point)=>void
// The stored half-domain has 8 cm cells centred 4 cm inside the boundaries.
// Mirror lateral velocity at the centreline and avoid interpolating past it.
export function fieldSampler(raw:Uint8Array):VectorField{
  const slice=width*height
  return (x,y,z,out)=>{
    const a=Math.min(width-1.00001,Math.max(0,(x+4.96)/.08-.5))
    const b=Math.min(height-1.00001,Math.max(0,y/.08-.5))
    const c=Math.min(depth-1.00001,Math.max(0,Math.abs(z)/.08-.5))
    const l=a|0,m=b|0,n=c|0,u=a-l,v=b-m,w=c-n
    const p=4*(l+m*width+n*slice)
    let vx=0,vy=0,vz=0
    for(let k=0;k<2;k++)for(let j=0;j<2;j++){
      const base=p+4*(k*slice+j*width)
      const wt=(k?w:1-w)*(j?v:1-v)
      vx+=wt*(raw[base]*(1-u)+raw[base+4]*u)
      vy+=wt*(raw[base+1]*(1-u)+raw[base+5]*u)
      vz+=wt*(raw[base+2]*(1-u)+raw[base+6]*u)
    }
    out[0]=(vx-128)/80
    out[1]=(vy-128)/80
    out[2]=(vz-128)/80*Math.max(-1,Math.min(1,z/.04))
  }
}
// Step along a steady field using inlet distance as the time coordinate.
// Stalled traces fade where they stop instead of tunnelling through solids.
export function trace(field:VectorField,start:Point,end:number,step=.065){
  let [x,y,z]=start
  const points:Point[]=[]
  const v:Point=[0,0,0]
  const limit=Math.ceil((end-x)*2.25/step)
  for(let i=0;i<limit&&x<end&&y>.001&&y<3.4&&Math.abs(z)<3.3;i++){
    points.push([x,y,z])
    field(x,y,z,v)
    field(x+v[0]*step*.5,y+v[1]*step*.5,z+v[2]*step*.5,v)
    if(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]<.0016)break
    x+=v[0]*step;y+=v[1]*step;z+=v[2]*step
  }
  return points
}
