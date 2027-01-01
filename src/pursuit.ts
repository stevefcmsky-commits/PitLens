import {clamp} from './contact.ts'
import {mass} from './dynamics.ts'
import {basicFootprint,firstContact,type Footprint} from './pursuit-collision.ts'
import {pursuitRailContact} from './barrier.ts'

export const missions=['sprint','duel','defend','braking'] as const
export type Mission=typeof missions[number]
export const raceLength={sprint:800,duel:1200,defend:950,braking:900}

export class Pursuit {
  readonly mission:Mission
  readonly length:number
  private side=0
  private rivalVy=0
  counter=false
  cleared=false
  switches=0
  private ahead=false
  private footprints:readonly [Footprint,Footprint]
  private rearSpan:number
  get toLine(){return Math.max(0,this.length-this.position)}
  get brakeDistance(){return Math.max(0,(this.speed**2-36**2)/58)}
  get braking(){return this.mission==='braking'&&this.toLine<this.brakeDistance+20}
  get rivalHeading(){return Math.atan2(this.rivalVy,Math.max(1,this.rival))}
  get heading(){return Math.atan2(this.vy,Math.max(1,this.speed))}
  span:number
  separation:number
  speed:number
  rival:number
  position=0
  opponent=0
  rivalZ=0
  z=0
  vy=0
  energy=1
  rivalEnergy=1
  rivalDeploy=false
  deploy=false
  time=0
  tow=0
  draftTime=0
  result?:'pass'|'contact'|'lost'|'edge'|'finish'|'wide'|'caught'
  constructor(span:number,gap:number,kmh:number,mission:Mission='sprint',footprints?:readonly [Footprint,Footprint]){
    this.mission=mission;this.length=raceLength[mission]
    this.footprints=footprints??[basicFootprint(span),basicFootprint(span)]
    const extent=(shape:Footprint,dir:number)=>Math.max(...shape.pieces.flatMap(p=>p.points.map(([x])=>dir*x)))
    this.span=extent(this.footprints[0],-1)+extent(this.footprints[1],1)
    this.rearSpan=extent(this.footprints[0],1)+extent(this.footprints[1],-1)
    this.separation=this.span+gap
    this.speed=this.rival=kmh/3.6
    if(mission==='defend'){
      this.separation=-(this.rearSpan+gap);this.rival+=4.5;this.ahead=this.cleared=true
    }
  }
  get clearGap(){return Math.abs(this.separation)-(this.separation<0?this.rearSpan:this.span)}
  get offset(){return this.z-this.rivalZ}
  get active(){return this.deploy&&this.energy>0}
  advance(dt:number,gas:number,brake:number,steer:number,pressure:number){
    if(this.result||dt<=0)return
    if(brake>0)gas=0
    if(!this.time&&!gas)return
    // Use the leading car's sampled dynamic pressure to estimate the
    // following car's drag relief. The effect decays as its nose pulls out.
    const deflection=clamp((1-pressure)*.46,0,.24)*clamp((this.separation-2)/3)
    this.tow=deflection
    if(deflection>.05)this.draftTime+=dt
    const steps=Math.ceil(dt*120)
    for(let i=0;i<steps&&!this.result;i++){
      const h=dt/steps
      const oldSpeed=this.speed,oldRival=this.rival,oldVy=this.vy,oldRivalVy=this.rivalVy
      const oldRivalZ=this.rivalZ,oldZ=this.z,oldGap=this.separation
      const oldHeading=this.heading,oldRivalHeading=this.rivalHeading
      this.time+=h
      const burstTime=this.active&&gas>.1?Math.min(h,this.energy*2.45/gas):0
      const boost=burstTime/h
      this.energy=Math.max(0,this.energy-burstTime*gas/2.45)
      const accel=(v:number,power:number,drag:number)=>(
        Math.min(15000,power/Math.max(8,v))-.6*v*v*drag-125)/mass
      const target=-steer*3.75
      const lateral=clamp((target-this.vy)*8,-14,14)
      const dv=accel(this.speed,gas*(452000+124000*boost),(1.08-.21*boost)*(1-deflection))
      const next=Math.max(0,this.speed+h*(dv-28*brake-.023*Math.abs(lateral)))
      // A chasing opponent drafts, commits to one passing lane before
      // overlap, then spends its reserve. Never track the player's lane
      // once the cars are alongside.
      const looking=this.separation< -this.rearSpan-.7
      const chasing=(this.mission==='duel'||this.mission==='defend')&&this.cleared
      this.counter=chasing&&(this.mission==='duel'||this.position>210)
      let aim=this.rivalZ
      if(chasing&&looking){
        if(!this.side&&(this.separation> -this.rearSpan-6||this.counter))this.side=this.z>=0?-1:1
        aim=this.side?this.side*3.05:this.z
      }else if(!this.cleared&&this.separation>this.span+1.2&&this.opponent<245){
        const k=clamp((this.opponent-92)/135)
        aim=(this.mission==='duel'?-1.3:.9)*k*k*(3-2*k)
      }
      const free=this.clearGap>.55
      this.rivalVy=free?clamp((aim-this.rivalZ)*5,-3.8,3.8):0
      this.rivalZ+=h*this.rivalVy
      const slip=looking?.15*clamp(1-Math.abs(this.offset)/2.6)*clamp(1+this.separation/25):0
      // Both competitors have 2.45 seconds of full deployment. The rival's
      // stronger burst is a challenge balancing choice, not real ERS data.
      // Save that limited deployment for the closing phase.
      const rush=this.counter&&this.rivalEnergy>0&&this.toLine>75&&this.toLine<(this.mission==='duel'?750:390)&&this.separation<1
      const burst=rush?Math.min(h,this.rivalEnergy*2.45):0
      this.rivalEnergy=Math.max(0,this.rivalEnergy-burst/2.45)
      this.rivalDeploy=burst>0
      const rivalBrake=this.mission==='braking'&&this.toLine-this.separation<(this.rival**2-34**2)/51+14
      const lead=Math.max(0,this.rival+h*(accel(this.rival,467000+150000*burst/h,1.055-slip)-(rivalBrake?28:0)))
      const move=(this.speed+next)*h*.5,ahead=(this.rival+lead)*h*.5
      const z=oldZ+(oldVy+.5*h*lateral)*h,vy=oldVy+h*lateral
      const d=oldGap+ahead-move
      const contact=firstContact(...this.footprints,
        {x:-oldGap,z:oldRivalZ-oldZ,playerYaw:oldHeading,rivalYaw:oldRivalHeading},
        {x:-d,z:this.rivalZ-z,playerYaw:Math.atan2(vy,Math.max(1,next)),rivalYaw:Math.atan2(this.rivalVy,Math.max(1,lead))})
      const wall=pursuitRailContact(this.footprints[0],oldZ,oldHeading,z,Math.atan2(vy,Math.max(1,next)))
      const fraction=Math.min(contact??1,wall??1)
      const barrier=wall!==undefined&&(contact===undefined||wall<contact)
      const lerp=(a:number,b:number)=>a+(b-a)*fraction
      this.position+=move*fraction;this.opponent+=ahead*fraction
      this.speed=lerp(oldSpeed,next);this.rival=lerp(oldRival,lead)
      this.z=lerp(oldZ,z);this.vy=lerp(oldVy,vy)
      this.rivalZ=lerp(oldRivalZ,this.rivalZ);this.rivalVy=lerp(oldRivalVy,this.rivalVy)
      this.separation=lerp(oldGap,d)
      if(contact!==undefined||wall!==undefined){
        // Freeze precisely at the first touching pose, including distance
        // travelled by both racers and the lateral/yaw state seen on screen.
        this.time-=h*(1-fraction)
        this.energy=Math.min(1,this.energy+burstTime*gas/2.45*(1-fraction))
        this.rivalEnergy=Math.min(1,this.rivalEnergy+burst/2.45*(1-fraction))
        this.result=barrier?'edge':'contact'
        break
      }
      if(this.separation< -this.rearSpan-1){
        this.cleared=true
        if(!this.ahead){this.switches++;this.ahead=true}
      }else if(this.separation>this.span&&this.ahead){this.ahead=false;this.switches++}
      if(this.mission==='sprint'&&this.cleared)this.result='pass'
      else if(d>this.span+26)this.result='lost'
      else if(this.position>=this.length){
        if(this.mission==='braking'&&this.speed*3.6>145)this.result='wide'
        else this.result=d<0?'pass':this.cleared?'caught':'finish'
      }else if(this.time>32)this.result='finish'
    }
  }
}
