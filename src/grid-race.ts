import {Duel,contact} from './duel.ts'
import {Bench,StartLights} from './bench.ts'
import {type TeamID} from './teams.ts'
import {rosterWithout,identity,paceFactor,type Identity,type PerformanceMode} from './race-roster.ts'
import {AiTyres} from './ai-tyres.ts'
import {clamp} from './contact.ts'
import {RaceLine,type Level} from './race-line.ts'
import {gridPace,gridAcceleration,newDriverPace} from './grid-driver.ts'

const carLength=5.55, sideGap=2.06
const angle=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
export type GridDriver={car:Bench,id:TeamID,number:number,at:number,lane:number,across:number,
  intent:'line'|'attack'|'defend',target:number,until:number,defenceLock:number,speed:number,pace:number,reaction:number,
  aggression:number,reserve:number,deploy:boolean,finish:number,tyres:AiTyres,travel:number,wheelTravel:[number,number,number,number],steer:number}
export type Traffic={driver?:GridDriver,at:number,lane:number,speed:number}
type Plan={d:GridDriver,at:number,lane:number,across:number,speed:number,step:number,curve:number,oldHeading:number,oldLane:number,oldAt:number,oldSpeed:number}
export class GridRace extends Duel{
  readonly drivers:GridDriver[]=[]
  readonly packLine:RaceLine
  // Player advice is based on a conservative steering/braking envelope that
  // completes the same routes, not the computer pack's difficulty handicap.
  readonly guidance:RaceLine
  readonly difficulty
  readonly laps:number
  readonly performance:PerformanceMode
  readonly playerNumber:number
  readonly playerTeam:TeamID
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
  constructor(a:Bench,b:Bench,level:Level,id:TeamID,slot=12,options:{laps?:number,count?:number,number?:number,second?:Identity,performance?:PerformanceMode}={}){
    super(a,b,level)
    this.laps=clamp(Math.round(options.laps??1),1,10)
    this.performance=options.performance??'equal'
    this.playerTeam=id
    this.playerNumber=identity(id,options.number).number
    const count=options.count??21,total=count+(options.second?2:1)
    this.start=this.rank=clamp(Math.round(slot),1,total)
    a.setPerformance(this.performance==='equal',paceFactor(id,this.performance))
    this.difficulty=gridPace[level]
    this.packLine=new RaceLine(this.line.course,level,this.difficulty)
    this.guidance=new RaceLine(this.line.course,'pro',{lateral:11.4,aero:.00045,braking:10.1,brakeAero:.0006,cap:90})
    const human=identity(id,this.playerNumber)
    const order=rosterWithout(options.second?[human,options.second]:[human],this.line.course.route.seed,count)
    for(let i=1;i<=total;i++){
      if(i===this.start||options.second&&i===2)continue
      const {id:code,number}=order.shift()!
      const skill=newDriverPace(i,this.line.course.route.seed,this.difficulty)
      const lane=i%2?2.35:-2.35
      const d:GridDriver={car:new Bench(code),id:code,number,at:(this.start-i)*8,lane,across:0,intent:'line',target:lane,
        until:0,defenceLock:0,speed:0,...skill,deploy:false,finish:Infinity,tyres:new AiTyres(number),travel:0,wheelTravel:[0,0,0,0],steer:0}
      d.pace*=paceFactor(code,this.performance)
      d.car.dynamics.path.course=this.line.course
      this.place(d);this.drivers.push(d)
    }
    if(!options.second)a.dynamics.path.z=this.start%2?2.35:-2.35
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
  private place(d:GridDriver){
    const h=this.packLine.sample(d.at),p=d.car.dynamics.path
    p.x=h.x+d.lane*Math.sin(h.heading);p.z=h.z+d.lane*Math.cos(h.heading)
    p.heading=h.heading+Math.atan2(d.across,Math.max(10,d.speed))
    d.car.speed=3.6*d.speed
    d.car.dynamics.longitudinal=Math.hypot(d.speed,d.across)
    d.car.dynamics.sideSpeed=0
  }
  // Route target choice considers other cars equally, including the player.
  // A single legal defensive move is committed *before* overlap, never a
  // reactive swerve out of the way or into an attacker already alongside.
  private plan(d:GridDriver,traffic:Traffic[],dt:number):Plan{
    const p=this.difficulty,step=clamp(this.time-d.reaction,0,dt)
    const here=this.packLine.sample(d.at),near=this.packLine.sample(d.at+10+.32*d.speed)
    const far=this.packLine.sample(d.at+29+1.1*d.speed)
    const turn=Math.sin(near.heading-here.heading),entry=Math.sin(far.heading-near.heading)
    const apex=clamp(13*turn-5*entry,-2.85,2.85)
    const trafficLane=apex+Math.sign(d.lane)*1.3*(1-Math.abs(apex)/2.85)
    const blend=clamp((this.time-1.15)/2.7)
    let target=d.lane*(1-blend)+trafficLane*blend
    const start=d.at,lane=d.lane,speed=d.speed,oldHeading=d.car.dynamics.path.heading
    const lap=this.line.course.lap
    const others=traffic.filter(o=>o.driver!==d).map(o=>({...o,at:o.at+Math.round((start-o.at)/lap)*lap}))
    const front=others.filter(o=>o.at>start&&o.at-start<Math.max(60,p.anticipate)&&Math.abs(o.lane-lane)<2.28).sort((a,b)=>a.at-b.at)[0]
    const rear=others.filter(o=>o.at<start&&start-o.at<32&&Math.abs(o.lane-lane)<3.9).sort((a,b)=>b.at-a.at)[0]
    const ahead=front?front.at-start:Infinity
    const tow=front?clamp((43-ahead)/33)*clamp(1-Math.abs(front.lane-lane)/2.3)*clamp((speed-15)/35):0
    const brakingMargin=2+(1-d.aggression)*4
    const {water,snow,snowfall}=this.player.dynamics
    d.tyres.decide(start,speed,lane,d.across,water,lap,lap*this.laps,step,this.time,snow,snowfall)
    const grip=d.tyres.getGrip(water,speed,snow)
    d.car.dynamics.compound=d.tyres.compound
    let cap=Math.min(p.cap,this.packLine.sample(d.at+Math.max(3,speed*.16+brakingMargin)).limit*d.pace*Math.sqrt(grip))
    // A dirty-air correction slows an immediately following car in a turn,
    // while the same tow helps acceleration in the straight.
    cap*=1-.055*tow*clamp(Math.abs(turn)*4)
    const straight=Math.abs(here.curve)<.0008&&Math.abs(turn)<.12&&Math.abs(entry)<.15
    const headway=carLength+1.4+speed*p.headway
    const blocked=!!front&&ahead<p.anticipate&&(cap>front.speed+1||speed-front.speed>1.25)
    const clear=(wanted:number)=>{
      const shift=.34+Math.abs(wanted-lane)/p.slew
      for(const o of others){
        const delta=o.at-start,projected=delta+(o.speed-speed)*shift
        // If we might cross their lane, consider both present and predicted
        // longitudinal separation. Do not swap across a door-to-door car.
        const crosses=o.lane>=Math.min(lane,wanted)-1.96&&o.lane<=Math.max(lane,wanted)+1.96
        const margin=carLength+1.1+Math.min(6,Math.max(0,(speed-o.speed)*Math.sign(delta))*.32)
        const separating=(wanted-o.lane)*(lane-o.lane)>0&&Math.abs(wanted-o.lane)>Math.abs(lane-o.lane)+.3&&Math.abs(wanted-o.lane)>2.25
        if(crosses&&!separating&&((Math.abs(delta)<margin)||(Math.abs(projected)<margin)||(delta*projected<0)))return false
        if(Math.abs(o.lane-wanted)<2.25&&delta<0&&projected> -(carLength+2.4))return false
      }
      return true
    }
    const score=(wanted:number)=>{
      if(!clear(wanted))return -Infinity
      let room=70
      for(const o of others){
        const delta=o.at-start
        if(delta>0&&Math.abs(o.lane-wanted)<2.25)room=Math.min(room,delta+(o.speed-speed)*.85)
      }
      return room-Math.abs(wanted-lane)*1.2-Math.abs(wanted-apex)*(straight?.1:1.1)
    }
    if(d.intent==='attack'&&blocked&&Math.abs(d.target-lane)>.18)d.until=Math.max(d.until,this.time+.8)
    if(d.intent!=='line'&&this.time>=d.until)d.intent='line'
    if(!d.tyres.pitting&&d.intent==='line'&&(blend>.48||this.time>.3&&front&&front.speed<2)&&blocked){
      // Select the best open lane. Do not wait until the front wings touch.
      const lanes=[-4.4,0,4.4].filter(v=>Math.abs(v-lane)>2.22||front&&Math.abs(v-front.lane)>2.4&&Math.abs(v-lane)>.25)
      lanes.sort((a,b)=>score(b)-score(a))
      const best=lanes[0]
      if(best!==undefined&&score(best)>Math.max(ahead+2,10)){
        d.intent='attack';d.target=best;d.until=this.time+2.6+d.aggression*1.3
      }
    }
    if(!d.tyres.pitting&&d.intent==='line'&&p.defend&&blend>.6&&rear&&this.time>d.defenceLock&&start-rear.at>8&&start-rear.at<p.anticipate*.58&&rear.speed>speed+1.4){
      const wanted=clamp(straight?rear.lane:Math.sign(entry||turn||rear.lane)*2.65,-3.45,3.45)
      if(Math.abs(wanted-lane)>.48&&clear(wanted)){
        d.intent='defend';d.target=wanted;d.until=this.time+2.2;d.defenceLock=this.time+7
      }
    }
    if(d.intent!=='line')target=d.target
    if(d.tyres.pitting){
      // Work into the marked right-margin strip using existing traffic
      // clearance, then keep the lane committed throughout the timed stop.
      const pitLane=d.tyres.lane
      if(Math.abs(lane-pitLane)<.16||clear(pitLane))target=pitLane
      else target=lane
      if(d.tyres.phase==='service'||d.tyres.phase==='exit'){d.intent='line'}
      cap=Math.min(cap,d.tyres.cap(start,speed,grip))
    }
    if(step<=0)return {d,at:start,lane,across:0,speed:0,step:0,curve:here.curve,oldHeading,oldLane:lane,oldAt:start,oldSpeed:speed}
    // If the car in front is still in our lane, respect a braking-distance
    // envelope; accelerate once there is genuinely room in the other lane.
    const drag=gridAcceleration(speed,p,d.pace,0,tow)
    const braking=(p.braking+Math.min(8,p.brakeAero*speed*speed))*grip
    if(front){
      const follow=Math.max(0,front.speed+(ahead-headway)*(blocked?.7:.89))
      const stopping=Math.sqrt(Math.max(0,front.speed**2+2*braking*Math.max(0,ahead-carLength-.2)))
      const creeping=d.intent==='attack'&&clear(d.target)&&speed<3&&Math.abs(d.target-lane)>.18
      cap=Math.min(cap,Math.min(creeping?Math.max(follow,1.9):follow,stopping))
    }
    d.deploy=!d.tyres.pitting&&straight&&speed>43&&d.reserve>.002&&cap>speed+.65&&(d.intent!=='line'||(ahead>carLength+1&&ahead<24&&tow>.15))
    const burst=d.deploy?Math.min(1,d.reserve*5/step):0
    d.reserve=clamp(d.reserve-burst*step/5+(cap<speed-3?step*.027:0),0,p.energy)
    const acceleration=burst?gridAcceleration(speed,p,d.pace,burst,tow):drag
    const desiredAccel=clamp((cap-speed)*3.1,-braking,acceleration)
    const nextSpeed=Math.max(0,speed+step*desiredAccel)
    let slew=clamp(2.3*(target-lane),-p.slew,p.slew)
    // No lateral snapping at zero speed or in the first metres after lights out.
    slew*=clamp(speed/12)
    let across=d.across+clamp(slew-d.across,-step*6.2,step*6.2)
    let nextLane=clamp(lane+across*step,-4.4,4.4)
    for(const o of others){
      const delta=o.at-start
      if(Math.abs(delta)>carLength+1.7+Math.min(7,Math.max(0,(speed-o.speed)*Math.sign(delta))*.62))continue
      if(Math.abs(o.lane-nextLane)<Math.min(2.32,Math.abs(o.lane-lane))){nextLane=lane;across=0;break}
    }
    const metres=(speed+nextSpeed)*.5*step,arc=metres/clamp(1-here.curve*(lane+nextLane)*.5,.87,1.13)
    return {d,at:start+arc,lane:nextLane,across,speed:nextSpeed,step,curve:here.curve,oldHeading,oldLane:lane,oldAt:start,oldSpeed:speed}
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
    if(Math.abs(this.timer.progress+(crossed?lap:0)-last)>Math.max(14,dt*135)||h.distance>18||this.time>420*this.laps){
      this.finish('out');return
    }
    if(crossed&&this.timer.number>this.laps&&!Number.isFinite(this.playerTime))this.playerTime=this.time-this.timer.elapsed+this.penalty
    const s=this.timer.progress+(this.timer.number-1)*lap
    const lateral=(p.x-h.x)*Math.sin(h.heading)+(p.z-h.z)*Math.cos(h.heading)
    this.hint=this.guidance.sample(s+Math.max(10,a.speed*.14)).limit*3.6
    this.passingSide=0;a.dynamics.draft=0
    this.advancePack(dt,[{at:s,lane:lateral,speed:a.speed/3.6}],true)
    this.rank=1+this.drivers.filter(r=>Number.isFinite(this.playerTime)?r.finish<=Math.min(this.time,this.playerTime):r.at>s).length
    if(this.time>=this.playerTime)this.finish(this.rank===1?'won':'lost')
  }
  // The multiplayer host runs this once; clients receive/interpolate its snapshots.
  sharedStep(dt:number,elapsed:number,humans:Traffic[]){
    this.time=Math.max(this.time,elapsed)
    this.advancePack(dt,humans,false)
  }
  private advancePack(dt:number,humans:Traffic[],contactPlayer:boolean){
    const a=this.player,lap=this.line.course.lap,s=humans[0]?.at??0,lateral=humans[0]?.lane??0
    let nearest=Infinity
    const traffic:Traffic[]=[...humans,...this.drivers.map(d=>({driver:d,at:d.at,lane:d.lane,speed:d.speed}))]
    const plans=this.drivers.map(d=>this.plan(d,traffic,dt))
    // Simultaneous AI decisions from the same snapshot, then nose-to-tail
    // separation in track order. This removes the old grid-index update bias.
    const placed:Plan[]=[]
    for(const n of [...plans].sort((a,b)=>b.at-a.at)){
      for(const o of placed){
        if(Math.abs(o.lane-n.lane)<sideGap&&o.at-n.at<carLength){
          n.at=Math.max(n.oldAt,Math.min(n.at,o.at-carLength))
          // A tiny pre-existing overlap can be resolved backwards instead of
          // allowing a train of cars to occupy the same track coordinate.
          if(o.at-n.at<carLength)n.at=o.at-carLength
          n.speed=Math.min(n.speed,o.speed)
        }
      }
      placed.push(n)
    }
    for(const plan of plans){
      const {d,step,oldHeading,oldLane,oldAt}=plan
      d.at=plan.at;d.lane=plan.lane;d.across=plan.across;d.speed=plan.speed
      this.place(d)
      const turn=angle(d.car.dynamics.path.heading,oldHeading)
      d.car.dynamics.yaw=step>0?turn/step:0
      const travelled=Math.hypot(Math.max(0,d.at-oldAt)*clamp(1-plan.curve*(oldLane+d.lane)*.5,.87,1.13),d.lane-oldLane)
      d.travel+=travelled
      d.tyres.run(travelled,d.speed,step>0?(d.speed-plan.oldSpeed)/step:0,plan.curve,a.dynamics.water,a.dynamics.snow)
      for(const w of d.car.dynamics.tyres)w.wear=d.tyres.wear
      for(let i=0;i<4;i++)d.wheelTravel[i]+=Math.max(0,travelled-turn*(i%2?-1:1)*.77)
      const steer=travelled>.002?-Math.atan(d.car.dynamics.path.wheelbase*turn/travelled)/.30:0
      d.steer+=clamp(clamp(steer,-1,1)-d.steer,-dt*6,dt*6)
      const gap=d.at-s
      if(contactPlayer&&Math.abs(gap)<7.25){
        const q=d.car.dynamics.path,x=q.x,z=q.z
        const hit=contact(a,d.car)
        d.at+=-(q.x-x)*Math.cos(q.heading)+(q.z-z)*Math.sin(q.heading)
        d.lane+=clamp((q.x-x)*Math.sin(q.heading)+(q.z-z)*Math.cos(q.heading),-.2,.2)
        d.speed=Math.max(0,d.car.dynamics.longitudinal)
        if(hit>1.2&&this.time>this.nextContact){this.hits++;this.nextContact=this.time+.6}
      }
      if(Math.abs(gap)<5.5&&Math.abs(d.lane-lateral)<4.3)this.passingSide=Math.sign(d.lane-lateral)
      if(gap>5.55&&gap<43)a.dynamics.draft=Math.max(a.dynamics.draft,clamp(1-Math.abs(lateral-d.lane)/2.6)*clamp((43-gap)/37.5)*clamp((a.speed-30)/90))
      if(d.at>=lap*this.laps&&!Number.isFinite(d.finish))d.finish=this.time-(d.at-lap*this.laps)/Math.max(1,d.speed)
      if(Math.abs(d.at-s)<Math.abs(nearest))nearest=d.at-s
    }
    if(Number.isFinite(nearest))this.bestGap=nearest
  }
}
