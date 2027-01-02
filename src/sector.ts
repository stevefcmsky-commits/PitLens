import {Course,sector,type Route} from './course.ts'
import {load,mass,type Setup} from './handling.ts'
import {clamp} from './contact.ts'

// A one-dimensional racing-line exercise. Use a backwards pass for braking
// targets and a forwards pass for the reference run. All speeds here are m/s.
function forces(v:number,setup:Setup,rough:boolean){
  const p=load(v*3.6,setup)
  const clearance=27+setup.ride-p.compression
  const strike=clamp((7-clearance)/9)
  const roughness=rough?.105:.028
  const suspension=1-roughness*((setup.stiff-92)/52)**2
  const balance=clamp(1-.012*Math.abs(p.balance-43.5),.77,1)
  const grip=1.64*(9.81+p.down*(1-.52*strike)/mass)*suspension*balance
  const drag=(p.drag+120+600*strike)/mass
  return {grip,drag,drive:Math.min(grip*.85,550000/(mass*Math.max(10,v))),strike}
}

export type SetupTrack='technical'|'fast'|'sprint'

export class Sector {
  readonly route:Route
  readonly setup:Setup
  readonly line:ReturnType<typeof sector>
  readonly distance:number
  readonly speed:number[]=[]
  readonly reference:number[]=[0]
  readonly limit:number[]=[]
  private rough:boolean
  constructor(setup:Setup,course:boolean|SetupTrack){
    const profile=typeof course==='boolean'?(course?'technical':'fast'):course
    const technical=profile==='technical'
    this.setup={...setup}
    this.route={profile,seed:profile==='technical'?76281:profile==='fast'?58271:30701}
    this.rough=technical
    this.line=sector(this.route,0)
    this.distance=Math.floor(this.line.at(-1)!.at)
    let j=0
    for(let i=0;i<=this.distance;i++){
      while(this.line[j+1]?.at<=i)j++
      const curve=Math.abs(this.line[j].curve)
      let lo=0,hi=101
      if(!curve)lo=hi
      for(let k=0;k<12&&hi>lo;k++){
        const mid=(hi+lo)*.5
        if(mid*mid*curve>forces(mid,setup,technical).grip)hi=mid
        else lo=mid
      }
      this.limit.push(lo)
    }
    this.speed[this.distance]=this.limit[this.distance]
    for(let i=this.distance-1;i>=0;i--){
      const v=this.speed[i+1],f=forces(v,setup,technical)
      this.speed[i]=Math.min(this.limit[i],Math.sqrt(v*v+2*(f.grip*.88+f.drag)))
    }
    let v=150/3.6
    for(let i=1;i<=this.distance;i++){
      const f=forces(v,setup,technical)
      const next=Math.min(this.speed[i]*.962,Math.sqrt(v*v+2*(f.drive-f.drag)))
      this.reference.push(this.reference[i-1]+2/(v+next))
      v=next
    }
  }
  get time(){return this.reference[this.distance]}
  sample(distance:number){
    const line=this.line
    let lo=0,hi=line.length-1
    while(hi-lo>1){
      const j=(lo+hi)>>1
      if(line[j].at<=distance)lo=j
      else hi=j
    }
    const a=line[lo],b=line[hi],t=clamp((distance-a.at)/(b.at-a.at))
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,heading:a.heading+(b.heading-a.heading)*t,curve:a.curve}
  }
  at(v:number){return forces(v,this.setup,this.rough)}
}

export class SectorRun {
  readonly plan:Sector
  readonly course:Course
  v=150/3.6
  t=0
  distance=0
  slide=0
  private lateral=0
  private pending=0
  result?:'finish'|'wide'|'time'
  constructor(plan:Sector){
    this.plan=plan;this.course=new Course(plan.route)
  }
  get index(){return Math.min(this.plan.distance,Math.floor(this.distance))}
  get target(){return this.plan.speed[this.index]}
  advance(dt:number,gas:number,pedal:number,assist=false){
    if(this.result||!this.t&&!gas&&!pedal)return
    const h=1/120
    this.pending+=dt
    while(this.pending>=h&&!this.result){
      this.pending-=h
      const brake=assist&&this.v>this.target*.96?1:pedal
      const {plan,v}=this,p=plan.sample(this.distance),f=plan.at(v)
      // Combined grip is shared by braking, acceleration and cornering.
      const demand=v*v*p.curve
      const spare=Math.sqrt(Math.max(0,f.grip*f.grip-demand*demand))
      const power=brake?-f.grip*brake:Math.min(spare,f.drive*gas)
      const side=Math.sqrt(Math.max(0,f.grip*f.grip-power*power))
      const deficit=clamp(demand,-side,side)-demand
      const centring=clamp(-this.slide*7-this.lateral*4,-spare,spare)
      this.lateral+=h*(deficit+centring)
      this.slide+=this.lateral*h
      const next=Math.max(0,v+(power-f.drag)*h)
      const ds=(v+next)*.5*h
      this.t+=h*Math.min(1,(plan.distance-this.distance)/Math.max(ds,1e-8))
      this.distance=Math.min(plan.distance,this.distance+ds)
      this.v=next
      if(Math.abs(this.slide)>3.87)this.result='wide'
      else if(this.distance>=plan.distance)this.result='finish'
      else if(this.t>48)this.result='time'
    }
  }
}
