import {roadside,type CoursePoint} from './course.ts'
import {basicFootprint,footprint,firstContact,overlaps,type Footprint,type RelativePose} from './pursuit-collision.ts'

export const railReach=13,railDepth=.34,railHeight=1.02
export const pursuitRailCenter=7.1,pursuitRailDepth=.12,pursuitRailInner=pursuitRailCenter-pursuitRailDepth/2
export type Pose={x:number,z:number,heading:number}
export type Rail={ax:number,az:number,bx:number,bz:number,nx:number,nz:number,x:number,z:number,shape:Footprint}
export type RailImpact={fraction:number,nx:number,nz:number}
const cache=new WeakMap<readonly CoursePoint[],{rails:Rail[],cells:Map<string,Rail[]>}>()
const size=16
function key(x:number,z:number){return x+':'+z}

function railIndex(points:readonly CoursePoint[]){
  const saved=cache.get(points)
  if(saved)return saved
  const rails:Rail[]=[],cells=new Map<string,Rail[]>()
  for(let i=1;i<points.length;i++)for(const side of [-1,1]){
    // A very tight inner radius cannot accommodate a 13 m offset.
    // Where the runoff is open there is intentionally no invisible wall.
    const a=points[i-1],b=points[i]
    if(a.curve*side*railReach>.75)continue
    const p=roadside(a,side*railReach),q=roadside(b,side*railReach)
    const dx=q.x-p.x,dz=q.z-p.z,length=Math.hypot(dx,dz)
    if(length<.01)continue
    const nx=side*dz/length,nz=-side*dx/length
    const x=(p.x+q.x)/2+railDepth*nx/2,z=(p.z+q.z)/2+railDepth*nz/2
    const shape=footprint([{points:[[p.x-x,p.z-z],[q.x-x,q.z-z],[q.x+nx*railDepth-x,q.z+nz*railDepth-z],[p.x+nx*railDepth-x,p.z+nz*railDepth-z]],low:0,high:railHeight}])
    const rail={ax:p.x,az:p.z,bx:q.x,bz:q.z,nx,nz,x,z,shape}
    rails.push(rail)
    for(let ix=Math.floor((Math.min(p.x,q.x)-railDepth)/size);ix<=Math.floor((Math.max(p.x,q.x)+railDepth)/size);ix++)
      for(let iz=Math.floor((Math.min(p.z,q.z)-railDepth)/size);iz<=Math.floor((Math.max(p.z,q.z)+railDepth)/size);iz++){
        const k=key(ix,iz),list=cells.get(k)??[]
        list.push(rail);cells.set(k,list)
      }
  }
  const result={rails,cells};cache.set(points,result);return result
}
export const courseRails=(points:readonly CoursePoint[])=>railIndex(points).rails
export const defaultBarrierShape=(base:number)=>basicFootprint(base+2.1,1.94)
export function sweptRail(points:readonly CoursePoint[],shape:Footprint,start:Pose,end:Pose):RailImpact|undefined{
  const {cells}=railIndex(points),near=new Set<Rail>(),r=shape.radius+.02
  for(let ix=Math.floor((Math.min(start.x,end.x)-r)/size);ix<=Math.floor((Math.max(start.x,end.x)+r)/size);ix++)
    for(let iz=Math.floor((Math.min(start.z,end.z)-r)/size);iz<=Math.floor((Math.max(start.z,end.z)+r)/size);iz++)
      for(const rail of cells.get(key(ix,iz))??[])near.add(rail)
  let hit:RailImpact|undefined
  const turn=Math.atan2(Math.sin(end.heading-start.heading),Math.cos(end.heading-start.heading))
  for(const rail of near){
    const a:RelativePose={x:rail.x-start.x,z:rail.z-start.z,playerYaw:start.heading,rivalYaw:0}
    const b:RelativePose={x:rail.x-end.x,z:rail.z-end.z,playerYaw:start.heading+turn,rivalYaw:0}
    let direction=(start.x-rail.x)*rail.nx+(start.z-rail.z)*rail.nz<0?1:-1
    const nx=rail.nx*direction,nz=rail.nz*direction
    // If a prior contact already met the face, permit motion back out.
    if(overlaps(shape,rail.shape,a)&&!overlaps(shape,rail.shape,b))continue
    const fraction=firstContact(shape,rail.shape,a,b)
    if(fraction!==undefined&&(!hit||fraction<hit.fraction))hit={fraction,nx,nz}
  }
  return hit
}

function lateralReach(shape:Footprint,z:number,yaw:number){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  let reach=0
  for(const p of shape.pieces)if(p.low<=railHeight&&p.high>=0)
    for(const [x,y] of p.points)reach=Math.max(reach,Math.abs(z-s*x+c*y))
  return reach
}
// Exact lateral outer envelope, not the centre of the car. The earlier
// 4.15 m threshold ended the chase while there was still visible runoff.
export function pursuitRailContact(shape:Footprint,z0:number,yaw0:number,z1:number,yaw1:number){
  const reach=(t:number)=>lateralReach(shape,z0+(z1-z0)*t,yaw0+(yaw1-yaw0)*t)
  if(reach(0)>=pursuitRailInner)return 0
  if(reach(1)<pursuitRailInner)return undefined
  let low=0,high=1
  for(let i=0;i<16;i++){const mid=(low+high)/2;if(reach(mid)>=pursuitRailInner)high=mid;else low=mid}
  return low
}
