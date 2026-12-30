import {clamp} from './contact.ts'
import {mass} from './dynamics.ts'

export class Pursuit {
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
  deploy=false
  time=0
  tow=0
  draftTime=0
  result?:'pass'|'contact'|'lost'|'edge'|'finish'
  constructor(span:number,gap:number,kmh:number){
    this.span=span;this.separation=span+gap
    this.speed=this.rival=kmh/3.6
  }
  get clearGap(){return Math.abs(this.separation)-this.span}
  get offset(){return this.z-this.rivalZ}
  get active(){return this.deploy&&this.energy>0}
  advance(dt:number,gas:number,brake:number,steer:number,pressure:number){
    if(this.result||(!this.time&&!gas))return
    // Use the leading car's sampled dynamic pressure to estimate the
    // following car's drag relief. The effect decays as its nose pulls out.
    const deflection=clamp((1-pressure)*.46,0,.24)*clamp((this.separation-2)/3)
    this.tow=deflection
    if(deflection>.05)this.draftTime+=dt
    const steps=Math.ceil(dt*120)
    for(let i=0;i<steps&&!this.result;i++){
      const h=dt/steps
      this.time+=h
      const boost=this.active&&gas>.1
      if(boost)this.energy=Math.max(0,this.energy-h*gas/2.45)
      const accel=(v:number,power:number,drag:number)=>(
        Math.min(15000,power/Math.max(8,v))-.6*v*v*drag-125)/mass
      const target=-steer*3.75
      const lateral=clamp((target-this.vy)*8,-14,14)
      const dv=accel(this.speed,gas*(452000+(boost?124000:0)),(boost?.87:1.08)*(1-deflection))
      const next=Math.max(0,this.speed+h*(dv-28*brake-.023*Math.abs(lateral)))
      const lead=this.rival+h*accel(this.rival,467000,1.055)
      const move=(this.speed+next)*h*.5,ahead=(this.rival+lead)*h*.5
      this.position+=move;this.opponent+=ahead
      this.speed=next;this.rival=lead
      // One early, smooth defensive move. No lateral sweep when alongside.
      if(this.separation>this.span+1.2&&this.opponent<245){
        const progress=clamp((this.opponent-92)/135)
        this.rivalZ=.9*progress*progress*(3-2*progress)
      }
      const z=this.z+(this.vy+.5*h*lateral)*h
      this.vy+=h*lateral
      const d=this.separation+ahead-move
      if(Math.abs(d)<this.span&&Math.abs(z-this.rivalZ)<2.06){
        this.result='contact'
        break
      }
      this.z=z;this.separation=d
      if(Math.abs(z)>4.15)this.result='edge'
      else if(this.separation< -this.span-1)this.result='pass'
      else if(d>this.span+26)this.result='lost'
      else if(this.position>800)this.result='finish'
    }
  }
}
