import {slowFactors} from './rolling.ts'

// One sample per grid cell of travel, including the extra journey around
// the car. Coordinates start at the inlet, increasing towards the exit.
export const cell=.03,profileSize=384
// Bulk momentum balance in model seconds: du/dt = -a*u - b*u².
// Effective circuit losses (1/s, 1/m), illustrative, not a facility fit.
const a=4.2,b=.064,spinUp=480
export function coast(kmh:number,seconds:number){
  const u=kmh/3.6
  const loss=-Math.expm1(-a*seconds)
  const extra=b*u/a*loss
  return {speed:kmh*Math.exp(-a*seconds)/(1+extra),distance:Math.log1p(extra)/b}
}

export class Atmosphere{
  private powered=true
  get fan(){return this.powered}
  set fan(on:boolean){
    if(this.powered&&!on){this.cutoff=this.speed;this.running=false}
    this.powered=on
  }
  fog=true
  paused=false
  phase={value:0}
  age={value:0}
  air={value:1}
  opacity={value:1}
  speed=240
  private running=true
  private cutoff=0
  get energy(){return !this.fan&&this.cutoff>0?(this.speed/this.cutoff)**2:0}
  get changing(){return this.fan?!this.running:this.speed>0}

  readonly profile=new Uint8Array(profileSize).fill(255)
  revision=0
  private base=new Float32Array(profileSize).fill(1)
  private current=new Float32Array(profileSize).fill(1)
  private shift=0
  private uniform=true

  set(fan:boolean,fog:boolean,speed=240){
    this.cutoff=0
    this.fan=this.running=fan
    this.fog=fog
    this.paused=false
    this.speed=fan?speed:0
    this.air.value=fan?1:0
    this.fill()
  }
  private fill(){
    const value=Number(this.fog)
    this.base.fill(value)
    this.current.fill(value)
    this.profile.fill(255*value)
    this.revision++
    this.opacity.value=value
    this.shift=0
    this.uniform=true
  }
  toggleFog(){
    this.fog=!this.fog
    // Snapshot on an inlet change only. Resampling every rendered frame
    // would diffuse a short puff differently at 30, 60 and 144 Hz.
    this.base.set(this.current)
    this.shift=0
    this.uniform=false
  }
  private transport(distance:number,dt:number){
    if(this.uniform)return
    this.shift+=distance/cell
    if(this.shift>=profileSize)return this.fill()
    const target=Number(this.fog)
    const offset=Math.floor(this.shift),f=this.shift-offset
    const stationary=!this.fan&&this.speed<7
    const diffusion=stationary?dt*(this.fog?.8:.52):0
    let complete=true,visible=false,sum=0
    for(let i=0;i<profileSize;i++){
      const j=i-offset
      let c=j<0?target:this.base[j]*(1-f)+(j===0?target:this.base[j-1])*f
      // Still-air mode lets the cloud diffuse locally. Never fill a moving
      // gap from the outlet, even on a fast off/on/off sequence.
      if(stationary)c+=Math.sign(target-c)*Math.min(diffusion,Math.abs(target-c))
      this.current[i]=c
      if(c!==target)complete=false
      // A short mixing length smooths only the displayed edge.
      sum+=c-(i>=10?this.current[i-10]:0)
      this.profile[i]=Math.round(255*Math.max(0,Math.min(1,sum/Math.min(i+1,10))))
      if(this.profile[i])visible=true
    }
    if(complete)return this.fill()
    if(stationary){this.base.set(this.current);this.shift=0}
    this.opacity.value=Number(visible)
    this.revision++
  }
  selectSpeed(speed:number){
    if(this.fan&&this.running)this.speed=speed
  }
  step(dt:number,speed:number,slowFactor:number=slowFactors[1]){
    if(this.paused||dt<=0)return false
    const initial=this.speed
    let distance=0
    if(!this.fan){
      // The same clock drives dissipation, tracer displacement and playback.
      const state=coast(initial,dt/slowFactor)
      this.speed=state.speed<.001?0:state.speed
      distance=state.distance
      this.running=false
    }else if(!this.running){
      const t=Math.min(dt,Math.abs(speed-initial)/spinUp)
      this.speed=t===dt?initial+Math.sign(speed-initial)*spinUp*t:speed
      distance=((initial+this.speed)*.5*t+this.speed*(dt-t))/(3.6*slowFactor)
      this.running=this.speed===speed
    }else{
      this.speed=speed
      distance=speed*dt/(3.6*slowFactor)
    }
    this.phase.value+=distance
    this.age.value+=dt
    // Ease only the stretching of the billows, never reverse path delays.
    const stretch=Math.min(1,this.speed/40)
    this.air.value+=Math.sign(stretch-this.air.value)*Math.min(dt*1.2,Math.abs(stretch-this.air.value))
    this.transport(distance,dt)
    return this.opacity.value>0
  }
}
