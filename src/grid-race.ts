import {Duel,contact} from './duel.ts'
import {Bench,StartLights} from './bench.ts'
import {teams,type TeamID} from './teams.ts'
import {clamp} from './contact.ts'
import type {Level} from './race-line.ts'

type Driver={car:Bench,id:TeamID,at:number,lane:number,speed:number,pace:number,reaction:number,finish:number}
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
  constructor(a:Bench,b:Bench,level:Level,id:TeamID){
    super(a,b,level)
    this.start=this.rank=level==='club'?22:level==='sport'?12:1
    const order=teams.flatMap(t=>[t.id,t.id]).filter((v,i,all)=>v!==id||i!==all.indexOf(id))
    for(let i=1;i<=22;i++){
      if(i===this.start)continue
      const code=order.splice((i*7+this.line.course.route.seed)%order.length,1)[0]
      const d={car:new Bench(code),id:code,at:(this.start-i)*8,lane:i%2?2.35:-2.35,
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
    p.heading=h.heading
    d.car.speed=3.6*d.speed
    d.car.dynamics.longitudinal=d.speed
    d.car.dynamics.sideSpeed=d.car.dynamics.yaw=0
  }
  step(dt:number){
    if(!this.green||this.result)return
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
      let target=d.lane
      let v=d.pace*this.line.sample(d.at+d.speed*.35).limit
      const playerAhead=gap<0&&gap> -32
      if(playerAhead&&Math.abs(d.lane-lateral)<2.55){
        target=lateral>0?-2.35:2.35
        v=Math.min(v,a.speed/3.6+Math.max(0,-gap-8)*1.3)
      }
      if(Math.abs(gap)<5.5)this.passingSide=Math.sign(d.lane-lateral)
      if(gap>5&&gap<40)a.dynamics.draft=Math.max(a.dynamics.draft,clamp(1-Math.abs(lateral-d.lane)/2.6)*clamp((40-gap)/35))
      // Follow slower traffic with a speed-dependent margin. Check both
      // lanes before moving out to pass, keeping a full car length clear.
      let room=true
      for(const o of this.drivers){
        if(o===d)continue
        const delta=o.at-d.at
        if(Math.abs(delta)<13&&Math.abs(o.lane-target)<2.45)room=false
        if(delta>0&&delta<31&&Math.abs(o.lane-d.lane)<2.35){
          const cap=o.speed+(delta-7-.18*d.speed)*.85
          if(cap<v&&Math.abs(gap)>16&&Math.abs(d.lane)>2)target=-Math.sign(d.lane)*2.35
          v=Math.min(v,Math.max(0,cap))
        }
      }
      if(room||Math.abs(target-d.lane)<.5){
        const next=d.lane+clamp(target-d.lane,-dt*2.4,dt*2.4)
        const blocked=this.drivers.some(o=>o!==d&&Math.abs(o.at-d.at)<7&&Math.abs(o.lane-next)<2.2)
        if(!blocked)d.lane=next
      }
      d.speed=Math.max(0,d.speed+clamp(v-d.speed,-dt*15,dt*(10.6-.087*d.speed)*d.pace))
      const before=d.at
      d.at+=d.speed*dt
      for(const o of this.drivers)if(o!==d&&o.at>before&&Math.abs(o.lane-d.lane)<2.06&&o.at-before>=5.55&&o.at-d.at<5.55){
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
