import {clamp,surfaceWeatherGrip} from './contact.ts'
import {suggestedTyre,serviceBay} from './race-weather.ts'
import type {Compound} from './service.ts'

// AI uses a light, deterministic approximation of the same tyre-water
// crossover as the player's contact solver, not an independent instantaneous
// best-tyre multiplier. Distances and degradation rates are educational.
export type AiPitPhase='race'|'queued'|'approach'|'service'|'exit'
const life:Record<Compound,number>={soft:18000,medium:24000,hard:32000,intermediate:17500,wet:15500,snow:12500}
const optimum:Record<Compound,number>={soft:1,medium:1,hard:.975,intermediate:.985,wet:.96,snow:.65}
const PIT_LANE=-3.35
const crossover=(tyre:Compound,water:number,snow:number):Compound=>{
  if(snow>.53)return 'snow'
  if(tyre==='snow')return snow>.32?'snow':suggestedTyre(water)
  if(tyre==='wet')return water<.46?water<.17?'medium':'intermediate':'wet'
  if(tyre==='intermediate')return water>.73?'wet':water<.13?'medium':'intermediate'
  return water>.68?'wet':water>.31?'intermediate':tyre
}

export class AiTyres {
  compound:Compound='medium'
  next:Compound='medium'
  wear=0
  stops=0
  phase:AiPitPhase='race'
  stopAt=Infinity
  private started=false
  private wait=0
  private candidate?:Compound
  private changedAt=-Infinity
  private serviceTime=0
  private readonly box:number
  private readonly duration:number
  constructor(number:number){this.box=58+(number%6)*8;this.duration=2.95+(number%6)*.095}
  get pitting(){return this.phase==='approach'||this.phase==='service'||this.phase==='exit'}
  get remaining(){return this.phase==='service'?Math.max(0,this.duration-this.serviceTime):0}
  get lane(){return PIT_LANE}
  getGrip(water:number,speed:number,snow=0){
    return surfaceWeatherGrip(this.compound,water,speed,snow)*optimum[this.compound]*(1-.09*this.wear-.20*clamp((this.wear-.7)/.3)**2)
  }
  start(water:number,snow=0,snowfall=0){
    if(this.started)return
    this.started=true
    this.compound=this.next=snowfall>.35?'snow':suggestedTyre(water,snow)
  }
  private queue(at:number,lap:number,finish:number,target:Compound,speed:number){
    let box=Math.floor(at/lap)*lap+this.box
    // No first-corner/one-frame switch: choose the next feasible bay after
    // normal driving and enough distance for gradual lane change and braking.
    const room=Math.max(185,speed*2.65)
    if(box-at<room)box+=lap
    if(box+120>=finish)return false
    this.stopAt=box;this.next=target;this.phase='queued'
    return true
  }
  private defer(lap:number,finish:number){
    this.stopAt+=lap
    if(this.stopAt+120>=finish){this.phase='race';this.stopAt=Infinity}
    else this.phase='queued'
  }
  decide(at:number,speed:number,lane:number,across:number,water:number,lap:number,finish:number,dt:number,elapsed:number,snow=0,snowfall=0){
    this.start(water,snow,snowfall)
    const target=this.compound==='snow'&&snowfall>.35?'snow':crossover(this.compound,water,snow)
    // A brief damp patch/numerical wobble does not make everyone pit. A
    // blocked bay is retried next lap rather than stopping outside the box.
    if(target!==this.candidate){this.candidate=target;this.wait=0}
    else this.wait+=dt
    if(this.phase==='race'&&at>130&&elapsed-this.changedAt>25){
      const newTyre=target!==this.compound&&this.wait>3.5
      if(newTyre||this.wear>.74)this.queue(at,lap,finish,newTyre?target:this.compound,speed)
    }
    if(this.phase==='queued'){
      if(target!==this.compound&&this.wait>3.5)this.next=target
      // Slicks on a soaked circuit need a much longer braking approach.
      const needed=Math.max(225,speed*speed/(2*Math.max(2.3,6.9*this.getGrip(water,speed,snow)))+75)
      if(this.stopAt-at<=needed)this.phase='approach'
    }
    if(this.phase==='approach'){
      // Make an informed call before jacking up if weather has already
      // crossed back; the committed lane/stop remains physically unchanged.
      if(target!==this.compound&&this.wait>3.5)this.next=target
      // If the driver did not find the pit strip in time, continue racing;
      // never stop in a live lane just to satisfy the strategy.
      const relative=at-(this.stopAt-this.box),inside=serviceBay(relative,lane).box
      if(at>this.stopAt+2.5||this.stopAt-at<11&&Math.abs(lane-PIT_LANE)>.69){this.defer(lap,finish);return}
      if(inside&&Math.abs(at-this.stopAt)<2.6&&speed<.10&&Math.abs(across)<.15){
        this.phase='service';this.serviceTime=0
      }
    }
    if(this.phase==='service'){
      this.serviceTime+=dt
      if(this.serviceTime>=this.duration){
        this.compound=this.next;this.wear=0;this.stops++;this.phase='exit';this.changedAt=elapsed
      }
    }
    if(this.phase==='exit'&&at-(this.stopAt-this.box)>118){this.phase='race';this.stopAt=Infinity}
  }
  cap(at:number,speed:number,grip:number){
    if(this.phase==='service')return 0
    if(this.phase==='exit')return 80/3.6
    if(this.phase!=='approach')return Infinity
    const entry=this.stopAt-this.box+12
    const available=Math.max(0,this.stopAt-at-.18)
    const braking=Math.max(1.9,6.6*grip)
    const stop=Math.sqrt(2*braking*available)
    const limiter=Math.sqrt((80/3.6)**2+2*braking*Math.max(0,entry-at))
    // At low speed, hold an exponential crawl to a signed parked target.
    return Math.min(stop,limiter,available<2?available*1.7:Infinity,Math.max(speed+36,36))
  }
  run(distance:number,speed:number,accel:number,curve:number,water:number,snow=0){
    if(this.phase==='service'||distance<=0)return
    const lateral=Math.min(2.5,Math.abs(curve)*speed*speed/9.81)
    const slip=1+Math.abs(accel)*.045+lateral*.18
    const wrong=this.compound==='snow'?1+2.2*(1-snow):(this.compound==='wet'||this.compound==='intermediate')?1+1.3*(1-water)**2:1+.95*water
    this.wear=clamp(this.wear+distance/life[this.compound]*slip*wrong)
  }
}
