// The course extends along -X. Each sector meets its neighbours at z = 0
// with zero heading. Rebuilding one in reverse order gives the same route.
export const sectorSize=480
export const profiles=['mixed','fast','technical','sprint','pad'] as const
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

export class Course {
  readonly route:Route
  points:CoursePoint[]=[]
  private index=Infinity
  constructor(route:Route){
    this.route=route
    this.update(0)
  }
  update(x:number){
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
    for(let i=this.start(x+range);i<points.length-1&&points[i].x>=x-range;i++){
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
    const next=this.points.find((p,i)=>i>=index&&p.curve!==0)
    return {x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),heading:a.heading+t*(b.heading-a.heading),
      distance,at,index,turn:next?.curve??0,ahead:next?Math.max(0,next.at-at):Infinity}
  }
}
