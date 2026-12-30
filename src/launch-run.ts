import {MathUtils} from 'three'
import {Bench} from './bench.ts'

const {smoothstep,clamp}=MathUtils
export const duration=7.5

// Camera time is independent of engine time. Holding the pedal selects the
// straight-line power map. Letting go hands the car back to the auto run.
export class LaunchRun {
  readonly car:Bench
  // Metres at playback speed. Simulation time is compressed in the film,
  // but the moving road and wheels share the dashboard speed and shutter.
  travel=0
  progress=0
  pedal=0
  private approach=0
  get done(){return this.progress>=1}
  constructor(id:ConstructorParameters<typeof Bench>[0]){
    this.car=new Bench(id)
  }
  tick(dt:number,holding:boolean){
    const b=this.car
    for(let left=dt;left>0&&!this.done;){
      const h=Math.min(left,1/120)
      left-=h
      const t=this.progress
      this.pedal+=((holding?1:0)-this.pedal)*(1-Math.exp(-h*8))
      const push=this.pedal*(1-smoothstep(t,.45,.57))
      this.progress=clamp(t+h*(1+.21*push)/duration,0,1)
      b.straight=push>.36
      const coast=smoothstep(t,.488,.565)
      if(t<.565)this.approach=b.speed
      const brake=clamp(this.approach/295,.68,1)*.666*smoothstep(t,.566,.645)*(1-.56*smoothstep(t,.765,.912))*clamp(b.speed/16,.29,1)
      const before=b.speed
      b.step(h*(2.45+.94*push),(.91+.09*push)*(1-coast),brake,0)
      this.travel+=h*(before+b.speed)/7.2
    }
  }
}
