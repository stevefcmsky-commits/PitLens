import * as T from 'three'
import type {Car} from './car'
import {railDepth,railHeight,type Rail} from './barrier.ts'
import {footprint,hull,type FootPoint} from './pursuit-collision.ts'

// Body envelope for a tall continuous wall: use the lower exterior mesh
// bounds (wings, tyres, floor, chassis), not a centre-radius trigger.
export function carRailFootprint(car:Car){
  const points:FootPoint[]=[]
  for(const p of car.pieces){
    if(p.center.y-p.size.y/2>railHeight||p.center.y+p.size.y/2<0)continue
    if(['v6','turbo','electric','battery','gearbox'].includes(p.key))continue
    for(const x of [-1,1])for(const z of [-1,1])
      points.push([p.center.x+x*p.size.x/2,p.center.z+z*p.size.z/2])
  }
  return footprint([{points:hull(points),low:0,high:railHeight}])
}

// A solid concrete plinth plus three formed steel beams, back and end caps.
// The innermost lip is depth zero: the exact face used by the collision map.
export function guardrailGeometry(rails:readonly Rail[],origin:number){
  const pos:number[]=[],colors:number[]=[]
  const profile=[
    [0,0],[railDepth,0],[railDepth,.96],[railDepth-.035,railHeight],
    [.015,railHeight],[0,.95],[.052,.89],[0,.82],
    [0,.71],[.052,.65],[0,.58],[0,.47],[.052,.41],[0,.35],[0,0]
  ]
  const shades=[0x575d61,0x565f67,0x8c9aa5,0x9da9b1,0xb8c0c6,0x6b7b85,0xa4afb6,0xa4afb6,0x6b7b85,0xa4afb6,0xa4afb6,0x6b7b85,0xa4afb6,0x62686b]
  const face=(a:number[],b:number[],c:number[],d:number[],color:number)=>{
    const shade=new T.Color(color)
    for(const v of [a,b,c,a,c,d]){pos.push(...v);colors.push(shade.r,shade.g,shade.b)}
  }
  const jointCounts=new Map<string,number>()
  const endpoint=(x:number,z:number)=>Math.round(x*1000)+':'+Math.round(z*1000)
  for(const r of rails)for(const k of [endpoint(r.ax,r.az),endpoint(r.bx,r.bz)])jointCounts.set(k,(jointCounts.get(k)??0)+1)
  for(const rail of rails){
    const at=(end:number,depth:number,y:number)=>[
      (end?rail.bx:rail.ax)-origin+rail.nx*depth,y,
      (end?rail.bz:rail.az)+rail.nz*depth
    ]
    for(let j=1;j<profile.length;j++){
      const [d0,y0]=profile[j-1],[d1,y1]=profile[j]
      face(at(0,d0,y0),at(1,d0,y0),at(1,d1,y1),at(0,d1,y1),shades[j-1])
    }
    for(const end of [0,1])if(jointCounts.get(endpoint(end?rail.bx:rail.ax,end?rail.bz:rail.az))===1)
      face(at(end,0,0),at(end,railDepth,0),at(end,railDepth,railHeight),at(end,0,railHeight),0x79828a)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}
