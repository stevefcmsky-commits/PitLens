// Collision proxy for the pursuit. Each polygon covers the projection of
// one exterior component within a narrow, common height band. This avoids
// treating the entire F1 car (including the space between tyres and wings)
// as a single invisible rectangle. Positions are metres in car-local X/Z.
export type FootPoint=readonly [x:number,z:number]
export type FootPiece={points:readonly FootPoint[],low:number,high:number}
export interface Surface { intersects(other:Surface,pose:RelativePose):boolean }
export type Footprint={pieces:readonly FootPiece[],radius:number,surface?:Surface}
export type RelativePose={x:number,z:number,playerYaw:number,rivalYaw:number,playerRack?:number,rivalRack?:number,playerWing?:number,rivalWing?:number}

const cross=(a:FootPoint,b:FootPoint,c:FootPoint)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
export function hull(input:readonly FootPoint[]):FootPoint[]{
  const unique=new Map<string,FootPoint>()
  // Sub-millimetre deduplication, retaining the source vertex positions.
  for(const p of input)unique.set(Math.round(p[0]*2000)+':'+Math.round(p[1]*2000),p)
  const sorted=[...unique.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  if(sorted.length<3)return []
  const lower:FootPoint[]=[],upper:FootPoint[]=[]
  for(const p of sorted){
    while(lower.length>1&&cross(lower.at(-2)!,lower.at(-1)!,p)<=0)lower.pop()
    lower.push(p)
  }
  for(let i=sorted.length-1;i>=0;i--){
    const p=sorted[i]
    while(upper.length>1&&cross(upper.at(-2)!,upper.at(-1)!,p)<=0)upper.pop()
    upper.push(p)
  }
  const points=lower.slice(0,-1).concat(upper.slice(0,-1))
  return points.length>=3?points:[]
}
export function footprint(pieces:readonly FootPiece[]):Footprint{
  return {pieces:pieces.filter(p=>p.points.length>=3),radius:Math.max(0,...pieces.flatMap(p=>p.points.map(([x,z])=>Math.hypot(x,z))))}
}
// Fallback is for headless mission simulation. Browser runs use the packed
// vehicle's actual exterior proxy (including each of its four tyres).
export function basicFootprint(length:number,width=1.9):Footprint{
  const x=length/2,z=width/2
  return footprint([{points:[[-x,-z],[x,-z],[x,z],[-x,z]],low:0,high:1}])
}
type Placed=FootPiece&{left:number,right:number,near:number,far:number}
function place(p:FootPiece,x:number,z:number,yaw:number):Placed{
  const c=Math.cos(yaw),s=Math.sin(yaw)
  let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity
  const points=p.points.map(([u,v])=>{
    const a=x+c*u+s*v,b=z-s*u+c*v
    left=Math.min(left,a);right=Math.max(right,a);near=Math.min(near,b);far=Math.max(far,b)
    return [a,b] as FootPoint
  })
  return {...p,points,left,right,near,far}
}
const separated=(a:Placed,b:Placed)=>
  a.right<=b.left||b.right<=a.left||a.far<=b.near||b.far<=a.near||a.high<b.low||b.high<a.low
function axes(a:readonly FootPoint[],b:readonly FootPoint[]){
  for(let i=0;i<a.length;i++){
    const p=a[i],q=a[(i+1)%a.length],dx=q[1]-p[1],dz=p[0]-q[0]
    if(!dx&&!dz)continue
    let amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity
    for(const [x,z] of a){const d=x*dx+z*dz;amin=Math.min(amin,d);amax=Math.max(amax,d)}
    for(const [x,z] of b){const d=x*dx+z*dz;bmin=Math.min(bmin,d);bmax=Math.max(bmax,d)}
    if(amax<=bmin||bmax<=amin)return false
  }
  return true
}
export function overlaps(a:Footprint,b:Footprint,pose:RelativePose){
  if(Math.hypot(pose.x,pose.z)>a.radius+b.radius+.18)return false
  if(a.surface&&b.surface)return a.surface.intersects(b.surface,pose)
  const player=a.pieces.map(p=>place(p,0,0,pose.playerYaw)),rival=b.pieces.map(p=>place(p,pose.x,pose.z,pose.rivalYaw))
  for(const p of player)for(const q of rival)
    if(!separated(p,q)&&axes(p.points,q.points)&&axes(q.points,p.points))return true
  return false
}
// Advance to the touching pose rather than showing a previous, visibly
// separated frame. A fine sweep catches thin aero parts crossed in a step;
// broad-phase rejection avoids this work for cars well apart.
export function firstContact(a:Footprint,b:Footprint,start:RelativePose,end:RelativePose){
  const reach=a.radius+b.radius+(a.surface&&b.surface ? .18 : 0)
  if(Math.min(start.x,end.x)>reach||Math.max(start.x,end.x)<-reach||
    Math.min(start.z,end.z)>reach||Math.max(start.z,end.z)<-reach)return undefined
  const pose=(t:number):RelativePose=>({
    x:start.x+t*(end.x-start.x),z:start.z+t*(end.z-start.z),
    playerYaw:start.playerYaw+t*(end.playerYaw-start.playerYaw),
    rivalYaw:start.rivalYaw+t*(end.rivalYaw-start.rivalYaw),
    playerRack:(start.playerRack??0)+t*((end.playerRack??0)-(start.playerRack??0)),
    rivalRack:(start.rivalRack??0)+t*((end.rivalRack??0)-(start.rivalRack??0)),
    playerWing:(start.playerWing??0)+t*((end.playerWing??0)-(start.playerWing??0)),
    rivalWing:(start.rivalWing??0)+t*((end.rivalWing??0)-(start.rivalWing??0))
  })
  if(overlaps(a,b,start))return 0
  const motion=Math.hypot(end.x-start.x,end.z-start.z)+a.radius*Math.abs(end.playerYaw-start.playerYaw)+b.radius*Math.abs(end.rivalYaw-start.rivalYaw)
    +.16*(Math.abs((end.playerRack??0)-(start.playerRack??0))+Math.abs((end.rivalRack??0)-(start.rivalRack??0)))
    +.7*(Math.abs((end.playerWing??0)-(start.playerWing??0))+Math.abs((end.rivalWing??0)-(start.rivalWing??0)))
  const samples=Math.max(1,Math.min(32,Math.ceil(motion/(a.surface&&b.surface ? .025 : .07))))
  let low=0
  for(let i=1;i<=samples;i++){
    let high=i/samples
    if(!overlaps(a,b,pose(high))){low=high;continue}
    // The returned last clear fraction is < 0.04 mm from first overlap
    // for a typical 120 Hz integration step.
    for(let j=0;j<12;j++){
      const mid=(low+high)/2
      if(overlaps(a,b,pose(mid)))high=mid
      else low=mid
    }
    return low
  }
  return undefined
}
