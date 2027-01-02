import {DrivePath,roadAngle} from './drive-path.ts'
import type {RailImpact} from './barrier.ts'
import {Contact,clamp} from './contact.ts'
import type {Compound} from './service.ts'

// Generic loaded car and dry tyre assumptions, not team setup data.
// All forces are in N, velocities in m/s, angles in radians.
export const mass=806
const weight=mass*9.81,frontShare=.46,cgHeight=.294,airDensity=1.2
export class Dynamics {
  yaw=0
  barrierImpact=0
  longitudinal=0
  sideSpeed=0
  ax=0
  ay=0
  frontSlip=0
  rearSlip=0
  spin=0
  frontLock=0
  rearLock=0
  runoff=0
  kerb=0
  wing=0
  draft=0
  // Optional straight-line test rig. Loads and resistance are in N.
  testRig?:{down:number,balance:number,drag:number,flat:number,offsetDrag:number,
    wet?:boolean,patch?:boolean,crosswind?:number,rearPressure?:number,rollMoment?:number,
    frontRightSupport?:number,frontRightToe?:number,rearBrakeExtra?:number}
  driveForce=0
  rearBrake=0
  compound:Compound='soft'
  water=0
  snow=0
  snowfall=0
  // Pedal balance at low speed. Aero-dependent migration stays additive.
  brakeBias=.60
  readonly tyres=[new Contact(true,1),new Contact(true,-1),new Contact(false,1),new Contact(false,-1)]
  ready=false
  get drivenSpeed(){return (this.tyres[2].rim+this.tyres[3].rim)*.5}
  get frontDistance(){return (this.tyres[0].travel+this.tyres[1].travel)*.5}
  get rearDistance(){return (this.tyres[2].travel+this.tyres[3].travel)*.5}
  readonly path:DrivePath
  constructor(path=new DrivePath(3.4)){this.path=path}
  reset(fresh=true){
    this.ax=this.ay=this.longitudinal=this.sideSpeed=this.yaw=0
    this.spin=this.frontSlip=this.rearSlip=this.frontLock=this.rearLock=0
    this.driveForce=this.rearBrake=this.runoff=this.kerb=this.draft=0
    this.ready=false
    this.barrierImpact=0
    for(const tyre of this.tyres)tyre.reset(fresh,this.compound)
    this.path.reset()
  }
  clearOdometer(){
    this.barrierImpact=0
    for(const tyre of this.tyres)tyre.travel=0
  }
  hitBarrier(hit:RailImpact){
    const c=Math.cos(this.path.heading),s=Math.sin(this.path.heading)
    let vx=-c*this.longitudinal+s*this.sideSpeed,vz=s*this.longitudinal+c*this.sideSpeed
    const closing=Math.max(0,vx*hit.nx+vz*hit.nz)
    // Normal velocity is absorbed with a tiny rebound. A glancing hit
    // scrubs tangential speed; it never adds kinetic energy.
    const retain=clamp(1-closing*.012,.52,1)
    vx=(vx-closing*1.08*hit.nx)*retain
    vz=(vz-closing*1.08*hit.nz)*retain
    this.longitudinal=-c*vx+s*vz
    this.sideSpeed=s*vx+c*vz
    this.yaw*=.28
    this.barrierImpact=Math.max(this.barrierImpact,closing,.3)
  }
  step(h:number,speed:number,rack:number,drive:number,overrun:number,brake:number,straight:boolean){
    const path=this.path,base=path.wheelbase,b=base*frontShare,a=base-b
    path.course?.update(path.x)
    const w=this.yaw,v=this.sideSpeed,u=this.ready?this.longitudinal:speed
    this.wing+=clamp(+straight-this.wing,-h*3.5,h*3.5)
    const q=.5*airDensity*u*u
    const rig=this.testRig
    // A close tow reduces both drag and cornering load in the duel.
    const down=rig?.down??(u>0?q*(3.48-1.36*this.wing)*(1-.14*this.draft):0)
    const drag=rig?.drag??q*(1.23-.34*this.wing)*(1-.18*this.draft)
    const transfer=mass*this.ax*cgHeight/base
    const total=weight+down
    const normalF=clamp(weight*frontShare+down*(rig?rig.balance*.01:.425-.025*this.wing)-transfer,.13*total,.87*total)
    const normalR=total-normalF
    const roll=mass*this.ay*cgHeight+(rig?.rollMoment??0)
    const brakeDemand=brake*(15900+.73*down+46*speed)
    const bias=clamp(this.brakeBias,.52,.65)-.05*clamp(u/85)
    const requestF=brakeDemand*bias,requestR=brakeDemand*(1-bias)*(rig?.rearPressure??1)+(u>0?overrun:0)*(1-.72*brake)+(rig?.rearBrakeExtra??0)
    const [fl,fr,rl,rr]=this.tyres
    if(!this.ready){
      for(const tyre of this.tyres)tyre.rim=u
      this.ready=true
    }
    // Viscous differential coupling moves torque from the faster rear wheel
    // to the slower one. Opposite contributions sum to zero at the axle.
    const coupling=clamp((rr.rim-rl.rim)*1050,-Math.abs(drive)*.38,Math.abs(drive)*.38)
    const cos=Math.cos(path.heading),sin=Math.sin(path.heading)
    let forceX=0,forceY=0,moment=rig?-Math.sign(u)*rig.offsetDrag*path.halfTrack[0]:0
    this.runoff=this.kerb=0
    for(const tyre of this.tyres){
      const {front,side}=tyre
      const half=path.halfTrack[front?0:1]
      const axle=front?normalF:normalR
      const nominal=clamp(axle*.5-side*roll*(front?.52:.48)/(2*half),.02*axle,.98*axle)
      // Preserve axle-total vertical load while the failed right-front
      // support unloads. The other front contact carries its share.
      const support=front?(rig?.frontRightSupport??1):1
      const load=front?(side<0?nominal*support:nominal+(axle-nominal)*(1-support)):nominal
      // Local axes point forward and left. Project the actual wheel centre
      // into the same ground tile the renderer uses, even on a split surface.
      const x=front?a:-b,y=side*half,fromOrigin=(front?base:0)-path.rearOffset
      const surface=rig?Math.abs(path.z+fromOrigin*sin+y*cos):path.width(path.x-fromOrigin*cos+y*sin,path.z+fromOrigin*sin+y*cos)
      const angle=front?roadAngle(rack,side,base,2*half)+(tyre===fr?(rig?.frontRightToe??0):0):0
      const sa=Math.sin(angle),ca=Math.cos(angle)
      const localX=u-w*y,localY=v+w*x
      // Short standing-water patch, only on the right of the test lane.
      // Evaluate each contact in world coordinates, including the axle delay.
      const station=-path.x+fromOrigin*cos-y*sin
      const wet=rig?.wet?1:rig?.patch?
        clamp((station-46)/6)*clamp((96-station)/7)*clamp((.12-path.z-fromOrigin*sin-y*cos)/.42):0
      const surfaceGrip=1-wet*(.25+.27*clamp(Math.abs(localX)/88))
      tyre.step(h,localX*ca+localY*sa,localY*ca-localX*sa,load,surface,
        front?0:drive*.5+side*coupling,(front?requestF:requestR)*.5,this.compound,tyre===fr&&rig?rig.flat:0,surfaceGrip,this.water,this.snow)
      this.runoff+=tyre.runoff*.25
      this.kerb=Math.max(this.kerb,tyre.kerb)
      const fx=tyre.fx*ca-tyre.fy*sa,fy=tyre.fx*sa+tyre.fy*ca
      forceX+=fx;forceY+=fy
      moment+=x*fy-y*fx
    }
    this.driveForce=drive
    this.rearBrake=requestR
    this.frontSlip=(fl.angle+fr.angle)*.5
    this.rearSlip=(rl.angle+rr.angle)*.5
    const rollingSign=Math.sign(u||drive||1)
    this.spin=Math.max(0,rl.slip*rollingSign,rr.slip*rollingSign)
    this.frontLock=clamp(-Math.min(fl.slip*rollingSign,fr.slip*rollingSign))
    this.rearLock=clamp(-Math.min(rl.slip*rollingSign,rr.slip*rollingSign))
    const rollingForce=weight*(.014+this.runoff*.065+.008*this.kerb)
    const ax=(forceX-Math.sign(u)*drag-rollingForce*u/Math.max(.1,speed))/mass
    const relative=(rig?.crosswind??0)*cos-v
    const windSide=.5*airDensity*1.8*(rig?.crosswind?Math.hypot(u,relative):speed)*relative
    const ay=(forceY+windSide-rollingForce*v/Math.max(.1,speed))/mass
    const inertia=mass*(base*.39)**2
    // Rotate the velocity vector into the new body frame. Use ground
    // speed, not just the forward component, for the near-rest blend:
    // a sideways car still has kinetic energy and may roll backwards.
    const k=clamp((speed-2)/6),blend=k*k*(3-2*k)
    const x=u+ax*h,y=v+ay*h
    const rolling=x*Math.tan(-rack*.30)/base
    const dynamic=w+((moment-.78*windSide)/inertia-w*.58)*h
    this.yaw=rolling+(dynamic-rolling)*blend
    const turn=(w+this.yaw)*.5*h
    const ct=Math.cos(turn),st=Math.sin(turn)
    this.longitudinal=x*ct+y*st
    this.sideSpeed=b*rolling+(y*ct-x*st-b*rolling)*blend
    if(speed<2&&!drive&&(u*this.longitudinal<=0||Math.abs(this.longitudinal)<.002)){
      this.longitudinal=this.sideSpeed=this.yaw=0
    }
    let next=Math.hypot(this.longitudinal,this.sideSpeed)
    const rollingAy=rolling*this.longitudinal
    const actualY=rollingAy+(ay-rollingAy)*blend
    const loadLag=1-Math.exp(-h*27)
    this.ax+=((next===0?0:ax)-this.ax)*loadLag
    this.ay+=(actualY-this.ay)*loadLag
    const forward=(u+this.longitudinal)*.5*h,side=(v+this.sideSpeed)*.5*h
    const hit=path.integrate(forward,side,turn,b)
    if(hit){this.hitBarrier(hit);next=Math.hypot(this.longitudinal,this.sideSpeed)}
    if(!next&&!drive)for(const tyre of this.tyres)tyre.rim=0
    return next
  }
}
