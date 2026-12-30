import type {Compound} from './service.ts'

export const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n))

// Educational dry-tyre curves. Temperatures, heat capacities, life and
// friction coefficients are illustrative, not supplier or team measurements.
const rubber={
  soft:  {mu:1,   optimum:92, life:5.5e6},
  medium:{mu:.975,optimum:96, life:7.2e6},
  hard:  {mu:.95, optimum:100,life:9.4e6}
}
export class Contact {
  // Rim speed = angular velocity times rolling radius, in m/s. This lets
  // the solver use equivalent translational inertia J/r² and forces in N.
  rim=0
  travel=0
  slip=0
  angle=0
  load=0
  grip=0
  fx=0
  fy=0
  runoff=0
  kerb=0
  temperature=75
  core=75
  wear=0
  private sliding=0
  private readonly inertia:number
  readonly front:boolean
  readonly side:number
  constructor(front:boolean,side:number){
    this.front=front;this.side=side
    this.inertia=front?13:29
  }
  reset(fresh:boolean){
    this.rim=this.travel=this.slip=this.angle=this.load=this.grip=0
    this.fx=this.fy=this.runoff=this.kerb=this.sliding=0
    if(fresh){this.temperature=this.core=75;this.wear=0}
  }
  step(h:number,speed:number,sideways:number,normal:number,offset:number,drive:number,brake:number,compound:Compound,flat=0){
    this.load=normal
    this.runoff=clamp((offset-5.65)/.65)
    this.kerb=clamp((.4-Math.abs(offset-5.17))/.12)
    const road=1-.27*this.runoff-.135*this.kerb
    const rubberType=rubber[compound]
    const diff=this.temperature-rubberType.optimum
    const window=1-Math.min(.32,(diff>0?.000093:.00006)*diff**2)
    const condition=1-.09*this.wear-.20*clamp((this.wear-.7)/.3)**2
    // Vertical load sensitivity and a lower sliding coefficient beyond peak.
    const grip=this.grip=normal*(this.front?1.78:2.14)*Math.pow(Math.max(450,normal)/2000,-.115)*
      road*rubberType.mu*window*condition*(1-.24*this.sliding)*(1-.76*flat)
    const denom=Math.max(3,Math.abs(speed))
    this.angle=Math.atan2(sideways,denom)
    const y=-this.angle*(this.front?13:18.6)*(1-.43*flat)
    const stiffness=18
    const prev=this.rim
    // Keep the rotating state in nominal-radius units through a puncture.
    // Speed at the contact patch is ωr, and road torque is Fx times r.
    const radius=1-.20*flat
    const powerOn=(prev+h*drive/this.inertia)*radius
    const width2=(denom/stiffness)**2*(1+y*y)
    // Evaluate the road torque at zero rotation first. The brake opposes
    // impending motion and may hold a wheel still, including in a spin.
    const impulse=h*grip*radius*radius/this.inertia
    const atRest=powerOn+impulse*speed/Math.sqrt(width2+speed*speed)
    const stopping=h*brake*radius/this.inertia
    const free=powerOn-Math.sign(atRest)*stopping
    // Backward Euler in the rolling direction. For a combined-slip brush
    // F_x = grip*x/sqrt(1+x²+y²), solve for |rim - speed|. The monotone
    // bracket remains stable at launch and when the wheel starts rolling again.
    const demand=free-speed,mag=Math.abs(demand)
    let lo=Math.max(0,mag-impulse),hi=mag
    for(let i=0;i<14&&hi-lo>.00001;i++){
      const s=(lo+hi)*.5
      if(s+impulse*s/Math.sqrt(width2+s*s)<mag)lo=s
      else hi=s
    }
    // Excess braking torque is carried by the stationary disc, never by a
    // fictitious backwards rotation. Unloaded wheels spin up independently.
    const patch=Math.abs(atRest)<=stopping?0:speed+Math.sign(demand)*(lo+hi)*.5
    this.rim=patch/radius
    this.slip=(patch-speed)/denom
    const x=this.slip*stiffness
    const scale=grip/Math.sqrt(1+x*x+y*y)
    this.fx=x*scale
    this.fy=y*scale
    this.sliding+=(clamp((Math.sqrt(x*x+y*y)-2.25)/7)-this.sliding)*(1-Math.exp(-h*46))
    this.travel+=(prev+this.rim)*h*.5

    // Two thermal masses. Slip work is dissipated at the tread, rolling
    // losses heat the carcass, and air speed increases convective cooling.
    const slipWork=Math.max(0,this.fx*(patch-speed)-this.fy*sideways)
    const rolling=normal*Math.abs(speed)*.012
    const conduction=(this.temperature-this.core)*95
    const cooling=(this.temperature-28)*(6+.28*Math.abs(speed))
    this.temperature+=h*(.49*slipWork+.28*rolling-conduction-cooling)/3250
    this.core+=h*(conduction+.52*rolling-8*(this.core-28))/13700
    this.wear=clamp(this.wear+h*(slipWork+.19*rolling)*(1+clamp(diff/35,0,2))/rubberType.life)
  }
}
