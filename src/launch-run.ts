import {MathUtils} from 'three'
import {Bench} from './bench.ts'

const {smoothstep,clamp}=MathUtils
const braking=.535,runway=154

// Drive the camera by distance. Only the braking zone is automatic.
export class LaunchRun {
  readonly car:Bench
  travel=0
  progress=0
  pedal=0
  charge=0
  private approach=0
  get done(){return this.progress>=1}
  get arriving(){return this.progress>=braking}
  constructor(id:ConstructorParameters<typeof Bench>[0]){
    this.car=new Bench(id)
    this.car.straight=true
  }
  tick(dt:number,holding:boolean){
    const b=this.car
    for(let left=dt;left>1e-9&&!this.done;){
      const h=Math.min(left,1/120)
      left-=h
      const t=this.progress,gas=holding&&!this.arriving
      // Release cuts drive immediately. Stored charge drains in real time
      // and lets a second squeeze pick up from the remaining level.
      this.charge=clamp(this.charge+h*(gas?1/1.10:-1/1.65),0,1)
      if(!gas)b.throttle=0
      const brake=this.arriving?clamp(this.approach/295,.35,1)*.657*smoothstep(t,braking,.622)*
        (1-.54*smoothstep(t,.765,.912))*clamp(b.speed/16,.29,1):0
      const before=b.speed
      b.step(h*(this.arriving?2.5:3.4),gas ? .34+.66*this.charge : 0,brake,0)
      this.pedal=b.throttle
      this.travel+=h*(before+b.speed)/7.2
      if(this.arriving)this.progress=Math.min(1,t+h/7.5)
      else{
        const u=Math.min(1,this.travel/runway)
        this.progress=braking*(.47*Math.sqrt(u)+.53*u)
        if(this.arriving)this.approach=b.speed
      }
    }
  }
}
