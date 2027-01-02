import {isCompound,type Compound} from './service.ts'
import {LapTimer} from './course.ts'
/** Signed circuit distance, one penalty per track-limit excursion and genuine lap completion. */
export class RaceTiming {
  readonly timer:LapTimer
  penalty=0
  elapsed=0
  finish:number|null=null
  private off=false
  readonly length:number;readonly laps:number;constructor(length:number,laps:number){this.length=length;this.laps=laps;this.timer=new LapTimer(length)}
  get progress(){return this.finish===null?(this.timer.number-1)*this.length+this.timer.progress:this.laps*this.length}
  step(at:number,distance:number,dt:number,elapsed:number){
    if(this.finish!==null||!Number.isFinite(dt)||dt<0||!Number.isFinite(elapsed))return false
    // Physics still integrates its bounded frame step. Split timestamps and
    // race results use the same monotonic synchronized clock, even when a
    // slow display skips time that the physics integrator cannot simulate.
    const measured=Math.max(this.elapsed,elapsed),clockDt=measured-this.elapsed
    this.elapsed=measured
    const outside=distance>7
    if(outside&&!this.off)this.penalty+=3
    this.off=outside||this.off&&distance>5.8
    if(this.timer.step(at,distance,clockDt,true,dt)&&this.timer.number>this.laps){
      this.finish=Math.max(0,this.elapsed-this.timer.elapsed)
      return true
    }
    return false
  }
}

export type RaceSnapshot={seq:number,time:number,x:number,z:number,heading:number,speed:number,steer:number,travel:number,wing:number,progress:number,penalty:number,finish:number|null,compound?:Compound,wear?:number,stops?:number}
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)
export function snapshot(v:unknown,length:number,laps=1):RaceSnapshot|undefined{
  if(!v||typeof v!=='object')return
  const s=v as RaceSnapshot
  if(!Number.isSafeInteger(s.seq)||s.seq<0||![s.time,s.x,s.z,s.heading,s.speed,s.steer,s.travel,s.wing,s.progress,s.penalty].every(finite))return
  if(s.time<0||s.time>420*laps+5||Math.abs(s.x)>50000||Math.abs(s.z)>50000||Math.abs(s.heading)>Math.PI+.01||
    s.speed<0||s.speed>450||Math.abs(s.steer)>1||Math.abs(s.travel)>length*laps*4||s.wing<0||s.wing>1||
    s.progress< -length*.2||s.progress>length*laps+10||s.penalty<0||s.penalty>420*laps||
    s.finish!==null&&(!finite(s.finish)||s.finish<0||s.finish>s.time+.2))return
  if(s.compound!==undefined&&!isCompound(s.compound)||s.wear!==undefined&&(!finite(s.wear)||s.wear<0||s.wear>1)||s.stops!==undefined&&(!Number.isSafeInteger(s.stops)||s.stops<0||s.stops>100))return
  return s
}
const angle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
export function interpolate(a:RaceSnapshot,b:RaceSnapshot,factor:number):RaceSnapshot{
  const f=Math.max(0,Math.min(1,factor)),mix=(x:number,y:number)=>x+(y-x)*f
  return {...b,x:mix(a.x,b.x),z:mix(a.z,b.z),heading:angle(a.heading,b.heading,f),speed:mix(a.speed,b.speed),steer:mix(a.steer,b.steer),travel:mix(a.travel,b.travel),wing:mix(a.wing,b.wing)}
}
export class RaceClock{
  offset=0
  rtt=Infinity
  private sent=-Infinity
  ping(now:number){this.sent=now;return now}
  pong(sent:number,remote:number,now:number){
    if(![sent,remote,now].every(finite)||sent!==this.sent||now<sent||now-sent>5000)return false
    const rtt=now-sent,offset=remote-(now+sent)/2
    if(!Number.isFinite(this.rtt)||rtt<this.rtt*1.4+12){
      this.offset=Number.isFinite(this.rtt)?this.offset*.65+offset*.35:offset
    }
    this.rtt=Number.isFinite(this.rtt)?this.rtt*.65+rtt*.35:rtt
    return true
  }
  local(remote:number){return remote-this.offset}
}
export const result=(local:number,localPenalty:number,remote:number,remotePenalty:number)=>{
  const difference=local+localPenalty-remote-remotePenalty
  // Results within one simulation frame are a dead heat.
  return Math.abs(difference)<.025?'tie':difference<0?'win':'loss'
}

