import type {CoursePoint} from './course.ts'

export type TrackVertex={x:number,z:number,r:number}
export type TrackDesign={version:1,name:string,vertices:TrackVertex[]}
export type TrackIssue='format'|'vertex-count'|'short-edge'|'u-turn'|'radius'|'straight'|'length'|'intersection'|'clearance'|'closure'
export type TrackGeometry={points:CoursePoint[],length:number,straight:number,longest:number,radius:number,turns:number,origin:{x:number,z:number},direction:{x:number,z:number}}
export type TrackResult={ok:true,geometry:TrackGeometry}|{ok:false,issue:TrackIssue,index?:number}
export const trackLimits={minVertices:4,maxVertices:24,minRadius:39,maxRadius:300,minEdge:55,minStraight:100,minLength:800,maxLength:12000,coordinate:5000,clearance:36}
export const starterTrack=():TrackDesign=>({version:1,name:'APEXFORM GP',vertices:[
  {x:-560,z:-390,r:105},{x:560,z:-390,r:105},{x:760,z:-130,r:100},{x:620,z:300,r:105},
  {x:210,z:490,r:90},{x:-80,z:300,r:80},{x:-480,z:490,r:90},{x:-800,z:160,r:110}
]})
const length=(x:number,z:number)=>Math.hypot(x,z)
const distance=(a:{x:number,z:number},b:{x:number,z:number})=>length(b.x-a.x,b.z-a.z)
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
export function parseTrack(raw:unknown):TrackDesign|undefined{
  if(typeof raw!=='object'||!raw)return
  const d=raw as Partial<TrackDesign>
  if(d.version!==1||typeof d.name!=='string'||d.name.length<1||d.name.length>64||!Array.isArray(d.vertices)||d.vertices.length<trackLimits.minVertices||d.vertices.length>trackLimits.maxVertices)return
  const vertices:TrackVertex[]=[]
  for(const v of d.vertices){
    if(!v||typeof v!=='object'||!Number.isFinite(v.x)||!Number.isFinite(v.z)||!Number.isFinite(v.r)||
      Math.abs(v.x)>trackLimits.coordinate||Math.abs(v.z)>trackLimits.coordinate||v.r<trackLimits.minRadius||v.r>trackLimits.maxRadius)return
    vertices.push({x:Math.round(v.x*10)/10,z:Math.round(v.z*10)/10,r:Math.round(v.r*10)/10})
  }
  return {version:1,name:d.name,vertices}
}
export function readTrack(text:string){
  if(text.length>12000)return
  try{return parseTrack(JSON.parse(text))}catch{return}
}
export function compileTrack(design:TrackDesign):TrackResult{
  const valid=parseTrack(design)
  if(!valid)return {ok:false,issue:'format'}
  const vs=valid.vertices,n=vs.length
  const dirs=vs.map((a,i)=>{
    const b=vs[(i+1)%n],d=distance(a,b)
    return {x:(b.x-a.x)/d,z:(b.z-a.z)/d,d}
  })
  const bends=vs.map((v,i)=>{
    const a=dirs[(i+n-1)%n],b=dirs[i]
    // Heading in the canonical driving coordinates rotates towards +Z.
    const angle=wrap(Math.atan2(b.z,b.x)-Math.atan2(a.z,a.x))
    const trim=v.r*Math.tan(Math.abs(angle)/2)
    return {angle,trim,entry:{x:v.x-a.x*trim,z:v.z-a.z*trim},exit:{x:v.x+b.x*trim,z:v.z+b.z*trim}}
  })
  for(let i=0;i<n;i++){
    const d=dirs[i],a=bends[i],b=bends[(i+1)%n]
    if(d.d<trackLimits.minEdge)return {ok:false,issue:'short-edge',index:i}
    if(Math.abs(a.angle)>Math.PI*.93)return {ok:false,issue:'u-turn',index:i}
    if(d.d-a.trim-b.trim<12)return {ok:false,issue:'radius',index:i}
  }
  const straight=dirs[0].d-bends[0].trim-bends[1].trim
  if(straight<trackLimits.minStraight)return {ok:false,issue:'straight',index:0}
  const origin={x:(bends[0].exit.x+bends[1].entry.x)/2,z:(bends[0].exit.z+bends[1].entry.z)/2}
  const direction={x:dirs[0].x,z:dirs[0].z}
  // First straight is split about the timing line. Canonical origin and heading
  // are exactly those used by Practice, Road's timing gantry, and DrivePath.reset.
  let x=0,z=0,heading=0,at=0,turns=0,min=Infinity,longest=straight
  const points:CoursePoint[]=[]
  const add=(d:number,k=0)=>{
    if(d<1e-8)return
    const count=Math.ceil(Math.max(d/5,Math.abs(d*k)*30)),h=d/count
    for(let j=0;j<count;j++){
      points.push({x,z,at,heading,curve:k})
      const turn=h*k,step=k?2*Math.sin(turn/2)/k:h
      x-=step*Math.cos(heading+turn/2);z+=step*Math.sin(heading+turn/2)
      heading+=turn;at+=h
    }
  }
  for(let i=1;i<=n;i++){
    const j=i%n,last=(j+n-1)%n,bend=bends[j]
    const run=dirs[last].d-bends[last].trim-bend.trim
    add(i===1?straight/2:run)
    longest=Math.max(longest,run)
    if(Math.abs(bend.angle)>1e-7){
      const r=vs[j].r
      add(r*Math.abs(bend.angle),Math.sign(bend.angle)/r)
      turns++;min=Math.min(min,r)
    }
  }
  add(straight/2)
  if(Math.hypot(x,z)>1e-6||Math.abs(Math.abs(heading)-2*Math.PI)>1e-7)return {ok:false,issue:'closure'}
  if(at<trackLimits.minLength||at>trackLimits.maxLength)return {ok:false,issue:'length'}
  points.push({x:0,z:0,at,heading,curve:0})
  // Straight control points can divide a single continuous straight. Measure
  // it from the sampled line, including the wrap across the timing line.
  let run=0,first=0,seenBend=false
  longest=0
  for(let i=0;i+1<points.length;i++){
    if(points[i].curve===0)run+=points[i+1].at-points[i].at
    else if(run){if(!seenBend){first=run;seenBend=true};longest=Math.max(longest,run);run=0}
  }
  longest=Math.max(longest,first+run)
  const issue=trackClearance(points)
  if(issue)return {ok:false,issue}
  return {ok:true,geometry:{points,length:at,straight,longest,radius:min,turns,origin,direction}}
}
// Detect actual chord intersections, then ensure nonlocal sections have
// room for both physical rails. Use a spatial index instead of O(N²) during drag.
const sq=(n:number)=>n*n
type P={x:number,z:number}
function pointSegment(p:P,a:P,b:P){
  const dx=b.x-a.x,dz=b.z-a.z,v=sq(dx)+sq(dz),t=v?Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/v)):0
  return sq(p.x-a.x-t*dx)+sq(p.z-a.z-t*dz)
}
function cross(a:P,b:P,c:P){return (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)}
function segmentDistance(a:P,b:P,c:P,d:P){
  const s=cross(a,b,c),t=cross(a,b,d),u=cross(c,d,a),v=cross(c,d,b)
  if(s*t<0&&u*v<0)return 0
  return Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b))
}
function trackClearance(points:CoursePoint[]):TrackIssue|undefined{
  const cells=new Map<string,number[]>(),size=48,n=points.length-1,lap=points[n].at
  const distance=trackLimits.clearance
  for(let i=0;i<n;i++){
    const a=points[i],b=points[i+1]
    const near=new Set<number>()
    // There is also a grandstand/pit structure near the timing line. Require
    // extra room there to avoid nearby asphalt passing through the structure.
    const startNear=a.at<235||lap-a.at<235
    const reach=startNear?58:distance
    for(let u=Math.floor((Math.min(a.x,b.x)-58)/size);u<=Math.floor((Math.max(a.x,b.x)+58)/size);u++)
      for(let v=Math.floor((Math.min(a.z,b.z)-58)/size);v<=Math.floor((Math.max(a.z,b.z)+58)/size);v++)
        for(const j of cells.get(u+':'+v)??[])near.add(j)
    for(const j of near){
      if(i-j<=1||(j===0&&i===n-1))continue
      const c=points[j],d=points[j+1]
      const delta=segmentDistance(a,b,c,d)
      if(delta<1e-10)return 'intersection'
      const apart=Math.min(a.at-d.at,lap-b.at+c.at)
      const margin=(c.at<235||lap-c.at<235)?58:reach
      if(apart>115&&delta<sq(margin))return 'clearance'
    }
    for(let u=Math.floor(Math.min(a.x,b.x)/size);u<=Math.floor(Math.max(a.x,b.x)/size);u++)
      for(let v=Math.floor(Math.min(a.z,b.z)/size);v<=Math.floor(Math.max(a.z,b.z)/size);v++){
        const key=u+':'+v,list=cells.get(key)??[];list.push(i);cells.set(key,list)
      }
  }
}
export function fromTrackWorld(g:TrackGeometry,p:{x:number,z:number}){
  const d=g.direction,o=g.origin
  return {x:o.x-d.x*p.x-d.z*p.z,z:o.z-d.z*p.x+d.x*p.z}
}
export function trackSeed(d:TrackDesign){
  let hash=2166136261
  for(const c of JSON.stringify(d.vertices))hash=Math.imul(hash^c.charCodeAt(0),16777619)
  return 10000+(hash>>>0)%90000
}
