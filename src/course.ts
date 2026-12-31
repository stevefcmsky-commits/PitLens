// Endless courses extend along -X. Each sector meets its neighbours at z = 0
// with zero heading. Rebuilding one in reverse order gives the same route.
export const sectorSize=480
export const profiles=['circuit','mixed','fast','technical','sprint','pad'] as const
export type Profile=typeof profiles[number]
export type CoursePoint={x:number,z:number,heading:number,at:number,curve:number}
export type Route={profile:Profile,seed:number}

function randomStream(seed:number,index:number){
  let n=seed^Math.imul(index+1,0x9e3779b9)
  return ()=>{
    n=(n+0x6d2b79f5)|0
    let x=Math.imul(n^(n>>>15),n|1)
    x^=x+Math.imul(x^(x>>>7),x|61)
    return ((x^(x>>>14))>>>0)/4294967296
  }
}

export function sector(route:Route,index:number){
  const random=randomStream(route.seed,index)
  const fast=route.profile==='fast',technical=route.profile==='technical'
  const start=-index*sectorSize
  let x=start,z=0,heading=0,at=0
  const points:CoursePoint[]=[]
  function section(distance:number,curve=0){
    if(distance<1e-6)return
    // Tessellate arcs by both chord length and turn angle.
    const steps=Math.ceil(Math.max(distance/5,Math.abs(distance*curve)*24))
    const h=distance/steps
    for(let i=0;i<steps;i++){
      points.push({x,z,heading,at,curve})
      const turn=curve*h,mid=heading+turn*.5
      const chord=curve?2*Math.sin(turn*.5)/curve:h
      x-=Math.cos(mid)*chord
      z+=Math.sin(mid)*chord
      heading+=turn;at+=h
    }
  }
  // Two straight sectors before the first braking zone. Farther down
  // the route, vary the gaps between straights with the route seed.
  if(route.profile==='sprint'&&(index===0||index===1||index>2&&index%4<2&&random()<.76)){
    section(sectorSize)
    points.push({x:start-sectorSize,z:0,heading:0,at,curve:0})
    return points
  }
  // Vary the lead-in and exit, apex radius and connecting straights. The
  // opposing arcs cancel their lateral offsets. No U-turns across old asphalt.
  // Some sectors instead use a chain of staggered gates. Two tangent
  // arcs joined by a straight connect any two successive gates.
  if(index!==0&&random()<(technical?.58:.45)){
    const sign=random()<.5?-1:1
    const bend=fast?37:technical?85:64
    const a=sign*bend*(.35+.65*random())
    const b=-sign*bend*(.3+.7*random())
    const gates=fast||random()<.28?[a,0]:[a,b,0]
    for(const lateral of gates){
      const span=sectorSize/gates.length
      const lead=6+random()*18,tail=7+random()*17
      const run=span-lead-tail,rise=Math.abs(lateral-z)
      const factor=(fast?.72:.42)+random()*.19
      const line=Math.hypot(run,rise)*Math.sqrt(1-factor)
      const angle=2*Math.atan(rise/(run+line))
      const radius=factor*(run*run+rise*rise)/(4*rise)
      const curvature=Math.sign(lateral-z)/radius
      section(lead)
      section(angle*radius,curvature)
      section(line)
      section(angle*radius,-curvature)
      section(tail)
    }
    points.push({x:start-sectorSize,z:0,heading:0,at,curve:0})
    return points
  }
  const double=index!==0&&random()<(technical?.77:fast?.09:.39)
  const count=double?2:1
  for(let i=0;i<count;i++){
    const length=sectorSize/count
    const tight=!fast&&random()<(technical?.62:.24)
    const sign=random()<.5?-1:1
    const angle=sign*(tight?1.32+.185*random():fast?.18+.34*random():.38+.7*random())
    const r=tight?23+random()*18:(fast?120:54)+random()*(fast?170:92)
    const pivot=r*(.64+random()*.71)
    const link=(tight?32:6)+random()*(double?25:77)
    const turnLength=2*((r+pivot)*Math.sin(Math.abs(angle))+link*Math.cos(angle))
    const scale=Math.min(1,(length-(index===0?163:43))/turnLength)
    const spare=length-scale*turnLength
    const lead=index===0?125+(spare-147)*random()*.63:16+(spare-32)*random()
    section(lead)
    section(Math.abs(angle)*r*scale,sign/(r*scale))
    section(link*scale)
    section(2*Math.abs(angle)*pivot*scale,-sign/(pivot*scale))
    section(link*scale)
    section(Math.abs(angle)*r*scale,sign/(r*scale))
    section(spare-lead)
  }
  points.push({x:start-sectorSize,z:0,heading:0,at,curve:0})
  return points
}

// One closed ribbon, including the timing line at (0,0). Round each vertex
// with a tangent circular fillet. The start and finish share a long straight.
export function circuit(seed:number){
  const rand=randomStream(seed,11),flip=rand()<.5?-1:1
  const sx=.93+.32*rand(),sz=.93+.27*rand()
  const layout=[
    [0,0],[360+rand()*100,0],[510,156],[405,300],
    [235+rand()*65,195+rand()*66],[132,365],[305,470],
    [221,595],[-125,594],[-273,460],[-72,300],
    [-221,160+rand()*61],[-405,230],[-496,86],[-350,0]
  ].map(([x,z])=>({u:x*sx,v:z*sz*flip}))
  const points:CoursePoint[]=[]
  let u=0,v=0,heading=0,at=0
  const add=(length:number,curve=0)=>{
    const n=Math.ceil(Math.max(length/5,Math.abs(length*curve)*30)),h=length/n
    for(let i=0;i<n;i++){
      points.push({x:-u,z:v,heading,curve,at})
      const turn=curve*h,dist=curve?2*Math.sin(turn/2)/curve:h
      u+=dist*Math.cos(heading+turn/2);v+=dist*Math.sin(heading+turn/2)
      at+=h;heading+=turn
    }
  }
  for(let i=1;i<layout.length;i++){
    const a=layout[i-1],b=layout[i],c=layout[(i+1)%layout.length]
    const yaw=Math.atan2(c.v-b.v,c.u-b.u)-heading
    const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    const trim=Math.min(Math.hypot(b.u-a.u,b.v-a.v),Math.hypot(c.u-b.u,c.v-b.v))*(.26+.21*rand())
    const radius=trim/Math.tan(Math.abs(angle)/2)
    add(Math.hypot(b.u-u,b.v-v)-trim)
    add(radius*Math.abs(angle),Math.sign(angle)/radius)
  }
  add(Math.hypot(u,v))
  points.push({x:0,z:0,heading,at,curve:0})
  return points
}

export function circuitFit(points:CoursePoint[],w:number,h:number){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const p of points){
    x0=Math.min(x0,p.x);x1=Math.max(x1,p.x)
    z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)
  }
  return {x:(x1+x0)/2,z:(z1+z0)/2,k:Math.min(w/(x1-x0),h/(z1-z0))}
}

export class Course {
  readonly route:Route
  points:CoursePoint[]=[]
  private index=Infinity
  private bins=new Map<number,number[]>()
  lap=0
  private cell(x:number,z:number){return Math.floor(x/32)*2048+Math.floor(z/32)}
  constructor(route:Route){
    this.route=route
    if(route.profile==='circuit'){
      this.points=circuit(route.seed)
      this.lap=this.points.at(-1)!.at
      // The tyres ask for the closest chord four times per physics step.
      // Index a 7 m margin, so even contacts on a bin edge are retained.
      this.points.slice(0,-1).forEach((a,i)=>{
        const b=this.points[i+1]
        for(let x=Math.floor((Math.min(a.x,b.x)-7)/32);x<=Math.floor((Math.max(a.x,b.x)+7)/32);x++)
          for(let z=Math.floor((Math.min(a.z,b.z)-7)/32);z<=Math.floor((Math.max(a.z,b.z)+7)/32);z++){
            const key=x*2048+z
            if(!this.bins.has(key))this.bins.set(key,[])
            this.bins.get(key)!.push(i)
          }
      })
    }else this.update(0)
  }
  update(x:number){
    if(this.lap)return false
    const index=Math.floor(-x/sectorSize+.5)
    if(index===this.index)return false
    this.index=index
    // Keep at least 1200 m ahead and behind, including at a window swap.
    const points:CoursePoint[]=[]
    for(let i=index-3;i<index+3;i++){
      const offset=points.pop()?.at??0
      for(const p of sector(this.route,i)){
        p.at+=offset
        points.push(p)
      }
    }
    this.points=points
    return true
  }
  // The course is strictly monotone along -X. Binary search reduces the
  // contact lookup to nearby chords, even halfway round a hairpin.
  private start(x:number){
    const points=this.points
    let lo=0,hi=points.length-1
    while(lo<hi){
      const i=(lo+hi)>>1
      if(points[i].x>x)lo=i+1
      else hi=i
    }
    return Math.max(0,lo-1)
  }
  nearest(x:number,z:number,range=Infinity){
    const points=this.points
    let d2=range*range,best=0,t=0
    const local=this.lap&&range<=7?this.bins.get(this.cell(x,z))??[]:undefined
    for(let j=this.lap?0:this.start(x+range);j<(local?.length??points.length-1);j++){
      const i=local?.[j]??j
      if(!this.lap&&points[i].x<x-range)break
      const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z
      const u=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
      const d=(x-a.x-u*dx)**2+(z-a.z-u*dz)**2
      if(d<d2){d2=d;best=i;t=u}
    }
    return {index:best,t,distance:Math.sqrt(d2)}
  }
  width(x:number,z:number){
    if(Math.abs(x+this.index*sectorSize)>sectorSize*3-12)this.update(x)
    return this.nearest(x,z,7).distance
  }
  locate(x:number,z:number){
    this.update(x)
    const {index,t,distance}=this.nearest(x,z)
    const a=this.points[index],b=this.points[index+1]
    const at=a.at+t*(b.at-a.at)
    const next=this.points.find((p,i)=>i>=index&&p.curve!==0)??(this.lap?this.points.find(p=>p.curve!==0):undefined)
    return {x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),heading:a.heading+t*(b.heading-a.heading),
      distance,at,index,turn:next?.curve??0,ahead:next?Math.max(0,next.at-at+(next.at<at&&next!==a?this.lap:0)):Infinity}
  }
}

// Accumulate signed arc length. A backwards crossing only repays distance
// on the next pass, and a recovery or a skipped section cannot set a best.
export class LapTimer{
  number=1
  elapsed=0
  best=0
  last=0
  valid=true
  progress=0
  private previous=0
  private started=false
  readonly length:number
  constructor(length:number){this.length=length}
  get sector(){return Math.max(1,Math.min(3,1+Math.floor(this.progress*3/this.length)))}
  recover(at:number){
    this.previous=this.progress=at
    this.valid=false
  }
  step(at:number,off:number,dt:number,moving=true){
    if(!this.started&&!moving)return
    this.started=true
    let delta=at-this.previous
    this.previous=at
    if(delta<-this.length/2)delta+=this.length
    if(delta>this.length/2)delta-=this.length
    if(off>7||Math.abs(delta)>Math.max(14,dt*135))this.valid=false
    this.progress+=delta;this.elapsed+=dt
    if(this.progress<this.length-1e-6)return false
    const remainder=delta>0?dt*Math.max(0,this.progress-this.length)/delta:0
    this.last=this.valid?this.elapsed-remainder:0
    if(this.last&&(!this.best||this.last<this.best))this.best=this.last
    this.progress-=this.length;this.number++;this.elapsed=remainder;this.valid=true
    return true
  }
}
