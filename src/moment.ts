import {Bench,limit} from './bench.ts'
import {Suspension} from './service.ts'
import type {TeamID} from './teams'

export type Capture={
  speed:number,gear:number,rpm:number,steer:number,wing:number,travel:number,
  heave:number,pitch:number,roll:number
}
export type Instant=Capture&{theta:number,distance:number}
export const duration=1800 // ms
const tau=2*Math.PI
export function flying(id:TeamID):Capture{
  const speed=300
  const rpm=Math.min(limit,speed*new Bench(id).rates[7])
  return {speed,gear:8,rpm,steer:0,wing:1,travel:0,heave:.012*(speed/325)**2,pitch:0,roll:0}
}
// Integrate one short simulated run once, then sample the unwrapped angles.
// The render clock can stop or move in either direction without drift.
export class Moment{
  readonly frames:Instant[]=[]
  constructor(id:TeamID,start:Capture=flying(id)){
    const rig=new Bench(id),spring=new Suspension()
    const dt=.001
    Object.assign(rig,{speed:start.speed,gear:start.gear,rpm:start.rpm,steer:start.steer})
    const reverse=start.gear<0
    if(reverse){
      rig.dynamics.ready=true;rig.dynamics.longitudinal=-start.speed/3.6
      for(const wheel of rig.dynamics.tyres)wheel.rim=rig.dynamics.longitudinal
    }
    Object.assign(spring,{heave:start.heave,pitch:start.pitch,roll:start.roll})
    let theta=0,wing=start.wing
    const fast=!reverse&&start.speed>100
    for(let i=0;i<=duration;i++){
      this.frames.push({speed:rig.speed,gear:rig.gear,rpm:rig.rpm,steer:rig.steer,wing,
        travel:start.travel+rig.travel,theta,distance:rig.travel,heave:spring.heave,pitch:spring.pitch,roll:spring.roll})
      const prev=rig.speed,rpm=rig.rpm
      const brake=fast&&i>=410&&i<1520
      const turn=Math.min(1,Math.max(0,(i-950)/600))
      rig.straight=wing>.5
      if(i>=260)wing=Math.max(0,wing-dt/.38)
      if(fast&&i<410){
        rig.travel+=prev/3.6*dt
      }else rig.step(dt,reverse?0:!brake,reverse?1:brake,start.steer*(1-turn)+turn*(fast?.16:.38),false,false,reverse)
      theta+=(rpm+rig.rpm)*.5*tau/60*dt
      spring.step(dt,reverse?-prev:prev,reverse?-rig.speed:rig.speed,rig.steer,rig.straight)
    }
  }
  sample(ms:number):Instant{
    const time=Math.max(0,Math.min(ms,duration))
    const index=Math.floor(time),frac=time-index
    const a=this.frames[index],b=this.frames[Math.min(index+1,duration)]
    if(!frac)return a
    const result={...a}
    for(const k of Object.keys(a) as (keyof Instant)[])if(k!=='gear')result[k]+=frac*(b[k]-a[k])
    return result
  }
}

// Each braking segment is followed by a throttle ramp back onto the straight.
// Store a fixed number of samples. Clock, crank and wheel angles keep advancing
// across consecutive corners even when the first frame came from the test rig.
class Passage{
  private head:Moment
  private exit:Instant[]=[]
  readonly length:number
  readonly end:Instant
  constructor(id:TeamID,start:Capture){
    this.head=new Moment(id,start)
    const first=this.head.sample(duration),last=flying(id)
    const spring=new Suspension(),rig=new Bench(id)
    Object.assign(spring,{pitch:first.pitch,roll:first.roll,heave:first.heave})
    const reverseTicks=first.gear<0?80:0
    const ticks=reverseTicks+Math.max(540,Math.ceil(Math.abs((reverseTicks?0:first.speed)-last.speed)*5))
    this.length=duration+ticks*10
    this.exit.push(first)
    for(let i=1;i<=ticks;i++){
      const prev=this.exit[i-1],u=Math.max(0,(i-reverseTicks)/(ticks-reverseTicks))
      const smooth=(x:number)=>x>=1?1:x<=0?0:x*x*(3-2*x)
      const reverse=i<reverseTicks
      // A captured reverse run slows to zero before the forward replay.
      const baseline=reverseTicks?0:first.speed
      const speed=reverse?first.speed*(1-smooth(i/reverseTicks)):baseline+(last.speed-baseline)*smooth(u/.9)
      const steer=first.steer*(1-smooth(i/110))
      const wing=first.wing+(1-first.wing)*smooth((i-106)/38)
      let gear=reverse?-1:Math.max(1,prev.gear)
      if(!reverse&&gear<8&&speed*rig.rates[gear-1]>11450)gear++
      if(!reverse&&u>.88)gear=8
      const target=Math.min(limit,Math.max(reverse?3500:4600,speed*(reverse?395:rig.rates[gear-1])))
      const rpm=prev.rpm+(target-prev.rpm)*.21
      const theta=prev.theta+(prev.rpm+rpm)*tau/12000
      const previousSpeed=prev.gear<0?-prev.speed:prev.speed,currentSpeed=reverse?-speed:speed
      const distance=prev.distance+(previousSpeed+currentSpeed)/720
      spring.step(.01,previousSpeed,currentSpeed,steer,wing>.5)
      this.exit.push({speed,gear,steer,wing,rpm,theta,distance,travel:start.travel+distance,
        heave:spring.heave,pitch:spring.pitch,roll:spring.roll})
    }
    this.end=this.exit[ticks]
  }
  sample(ms:number){
    if(ms<=duration)return this.head.sample(ms)
    const time=(ms-duration)/10,i=Math.floor(time)
    const a=this.exit[i],b=this.exit[i+1]
    if(!b||i===time)return a
    const out={...a}
    for(const key of Object.keys(out) as (keyof Instant)[])if(key!=='gear')out[key]+=(b[key]-a[key])*(time-i)
    return out
  }
}
export class ContinuousRun{
  private first:Passage
  private lap:Passage
  constructor(id:TeamID,capture?:Capture){
    this.lap=new Passage(id,flying(id))
    this.first=capture?new Passage(id,capture):this.lap
  }
  phase(ms:number){
    return ms<this.first.length?ms:(ms-this.first.length)%this.lap.length
  }
  sample(ms:number):Instant{
    if(ms<this.first.length)return this.first.sample(ms)
    const n=Math.floor((ms-this.first.length)/this.lap.length)
    const f=this.lap.sample(this.phase(ms))
    const offset=this.first.end.distance+n*this.lap.end.distance
    return {...f,travel:f.travel+offset+this.first.end.travel-this.first.end.distance,
      theta:f.theta+this.first.end.theta+n*this.lap.end.theta,distance:f.distance+offset,
      steer:n%2?f.steer:-f.steer,roll:n%2?f.roll:-f.roll}
  }
}
