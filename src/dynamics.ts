import {DrivePath,roadWidth} from './drive-path.ts'
import type {Compound} from './service.ts'

const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n))
const gravity=9.81
// Generic loaded car and dry tyre assumptions, not team setup data.
// All forces are in N, velocities in m/s, angles in radians.
const mass=806,weight=mass*gravity,frontShare=.46,cgHeight=.294,airDensity=1.2
const rubber={soft:1,medium:.974,hard:.949}

// Sum left and right contact patches with lateral load transfer. The more
// heavily loaded tyre gains less grip than the light tyre loses.
function capacity(load:number,transfer:number,mu:number){
  const half=load/2,delta=Math.min(half*.94,Math.abs(transfer))
  const tyre=(n:number)=>n*Math.pow(Math.max(450,n)/2000,-.115)
  return mu*(tyre(half-delta)+tyre(half+delta))
}
function lateralForce(slip:number,available:number,longitudinal:number,stiffness:number){
  const max=Math.sqrt(Math.max(0,available**2-longitudinal**2))
  // Saturating force, with a gentle fall-off beyond peak slip angle.
  return -max*Math.tanh(slip*stiffness)*(1-.13*clamp((Math.abs(slip)-.125)/.28))
}

export class Dynamics {
  yaw=0
  sideSpeed=0
  ax=0
  ay=0
  frontSlip=0
  rearSlip=0
  spin=0
  frontLock=0
  rearLock=0
  runoff=0
  frontDistance=0
  rearDistance=0
  rotation=0
  cross=0
  wing=0
  driveForce=0
  rearBrake=0
  compound:Compound='soft'
  readonly path:DrivePath
  constructor(path=new DrivePath(3.4)){this.path=path}
  reset(){
    this.ax=this.ay=this.sideSpeed=this.yaw=0
    this.spin=this.frontSlip=this.rearSlip=this.frontLock=this.rearLock=0
    this.driveForce=this.rearBrake=this.runoff=0
    this.clearOdometer()
    this.path.reset()
  }
  clearOdometer(){
    this.frontDistance=this.rearDistance=this.rotation=this.cross=0
  }
  step(h:number,u:number,rack:number,drive:number,overrun:number,brake:number,straight:boolean){
    const base=this.path.wheelbase,b=base*frontShare,a=base-b
    const w=this.yaw,v=this.sideSpeed
    this.wing+=clamp(+straight-this.wing,-h*3.5,h*3.5)
    const q=.5*airDensity*u*u
    const down=q*(3.48-1.36*this.wing),drag=q*(1.23-.34*this.wing)
    const transfer=mass*this.ax*cgHeight/base
    const total=weight+down
    const normalF=clamp(weight*frontShare+down*(.425-.025*this.wing)-transfer,.13*total,.87*total)
    const normalR=total-normalF
    const roll=mass*this.ay*cgHeight/1.56
    this.runoff=clamp((roadWidth(this.path.x,this.path.z)-5.6)/1.05)
    const mu=rubber[this.compound]*(1-.43*this.runoff)
    const f=capacity(normalF,.52*roll,1.78*mu)
    const r=capacity(normalR,.48*roll,1.94*mu)
    // Demand and available tyre forces differ. Use a speed-dependent brake
    // map and a small rear overrun torque when the engine is coupled.
    const brakeDemand=brake*(15000+.5*down+55*u)
    const bias=.595-.048*clamp(u/85)
    const requestF=brakeDemand*bias,requestR=brakeDemand*(1-bias)+overrun
    const delta=-rack*.30
    const sa=Math.sin(delta),ca=Math.cos(delta)
    const vyF=v+a*w,vyR=v-b*w
    const speedF=Math.max(3,u*ca+vyF*sa)
    this.frontSlip=Math.atan2(vyF*ca-u*sa,speedF)
    this.rearSlip=Math.atan2(vyR,Math.max(3,u))
    // Combined-slip envelope. Steering takes a share of the contact patch.
    // Keep some lateral reserve during braking and initial wheelspin.
    const reserveF=.98*Math.sqrt(1-(.88*Math.tanh(this.frontSlip*13))**2)
    const reserveR=.97*Math.sqrt(1-(.82*Math.tanh(this.rearSlip*15))**2)
    const fxF=-Math.min(requestF,f*reserveF)
    this.rearBrake=Math.min(requestR,r*reserveR)
    this.driveForce=Math.min(drive,r*reserveR)
    const fxR=this.driveForce-this.rearBrake
    const fyF=lateralForce(this.frontSlip,f,fxF,12.8)
    const fyR=lateralForce(this.rearSlip,r,fxR,18.6)
    const lateralF=fxF*sa+fyF*ca
    const resistance=drag+weight*(.014+this.runoff*.065)
    const ax=(fxR+fxF*ca-fyF*sa-resistance)/mass
    const inertia=mass*(base*.39)**2
    const next=Math.max(0,u+(ax+w*v)*h)
    // Blend to rolling geometry near rest where a slip angle becomes singular.
    const k=clamp((next-3)/6),blend=k*k*(3-2*k)
    const rolling=next*Math.tan(delta)/base
    // Lateral aerodynamic force acts behind the mass centre. Yaw damping
    // accounts for finite tyre contact patches absent on a single track.
    const windSide=-.5*airDensity*1.8*Math.hypot(u,v)*v
    const dynamic=w+((a*lateralF-b*fyR-.78*windSide)/inertia-w*.58)*h
    const ay=(lateralF+fyR+windSide)/mass
    this.yaw=rolling+(dynamic-rolling)*blend
    this.sideSpeed=b*rolling+(v+(ay-w*u)*h-b*rolling)*blend
    const rollingAy=rolling*next
    const actualY=rollingAy+(ay-rollingAy)*blend
    const loadLag=1-Math.exp(-h*27)
    this.ax+=((next===0?0:ax)-this.ax)*loadLag
    this.ay+=(actualY-this.ay)*loadLag
    // Slip ratios affect wheel rotation, distinct from body translation.
    const slipLag=1-Math.exp(-h*35)
    const moving=clamp(next/2)
    this.spin+=(moving*clamp((drive/r-.72)*.29,0,.32)-this.spin)*slipLag
    this.frontLock+=(moving*clamp((requestF/(f*reserveF)-.86)*.78,0,.83)-this.frontLock)*slipLag
    this.rearLock+=(moving*clamp((requestR/(r*reserveR)-.9)*.67,0,.74)-this.rearLock)*slipLag
    const forward=(u+next)*.5*h,side=(v+this.sideSpeed)*.5*h,turn=(w+this.yaw)*.5*h
    this.path.integrate(forward,side,turn,b)
    this.rotation+=turn
    this.cross+=side
    this.frontDistance+=forward*(1-this.frontLock)
    this.rearDistance+=forward*(1+this.spin-this.rearLock)
    return next
  }
}
