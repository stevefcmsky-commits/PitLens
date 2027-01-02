import type {Compound} from './service.ts'

export const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n))

// Educational dry-tyre curves. Temperatures, heat capacities, life and
// friction coefficients are illustrative, not supplier or team measurements.
const rubber={
  soft:  {mu:1,   optimum:92, life:5.5e6},
  medium:{mu:.975,optimum:96, life:7.2e6},
  hard:  {mu:.95, optimum:100,life:9.4e6},
  intermediate:{mu:.91,optimum:72,life:5.8e6},
  wet:{mu:.84,optimum:60,life:5.2e6},
  snow:{mu:.66,optimum:12,life:4.6e6}
}
/** Open-loop compound/condition coefficient, before load, slip or surface effects. */
export function rubberCondition(compound:Compound,temperature:number,wear:number){
  const r=rubber[compound],diff=temperature-r.optimum
  const window=1-Math.min(.32,(diff>0?.000093:.00006)*diff**2)
  return r.mu*window*(1-.09*wear-.20*clamp((wear-.7)/.3)**2)
}
// A simplified water-film / tread-channel model. Slicks lose capacity quickly;
// intermediates peak on a drying track and wets retain more grip in standing water.
export function waterGrip(compound:Compound,water:number,speed:number){
  const depth=clamp(water),velocity=clamp(Math.abs(speed)/80)
  if(compound==='wet')return 1-.10*depth-.11*depth*velocity-.12*(1-depth)**2
  if(compound==='intermediate')return 1-.13*depth-.34*depth**2*velocity-.07*(1-depth)**2
  return Math.max(.25,1-depth*(.48+.33*velocity)-.12*depth**2)
}
// A studded tyre restores some traction on packed snow, but is slower and
// wears rapidly on bare asphalt. Grip is never boosted to dry racing levels.
export function surfaceWeatherGrip(compound:Compound,water:number,speed:number,snow=0){
  const cover=clamp(snow),wet=waterGrip(compound,water,speed)
  if(compound==='snow')return (1-.15*clamp(water))*(.70+.30*cover)
  const packed=compound==='wet'||compound==='intermediate'?.33:.18
  return wet*(1-cover*(1-packed))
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
  // Rate of work at the contact patch in watts and perceptible sliding.
  slipWork=0
  scrub=0
  skid=0
  locked=false
  spinning=false
  flatSpot=0
  vibration=0
  private lateral=0
  private phase=0
  private scar=0
  private sliding=0
  private readonly inertia:number
  readonly front:boolean
  readonly side:number
  constructor(front:boolean,side:number){
    this.front=front;this.side=side
    this.inertia=front?13:29
  }
  reset(fresh:boolean,compound:Compound='soft'){
    this.rim=this.travel=this.slip=this.angle=this.load=this.grip=0
    this.fx=this.fy=this.runoff=this.kerb=this.sliding=this.slipWork=this.scrub=this.skid=0
    this.locked=this.spinning=false
    this.lateral=this.vibration=0
    if(fresh){this.temperature=this.core=compound==='snow'?12:75;this.wear=this.flatSpot=this.phase=this.scar=0}
  }
  step(h:number,speed:number,sideways:number,normal:number,offset:number,drive:number,brake:number,compound:Compound,flat=0,surfaceGrip=1,water=0,snow=0){
    this.load=normal
    this.runoff=clamp((offset-5.65)/.65)
    this.kerb=clamp((.4-Math.abs(offset-5.17))/.12)
    const road=1-.27*this.runoff-.135*this.kerb
    const rubberType=rubber[compound]
    const diff=this.temperature-rubberType.optimum
    // Vertical load sensitivity and a lower sliding coefficient beyond peak.
    const grip=this.grip=normal*(this.front?1.78:2.14)*Math.pow(Math.max(450,normal)/2000,-.115)*
      road*surfaceGrip*surfaceWeatherGrip(compound,water,speed,snow)*rubberCondition(compound,this.temperature,this.wear)*(1-.24*this.sliding)*(1-.76*flat)
    const denom=Math.max(3,Math.abs(speed))
    this.angle=Math.atan2(sideways,denom)
    // Relax lateral deformation over a travelled length, with a finite
    // time at low speed. At large slides the tread force aligns with slip
    // velocity instead of continuing to follow the commanded steer angle.
    const relax=1-Math.exp(-h*Math.max(9,Math.abs(speed)/(this.front?.37:.49)))
    this.lateral+=(this.angle-this.lateral)*relax
    const stretch=-this.lateral*(this.front?13:18.6)*(1-.43*flat)
    const transition=clamp((Math.max(Math.abs(this.slip),Math.abs(this.angle))-.17)/.54)
    const blend=transition*transition*(3-2*transition)
    const y=stretch*(1-blend)-18*sideways/denom*blend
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
    this.locked=brake>0&&Math.abs(speed)>2&&Math.abs(patch)<Math.abs(speed)*(this.locked?.16:.045)
    const direction=Math.sign(drive)
    this.spinning=direction!==0&&patch*direction>4&&this.slip*direction>(this.spinning?.15:.24)
    const x=this.slip*stiffness
    const scale=grip/Math.sqrt(1+x*x+y*y)
    this.fx=x*scale
    this.fy=y*scale
    if(!patch&&brake){
      // A locked tyre is a sliding block. Its world-space force opposes
      // the contact velocity regardless of where the steering points.
      const drag=-grip/Math.hypot(.33,speed,sideways)
      this.fx=drag*speed
      this.fy=drag*sideways
      this.lateral=0
    }
    this.sliding+=(clamp((Math.sqrt(x*x+y*y)-2.25)/7)-this.sliding)*(1-Math.exp(-h*46))
    const distance=(prev+this.rim)*h*.5
    this.travel+=distance
    this.phase=(this.phase+distance/.34)%(2*Math.PI)

    // Two thermal masses. Slip work is dissipated at the tread, rolling
    // losses heat the carcass, and air speed increases convective cooling.
    const slipWork=this.slipWork=Math.max(0,this.fx*(patch-speed)-this.fy*sideways)
    const slipSpeed=Math.hypot(patch-speed,sideways)
    const level=clamp((slipSpeed-1)/6)*Math.sqrt(clamp(slipWork/85000))
    const scrub=level*clamp((Math.max(Math.abs(this.slip)*.73,Math.abs(this.angle))-.053)/.13)
    const skid=level*clamp((Math.abs(this.slip)-.22)/.53)
    this.scrub+=(scrub-this.scrub)*(1-Math.exp(-h*(scrub>this.scrub?32:10)))
    this.skid+=(skid-this.skid)*(1-Math.exp(-h*(skid>this.skid?38:12)))
    // Concentrated wear leaves one high spot in the vibration signal
    // per revolution. A service replaces the tyre, a pause does not.
    if(this.locked&&patch===0){
      if(!this.flatSpot)this.scar=this.phase
      this.flatSpot=clamp(this.flatSpot+h*slipWork/340000)
    }
    this.vibration=this.flatSpot*Math.exp(-10*(1-Math.cos(this.phase-this.scar)))*clamp(Math.abs(patch)/14)
    const rolling=normal*Math.abs(speed)*.012
    const conduction=(this.temperature-this.core)*95
    const ambient=28-27*clamp(snow)
    const cooling=(this.temperature-ambient)*(6+.28*Math.abs(speed))*(1+1.6*clamp(water)+2.1*clamp(snow))
    this.temperature+=h*(.49*slipWork+.28*rolling-conduction-cooling)/3250
    this.core+=h*(conduction+.52*rolling-8*(this.core-ambient))/13700
    this.wear=clamp(this.wear+h*(slipWork+.19*rolling)*(1+clamp(diff/35,0,2))*(compound==='snow'?1+(1-clamp(snow))*2.8:compound==='intermediate'||compound==='wet'?1+(1-clamp(water))*1.8:1+.7*clamp(water)+clamp(snow))/rubberType.life)
  }
}
