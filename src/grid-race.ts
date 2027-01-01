import {Duel,contact} from './duel.ts'
import {Bench,StartLights} from './bench.ts'
import {teams,type TeamID} from './teams.ts'
import {clamp} from './contact.ts'
import type {Level} from './race-line.ts'

type Driver={car:Bench,id:TeamID,at:number,lane:number,across:number,passing:number,until:number,speed:number,pace:number,reaction:number,finish:number}
export class GridRace extends Duel{
  drivers:Driver[]=[]
  start:number
  rank:number
  lights?:StartLights
  red=0
  green=false
  penaltyStart=false
  private limit=false
  private nextContact=0
  private bestGap=0
  get gap(){return this.bestGap}
  get others(){return this.drivers.map(d=>d.car)}
  constructor(a:Bench,b:Bench,level:Level,id:TeamID,slot=12){
    super(a,b,level)
    this.start=this.rank=clamp(Math.round(slot),1,22)
    const order=teams.flatMap(t=>[t.id,t.id]).filter((v,i,all)=>v!==id||i!==all.indexOf(id))
    for(let i=1;i<=22;i++){
      if(i===this.start)continue
      const code=order.splice((i*7+this.line.course.route.seed)%order.length,1)[0]
      const d={car:new Bench(code),id:code,at:(this.start-i)*8,lane:i%2?2.35:-2.35,across:0,passing:0,until:0,
        pace:.86+(i*17%13)*.014,reaction:.19+(i*7%11)*.025,speed:0,finish:Infinity}
      this.place(d);this.drivers.push(d)
    }
    a.dynamics.path.z=this.start%2?2.35:-2.35
    this.bestGap=this.start===1?-8:8
  }
  arm(){if(!this.lights)this.lights=new StartLights(performance.now())}
  ready(gas:number){
    if(this.green)return true
    if(!this.lights)return false
    this.red=this.lights.frame(performance.now())
    if(!this.red){this.green=true;this.started=true;return true}
    if(gas>.08&&!this.penaltyStart){this.penalty+=3;this.penaltyStart=true}
    return false
  }
  private place(d:Driver){
    const h=this.line.sample(d.at),p=d.car.dynamics.path
    p.x=h.x+d.lane*Math.sin(h.heading);p.z=h.z+d.lane*Math.cos(h.heading)
    p.heading=h.heading+Math.atan2(d.across,Math.max(10,d.speed))
    d.car.speed=3.6*d.speed
    d.car.dynamics.longitudinal=d.speed
    d.car.dynamics.sideSpeed=d.car.dynamics.yaw=0
  }
  step(dt:number){
    if(!this.green||this.result||dt<=0)return
    const a=this.player,p=a.dynamics.path,c=this.line.course,h=c.locate(p.x,p.z)
    const lap=c.lap
    this.time+=dt
    if(h.distance>7&&!this.limit)this.penalty+=3
    this.limit=h.distance>7||this.limit&&h.distance>5.8
    const last=this.timer.progress
    const crossed=this.timer.step(h.at,h.distance,dt)
    if(Math.abs(this.timer.progress+(crossed?lap:0)-last)>Math.max(14,dt*135)||h.distance>18||this.time>240){
      this.finish('out');return
    }
    if(crossed)this.playerTime=this.time-this.timer.elapsed+this.penalty
    const s=this.timer.progress+(this.timer.number-1)*lap
    const lateral=(p.x-h.x)*Math.sin(h.heading)+(p.z-h.z)*Math.cos(h.heading)
    this.hint=this.line.sample(s+Math.max(10,a.speed*.14)).limit*3.6
    this.passingSide=0;a.dynamics.draft=0
    let nearest=Infinity
    // Keep the array in grid order so each mesh stays with its driver.
    for(const d of this.drivers){
      if(this.time<d.reaction)continue
      const gap=d.at-s
      const here=this.line.sample(d.at),near=this.line.sample(d.at+10+.3*d.speed)
      const far=this.line.sample(d.at+29+1.2*d.speed)
      // Open the corner on entry and cross towards the apex. Use the
      // difference of tangents so the line remains continuous at lap zero.
      const turn=Math.sin(near.heading-here.heading)
      const entry=Math.sin(far.heading-near.heading)
      const apex=clamp(13*turn-5*entry,-2.7,2.7)
      const line=apex+Math.sign(d.lane)*1.75*(1-Math.abs(apex)/2.7)
      const blend=clamp((this.time-1.4)/2.8)
      let target=d.lane*(1-blend)+line*blend
      let v=d.pace*this.line.sample(d.at+d.speed*.35).limit
      const playerAhead=gap<0&&gap> -32
      if(this.time>d.until)d.passing=0
      if(Math.abs(gap)<8)target=d.lane
      // Pick the inside before turn-in only if the attacker is still
      // behind. Keep the player's current lane free when side by side.
      else if(gap>8&&gap<25&&a.speed/3.6>d.speed+1&&Math.abs(entry)>.22)
        target=Math.sign(entry)*2.5
      if(playerAhead&&Math.abs(d.lane-lateral)<2.55){
        target=lateral>0?-3:3
        v=Math.min(v,a.speed/3.6+Math.max(0,-gap-8)*1.3)
      }
      if(Math.abs(gap)<5.5)this.passingSide=Math.sign(d.lane-lateral)
      if(gap>5&&gap<40)a.dynamics.draft=Math.max(a.dynamics.draft,clamp(1-Math.abs(lateral-d.lane)/2.6)*clamp((40-gap)/35))
      // Follow slower traffic with a speed-dependent margin. Check both
      // lanes before moving out to pass, keeping a full car length clear.
      let nearestCar=Infinity,pass=0
      for(const o of this.drivers){
        if(o===d)continue
        const delta=o.at-d.at
        if(delta>0&&delta<36&&Math.abs(o.lane-d.lane)<2.42){
          const cap=o.speed+(delta-7-.18*d.speed)*.85
          if(delta<nearestCar&&cap<v&&Math.abs(gap)>14){
            nearestCar=delta
            pass=o.lane>0?-3.15:3.15
          }
          v=Math.min(v,Math.max(0,cap))
        }
      }
      if(!d.passing&&pass){
        d.passing=pass
        d.until=this.time+2.4
      }
      if(d.passing&&Math.abs(gap)>24)target=d.passing
      if(Math.abs(gap)<24&&Math.abs(d.lane-lateral)<2.7){
        const side=Math.abs(d.lane-lateral)>.45?Math.sign(d.lane-lateral):lateral>0?-1:1
        target=clamp(lateral+side*3.1,-3.9,3.9)
      }
      const slew=clamp(2.1*(target-d.lane),-3.05,3.05)
      d.across+=clamp(slew-d.across,-dt*7.5,dt*7.5)
      let next=clamp(d.lane+d.across*dt,-4,4)
      // Reserve room for closing speed as well as body length. A driver
      // may always move away from an existing overlap after contact.
      const hold=(lane:number,delta:number,speed:number)=>{
        if(Math.abs(delta)>8+Math.min(8,Math.max(0,(d.speed-speed)*Math.sign(delta))*.6))return
        const space=Math.abs(lane-d.lane)
        if(Math.abs(lane-next)<Math.min(2.65,space))next=d.lane
      }
      hold(lateral,-gap,a.speed/3.6)
      for(const o of this.drivers)if(o!==d)hold(o.lane,o.at-d.at,o.speed)
      if(next===d.lane)d.across=0
      d.lane=next
      d.speed=Math.max(0,d.speed+clamp(v-d.speed,-dt*15,dt*(10.6-.087*d.speed)*d.pace))
      const before=d.at
      d.at+=d.speed*dt
      for(const o of this.drivers)if(o!==d&&o.at>before&&Math.abs(o.lane-d.lane)<2.06&&o.at-d.at<5.55){
        d.at=o.at-5.55;d.speed=Math.min(d.speed,o.speed)
      }
      this.place(d)
      if(Math.abs(gap)<9){
        const q=d.car.dynamics.path,x=q.x,z=q.z
        const hit=contact(a,d.car)
        d.at+=-(q.x-x)*Math.cos(q.heading)+(q.z-z)*Math.sin(q.heading)
        d.lane+=clamp((q.x-x)*Math.sin(q.heading)+(q.z-z)*Math.cos(q.heading),-.2,.2)
        d.speed=Math.max(0,d.car.dynamics.longitudinal)
        if(hit>1.2&&this.time>this.nextContact){this.hits++;this.nextContact=this.time+.6}
      }
      if(d.at>=lap&&!Number.isFinite(d.finish))d.finish=this.time-(d.at-lap)/Math.max(1,d.speed)
      if(Math.abs(d.at-s)<Math.abs(nearest))nearest=d.at-s
    }
    if(Number.isFinite(nearest))this.bestGap=nearest
    this.rank=1+this.drivers.filter(r=>Number.isFinite(this.playerTime)?r.finish<=Math.min(this.time,this.playerTime):r.at>s).length
    if(this.time>=this.playerTime)this.finish(this.rank===1?'won':'lost')
  }
}
