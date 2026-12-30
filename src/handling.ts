import {Dynamics,mass} from './dynamics.ts'
import {DrivePath} from './drive-path.ts'
import {clamp} from './contact.ts'

export type Setup={front:number,wing:number,ride:number,stiff:number}
export const neutral:Setup={front:0,wing:0,ride:0,stiff:100}
export type Fault='wing'|'tyre'|'floor'
// Illustrative coefficient-area curves, independent of the wind tunnel bake.
// All dimensions in SI except ride (mm) and speed (km/h).
export function load(speed:number,c:Setup,loss=0,fault?:Fault){
  const v=speed/3.6,q=.5*1.2*v*v
  const front=1.21+.044*c.front-.35*c.wing
  const rear=1.55-.72*c.wing
  const base=2.42-.0018*(c.ride-3)**2
  const f=front*(1-(fault==='wing'?.34*loss:0)),b=base*(1-(fault==='floor'?.57*loss:0))
  const drag=q*(.94+.014*c.front-.22*c.wing+(fault==='floor'?.15:fault==='wing'?.08:0)*loss)+(fault==='tyre'?loss*1600*Math.min(1,v/8):0)
  const down=q*(f+rear+b),balance=100*(f+.43*b)/(f+rear+b)
  const compression=down/(1060*c.stiff/100)
  return {down,drag,balance,compression}
}
export function stopDistance(speed:number,c:Setup){
  let d=0
  for(let v=speed/3.6;v>.01;){
    const {down,drag}=load(v*3.6,c)
    const a=(1.56*(mass*9.81+down)+drag)/mass
    const next=Math.max(0,v-a*.01)
    d+=(v+next)*.005;v=next
  }
  return d
}

export const faultTime=300
export const sampleMs=4
export {mass}
const dt=sampleMs/1000
const ramp=(n:number)=>{n=clamp(n);return n*n*(3-2*n)}
export type PathSample=ReturnType<typeof load>&{
  v:number,x:number,z:number,yaw:number,loss:number,a:number,braking:number,
  decel:number,slip:number,steer:number,travel:number,flatTravel:number,vertical:number,
  fl:number,rl:number,rr:number,side:number,rate:number,lock:number,temp:number,markFL:number,markRL:number,markRR:number
}

// Both the demonstration and the driver's attempt advance this solver. The
// first 300 ms are a constant-speed approach so the fault point is repeatable.
export class Recovery {
  readonly frames:PathSample[]=[]
  readonly car:Dynamics
  readonly fault:Fault
  private bounce=0
  private vertical=0
  private steer=0
  private pedal=0
  private travel=0
  private speed:number
  constructor(speed:number,fault:Fault,base=3.4,track=1.55,rearTrack=track,rearX=base*.5){
    this.fault=fault
    this.car=new Dynamics(new DrivePath(base,rearX,track,rearTrack))
    this.speed=speed/3.6
    const p=load(speed,neutral)
    for(let i=0;i<=faultTime/sampleMs;i++){
      const x=this.travel=i*dt*this.speed
      this.frames.push({...p,v:this.speed,x,z:0,yaw:0,loss:0,a:0,braking:0,decel:0,slip:0,steer:0,
        travel:x,flatTravel:x,vertical:0,fl:x,rl:x,rr:x,side:0,rate:0,lock:0,temp:75,markFL:0,markRL:0,markRR:0})
    }
    this.car.path.x=-this.travel
    for(const tyre of this.car.tyres)tyre.travel=this.travel
  }
  get last(){return this.frames[this.frames.length-1]}
  step(brake:number,rack:number){
    if(!this.speed)return this.last
    const {car:d,fault}=this
    const a=(this.frames.length*sampleMs-faultTime)/1000
    const loss=ramp(a/(fault==='tyre'?.215:fault==='wing'?.065:.14))
    const flat=fault==='tyre'?loss:0
    const p=load(this.speed*3.6,neutral,loss,fault)
    // Added drag at the damaged side is already in p.drag. Only its moment
    // about the CG is added separately. Right-front drag turns the nose right.
    const offsetDrag=flat?flat*1600*clamp(this.speed/8):
      .6*this.speed**2*loss*(fault==='wing'?.08:.055)
    d.testRig={...p,flat,offsetDrag}
    this.steer+=clamp(rack-this.steer,-2.2*dt,2.2*dt)
    this.pedal+=clamp(brake-this.pedal,-dt*10,dt*6)
    const v=d.step(dt,this.speed,this.steer,0,0,this.pedal,false)
    const decel=(this.speed-v)/dt
    this.travel+=(this.speed+v)*dt*.5
    this.speed=v
    const bump=fault==='floor'?.027*Math.sin(Math.min(1,a/.082)*Math.PI):0
    this.bounce+=dt*(3100*(bump-this.vertical)-41*this.bounce)
    this.vertical+=dt*this.bounce
    const [fl,fr,rl,rr]=d.tyres
    const frame={...p,v,x:-d.path.x,z:d.path.z,yaw:d.path.heading,loss,a,braking:this.pedal,
      decel,slip:-fr.slip,steer:-this.steer*.30,travel:this.travel,flatTravel:fr.travel,
      fl:fl.travel,rl:rl.travel,rr:rr.travel,vertical:this.vertical,side:d.sideSpeed,rate:d.yaw,
      lock:Math.max(d.frontLock,d.rearLock),temp:fr.temperature,
      markFL:-fl.slip,markRL:-rl.slip,markRR:-rr.slip}
    this.frames.push(frame)
    return frame
  }
}
export function incident(speed:number,fault:Fault,delay=.52,base=3.4,track=1.55,rearTrack=track,rearX=base*.5){
  const run=new Recovery(speed,fault,base,track,rearTrack,rearX)
  while(run.last.v&&run.frames.length<4000){
    const f=run.last,a=(run.frames.length*sampleMs-faultTime)/1000
    const react=ramp((a-delay)/.215)
    const correction=1.26*f.yaw+.52*f.rate+.62*f.side/Math.max(6,f.v)+.026*f.z
    run.step(react*(.66+.21*clamp(f.v/86)),react*clamp(correction,-.34,.34)*ramp(f.v/7))
  }
  return run.frames
}
export function atTime(frames:PathSample[],ms:number){
  const t=Math.max(0,Math.min(ms/sampleMs,frames.length-1))
  const i=Math.floor(t),a=frames[i],b=frames[i+1]
  if(i===t||!b)return a
  const result={...a}
  for(const key of Object.keys(a) as (keyof PathSample)[])result[key]+=(b[key]-a[key])*(t-i)
  return result
}
