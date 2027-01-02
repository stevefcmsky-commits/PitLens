import {LapTimer} from './course.ts'
import {clamp,surfaceWeatherGrip} from './contact.ts'
import {Bench} from './bench.ts'
import {suggestedTyre} from './race-weather.ts'
import {RaceLine,type Level} from './race-line.ts'

const body=(b:Bench)=>{
  const d=b.dynamics,p=d.path,c=Math.cos(p.heading),s=Math.sin(p.heading)
  // Local axes are forward and left. Yaw inertia/mass matches Dynamics.
  const f={x:-c,z:s},l={x:s,z:c}
  return {b,d,p,f,l,r2:(p.wheelbase*.39)**2,
    vx:f.x*d.longitudinal+l.x*d.sideSpeed,vz:f.z*d.longitudinal+l.z*d.sideSpeed}
}
type Body=ReturnType<typeof body>
type Axis={x:number,z:number}
const dot=(a:Axis,b:Axis)=>a.x*b.x+a.z*b.z
const reach=(a:Body,n:Axis)=>2.72*Math.abs(dot(a.f,n))+.96*Math.abs(dot(a.l,n))

// Oriented footprints, one contact point and a small restitution. This
// models the exchange of linear and angular momentum, not crash damage.
export function contact(a:Bench,b:Bench){
  const pa=a.dynamics.path,pb=b.dynamics.path
  const delta={x:pb.x-pa.x,z:pb.z-pa.z}
  if(dot(delta,delta)>36)return 0
  const left=body(a),right=body(b)
  let depth=Infinity,n=left.f
  for(const axis of [left.f,left.l,right.f,right.l]){
    const span=dot(delta,axis)
    const overlap=reach(left,axis)+reach(right,axis)-Math.abs(span)
    if(overlap<=0)return 0
    if(overlap<depth){
      depth=overlap
      n=span<0?{x:-axis.x,z:-axis.z}:axis
    }
  }
  const arm=(delta.z*n.x-delta.x*n.z)*.5
  const closing=(left.vx-right.vx)*n.x+(left.vz-right.vz)*n.z+arm*(left.d.yaw+right.d.yaw)
  const impulse=1.09*Math.max(0,closing)/(2+arm*arm*(1/left.r2+1/right.r2))
  for(const car of [left,right]){
    const sign=car===left?-1:1
    const from=car.p.pose()
    car.p.x+=n.x*sign*(depth+.001)*.5
    car.p.z+=n.z*sign*(depth+.001)*.5
    car.d.longitudinal+=sign*impulse*dot(car.f,n)
    car.d.sideSpeed+=sign*impulse*dot(car.l,n)
    car.d.yaw-=impulse*arm/car.r2
    const rail=car.p.constrainRail(from)
    if(rail)car.d.hitBarrier(rail)
    car.b.speed=Math.hypot(car.d.longitudinal,car.d.sideSpeed)*3.6
  }
  return Math.max(0,closing)
}
const laneAt=(b:Bench,h:ReturnType<RaceLine['course']['locate']>)=>{
  const {x,z}=b.dynamics.path
  return (x-h.x)*Math.sin(h.heading)+(z-h.z)*Math.cos(h.heading)
}
export type Finish='won'|'lost'|'out'|'recovered'
export class Duel{
  readonly player:Bench
  readonly rival:Bench
  readonly line:RaceLine
  readonly timer:LapTimer
  readonly other:LapTimer
  readonly level:Level
  private passing=0
  private lane=2.35
  private off=false
  started=false
  result?:Finish
  time=0
  penalty=0
  hits=0
  passingSide=0
  hint=0
  private cooldown=0
  private stranded=0
  get others(){return [this.rival]}
  get gap(){return (this.other.number-this.timer.number)*this.line.course.lap+this.other.progress-this.timer.progress}
  constructor(player:Bench,rival:Bench,level:Level){
    this.player=player;this.rival=rival;this.level=level
    const track=player.dynamics.path.course!
    this.line=new RaceLine(track,level)
    this.timer=new LapTimer(track.lap)
    this.other=new LapTimer(track.lap)
    const p=rival.dynamics.path
    p.course=track;p.x=-8;p.z=this.lane
    this.other.step(8,0,0)
  }
  finish(result:Finish){
    if(!this.result)this.result=result
    this.player.dynamics.draft=this.rival.dynamics.draft=0
  }
  step(dt:number){
    if(this.result||dt<=0)return
    const a=this.player,b=this.rival,p=a.dynamics.path,q=b.dynamics.path
    if(!this.started&&!a.throttle&&!a.speed)return
    const {water,snow,snowfall}=a.dynamics
    b.dynamics.water=water;b.dynamics.snow=snow;b.dynamics.snowfall=snowfall
    if(!this.started&&(water>.24||snow>.53||snowfall>.35))b.dynamics.compound=snowfall>.35?'snow':suggestedTyre(water,snow)
    this.started=true
    const track=this.line.course
    const here=track.locate(p.x,p.z),there=track.locate(q.x,q.z)
    const across=laneAt(a,here),offset=laneAt(b,there),gap=this.gap
    this.time+=dt
    const draft=clamp(1-Math.abs(offset-across)/2.6)*clamp(1-(Math.abs(gap)-5)/36)*clamp((Math.min(a.speed,b.speed)-30)/90)
    a.dynamics.draft=gap>5?draft:0
    b.dynamics.draft=gap< -5?draft:0
    this.passingSide=Math.abs(gap)<6.5?Math.sign(offset-across):0
    // Commit to one side while alongside. Do not swerve back across the
    // player's front wing as soon as the order changes.
    if(gap>18||gap< -27)this.passing=0
    else if(!this.passing&&(gap<12&&gap> -22)){
      this.passing=offset>across?1:-1
      if(Math.abs(offset-across)<1.4||Math.abs(across)>3)this.passing=across>0?-1:1
    }
    const lane=this.passing?this.passing*clamp(3.32+across*this.passing,3.32,4.08):0
    const slew=dt*(this.passing?2.9:1.45)
    this.lane+=clamp(lane-this.lane,-slew,slew)
    const blocked=gap< -5&&gap> -16&&Math.abs(offset-across)<2.3
    const margin=this.line.sample(there.at+b.speed*.09).limit*(1-.084*Math.min(1,Math.abs(this.lane)/3))*Math.sqrt(surfaceWeatherGrip(b.dynamics.compound,water,b.speed/3.6,snow))
    const cap=blocked?Math.min(margin,a.speed/3.6+Math.max(0,-gap-8)):margin
    // A spin can leave the AI facing a wall without reverse. Rejoin from
    // rest at its last position after a delay, never on top of the player.
    if(there.distance>7||Math.cos(q.heading-there.heading)<.2)this.stranded+=dt
    else this.stranded=0
    if(this.stranded>1.5&&Math.hypot(there.x-p.x,there.z-p.z)>13){
      b.grid(false)
      q.x=there.x;q.z=there.z;q.heading=there.heading
      this.stranded=this.lane=this.passing=0
    }
    const cmd=this.line.drive(b,there.at,this.lane,cap)
    b.step(dt,cmd.gas,cmd.brake,cmd.direction)
    const hit=contact(a,b)
    this.cooldown-=dt
    if(hit>1.25&&this.cooldown<=0){this.hits++;this.cooldown=.6}
    const self=track.locate(p.x,p.z),foe=track.locate(q.x,q.z)
    const outside=self.distance>7
    if(!this.off&&outside)this.penalty+=3
    this.off=outside||this.off&&self.distance>5.8
    const previous=this.timer.progress
    const landed=this.timer.step(self.at,self.distance,dt)
    const rivalDone=this.other.step(foe.at,foe.distance,dt)
    this.hint=this.line.sample(self.at+Math.max(10,a.speed*.14)).limit*3.6
    if((this.time>240||self.distance>18||Math.abs(this.timer.progress+(landed?track.lap:0)-previous)>Math.max(14,dt*135))&&!Number.isFinite(this.playerTime)){
      this.finish('out')
    }else if(landed||rivalDone){
      // Keep the clock running if a time penalty can still change who wins.
      if(landed&&!Number.isFinite(this.playerTime))this.playerTime=this.time-this.timer.elapsed+this.penalty
      if(rivalDone)this.rivalTime=this.time-this.other.elapsed
    }
    if(this.rivalTime<=this.time||this.playerTime<=this.time)
      this.finish(this.playerTime<this.rivalTime?'won':'lost')
  }
  playerTime=Infinity
  rivalTime=Infinity
}
