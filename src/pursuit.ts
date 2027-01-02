import {clamp} from './contact.ts'
import {Bench} from './bench.ts'
import {DrivePath} from './drive-path.ts'
import {basicFootprint,firstContact,type Footprint} from './pursuit-collision.ts'
import {pursuitRailContact} from './barrier.ts'

export const missions=['sprint','duel','defend','braking'] as const
export type Mission=typeof missions[number]
export const raceLength={sprint:800,duel:1200,defend:950,braking:900}

// The challenge is a straight proving ground, not the square skid pad.
// Everything downstream of the driver input is the normal test-stand solver.
export class PursuitPath extends DrivePath{
  override width(_x:number,z:number){return Math.abs(z)}
}
function rolling(b:Bench,speed:number){
  b.speed=speed*3.6
  const d=b.dynamics
  d.longitudinal=speed;d.sideSpeed=d.yaw=0;d.ready=true
  for(const tyre of d.tyres)tyre.rim=speed
  b.gear=b.rates.findIndex(rate=>b.speed*rate<11200)+1||8
  b.rpm=Math.min(12000,Math.max(3500,b.speed*b.rates[b.gear-1]))
}
const angle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
const snapshot=(b:Bench)=>{
  const d=b.dynamics,p=d.path
  return {x:p.x,z:p.z,yaw:p.heading,steer:b.steer,velocity:d.longitudinal,side:d.sideSpeed,
    speed:b.speed,travel:b.travel,turn:d.yaw,ax:d.ax,ay:d.ay,wing:d.wing}
}
type Tractor=ReturnType<typeof snapshot>
function freeze(b:Bench,a:Tractor,f:Tractor,t:number){
  const lerp=(x:number,y:number)=>x+t*(y-x),d=b.dynamics,p=d.path
  p.x=lerp(a.x,f.x);p.z=lerp(a.z,f.z);p.heading=a.yaw+t*angle(a.yaw,f.yaw)
  b.steer=lerp(a.steer,f.steer);b.speed=lerp(a.speed,f.speed);b.travel=lerp(a.travel,f.travel)
  d.longitudinal=lerp(a.velocity,f.velocity);d.sideSpeed=lerp(a.side,f.side);d.yaw=lerp(a.turn,f.turn)
  d.ax=lerp(a.ax,f.ax);d.ay=lerp(a.ay,f.ay);d.wing=lerp(a.wing,f.wing)
}

export class Pursuit {
  readonly mission:Mission
  readonly length:number
  private side=0
  counter=false
  cleared=false
  switches=0
  private ahead=false
  private footprints:readonly [Footprint,Footprint]
  private rearSpan:number
  private rivalStart:number
  readonly driver:Bench
  readonly ai:Bench
  readonly wheelTravel=[0,0,0,0]
  readonly rivalWheelTravel=[0,0,0,0]
  get toLine(){return Math.max(0,this.length-this.position)}
  get brakeDistance(){return Math.max(0,(this.speed**2-36**2)/43)}
  get braking(){return this.mission==='braking'&&this.toLine<this.brakeDistance+20}
  get rivalHeading(){return this.ai.dynamics.path.heading}
  get heading(){return this.driver.dynamics.path.heading}
  get separation(){return this.driver.dynamics.path.x-this.ai.dynamics.path.x}
  get speed(){return this.driver.speed/3.6}
  set speed(v:number){rolling(this.driver,v)}
  get rival(){return this.ai.speed/3.6}
  set rival(v:number){rolling(this.ai,v)}
  get position(){return -this.driver.dynamics.path.x}
  get opponent(){return this.rivalStart-this.ai.dynamics.path.x}
  get rivalZ(){return this.ai.dynamics.path.z}
  get z(){return this.driver.dynamics.path.z}
  set z(v:number){this.driver.dynamics.path.z=v}
  get vy(){return this.driver.dynamics.sideSpeed}
  span:number
  energy=1
  rivalEnergy=1
  rivalDeploy=false
  deploy=false
  time=0
  tow=0
  draftTime=0
  result?:'pass'|'contact'|'lost'|'edge'|'finish'|'wide'|'caught'
  constructor(span:number,gap:number,kmh:number,mission:Mission='sprint',footprints?:readonly [Footprint,Footprint],benches?:readonly [Bench,Bench]){
    this.mission=mission;this.length=raceLength[mission]
    this.footprints=footprints??[basicFootprint(span),basicFootprint(span)]
    const extent=(shape:Footprint,dir:number)=>Math.max(...shape.pieces.flatMap(p=>p.points.map(([x])=>dir*x)))
    this.span=extent(this.footprints[0],-1)+extent(this.footprints[1],1)
    this.rearSpan=extent(this.footprints[0],1)+extent(this.footprints[1],-1)
    this.driver=benches?.[0]??new Bench('fer',new PursuitPath(3.4))
    this.ai=benches?.[1]??new Bench('rbr',new PursuitPath(3.4))
    this.speed=this.rival=kmh/3.6
    this.rivalStart=-(this.span+gap)
    if(mission==='defend'){
      this.rivalStart=this.rearSpan+gap;this.rival+=4.5;this.ahead=this.cleared=true
      this.ai.dynamics.path.z=-2.45;this.side=-1
    }
    this.ai.dynamics.path.x=this.rivalStart
  }
  get clearGap(){return Math.abs(this.separation)-(this.separation<0?this.rearSpan:this.span)}
  get offset(){return this.z-this.rivalZ}
  get active(){return this.deploy&&this.energy>0}
  advance(dt:number,gas:number,brake:number,steer:number,pressure:number,analog=false,dial?:number){
    if(this.result||dt<=0)return
    if(brake>0)gas=0
    if(!this.time&&!gas)return
    const steps=Math.ceil(dt*120)
    for(let i=0;i<steps&&!this.result;i++){
      const h=dt/steps,a=this.driver,b=this.ai,oldA=snapshot(a),oldB=snapshot(b),gap=this.separation
      const deflection=gap>0?clamp((1-pressure)*.46,0,.24)*clamp((gap-2)/3)*clamp(1-Math.abs(this.offset)/2.7):0
      this.tow=deflection
      this.time+=h
      if(deflection>.05)this.draftTime+=h
      const burstTime=this.active&&gas>.1?Math.min(h,this.energy*2.45/gas):0
      this.energy=Math.max(0,this.energy-burstTime*gas/2.45)
      // The same speed-sensitive keyboard/stick assist, rack slew, four
      // contacts, Ackermann angles, hybrid/gearbox and brake taper as TestStand.
      a.straight=burstTime>0
      a.dynamics.draft=clamp(deflection/.18)
      const chasing=(this.mission==='duel'||this.mission==='defend')&&this.cleared
      const looking=gap<0
      this.counter=chasing&&(this.mission==='duel'||this.position>210)
      const closing=Math.max(0,this.rival-this.speed)
      const safe=2.1+closing*.65+closing*closing/48
      let aim=0
      if(chasing&&looking){
        // Commit early to an available passing lane, based on stopping
        // distance rather than waiting until the front wing reaches the rear.
        if(!this.side)this.side=this.z>=0?-1:1
        aim=this.side*3.05
        // Do not turn back into the other car while longitudinally alongside.
      }else if(this.cleared&&Math.abs(gap)<this.span+4&&this.side)aim=this.side*3.05
      else if(!this.cleared&&gap>this.span+1.2&&this.opponent<245){
        const k=clamp((this.opponent-92)/135)
        aim=(this.mission==='duel'?-1.3:.9)*k*k*(3-2*k)
      }else if(gap>this.span+5)this.side=0
      const q=b.dynamics.path
      // A small heading target anticipates lateral distance; yaw feedback
      // countersteers instead of teleporting the AI between lanes.
      const want=clamp((aim-q.z)*.028,-.07,.07)
      const command=-clamp(angle(q.heading,want)*13-b.dynamics.yaw*.9,-1,1)
      const slip=looking?.15*clamp(1-Math.abs(this.offset)/2.6)*clamp(1+gap/25):0
      b.dynamics.draft=clamp(slip/.18)
      const rush=this.counter&&this.rivalEnergy>0&&this.toLine>75&&this.toLine<(this.mission==='duel'?750:390)&&gap<1
      let rivalGas=chasing?1:.93,rivalBrake=0
      const clear=-gap-this.rearSpan
      // Predict whether the two cars occupy the same lane for long enough
      // to hit. Yield if necessary, accelerate again only once they have
      // safely separated. This is opponent behaviour, not collision immunity.
      const projectedOffset=this.offset+(a.dynamics.sideSpeed+Math.sin(this.heading)*this.speed-b.dynamics.sideSpeed-Math.sin(this.rivalHeading)*this.rival)*.35
      const sameLane=Math.min(Math.abs(this.offset),Math.abs(projectedOffset))<2.4||this.offset*projectedOffset<0
      if(looking&&sameLane&&clear<safe+4){
        const allowed=this.speed+Math.max(0,clear-2.5)*.72
        const excess=this.rival-allowed
        rivalGas=clamp(1-excess*.36,0,.83)
        rivalBrake=clamp(excess*.21+(clear<1.5?.65:0))
        if(rivalBrake)rivalGas=0
      }
      if(this.mission==='braking'&&this.toLine-gap<(this.rival**2-34**2)/43+14){
        rivalGas=0;rivalBrake=1
      }
      const burst=rush&&rivalGas>.1?Math.min(h,this.rivalEnergy*2.45):0
      this.rivalEnergy=Math.max(0,this.rivalEnergy-burst/2.45)
      this.rivalDeploy=burst>0
      b.straight=this.rivalDeploy
      a.drive(h,gas,brake,dial??a.assisted(steer),analog)
      b.drive(h,rivalGas,rivalBrake,b.assisted(command),true)
      const newA=snapshot(a),newB=snapshot(b)
      const relative=(p:Tractor,r:Tractor)=>({x:r.x-p.x,z:r.z-p.z,playerYaw:p.yaw,rivalYaw:r.yaw,playerRack:p.steer,rivalRack:r.steer,playerWing:p.wing,rivalWing:r.wing})
      const contact=firstContact(...this.footprints,relative(oldA,oldB),relative(newA,newB))
      const wall=pursuitRailContact(this.footprints[0],oldA.z,oldA.yaw,newA.z,newA.yaw)
      const fraction=Math.min(contact??1,wall??1)
      for(let i=0;i<4;i++){this.wheelTravel[i]+=a.dynamics.tyres[i].travel*fraction;this.rivalWheelTravel[i]+=b.dynamics.tyres[i].travel*fraction}
      if(contact!==undefined||wall!==undefined){
        freeze(a,oldA,newA,fraction);freeze(b,oldB,newB,fraction)
        this.time-=h*(1-fraction)
        this.energy=Math.min(1,this.energy+burstTime*gas/2.45*(1-fraction))
        this.rivalEnergy=Math.min(1,this.rivalEnergy+burst/2.45*(1-fraction))
        this.result=wall!==undefined&&(contact===undefined||wall<contact)?'edge':'contact'
        break
      }
      const d=this.separation
      if(d< -this.rearSpan-1){
        this.cleared=true
        if(!this.ahead){this.switches++;this.ahead=true}
      }else if(d>this.span&&this.ahead){this.ahead=false;this.switches++}
      if(this.mission==='sprint'&&this.cleared)this.result='pass'
      else if(d>this.span+26)this.result=this.cleared?'caught':'lost'
      else if(this.position>=this.length){
        if(this.mission==='braking'&&this.speed*3.6>145)this.result='wide'
        else this.result=d<0?'pass':this.cleared?'caught':'finish'
      }else if(this.time>32)this.result='finish'
    }
  }
}