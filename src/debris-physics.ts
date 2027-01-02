import {Quaternion,Vector3} from 'three'

// Deterministic rigid-body subset for detached geometry. SI units; one body
// with a box inertia tensor, anisotropic projected drag, impulsive contact
// against the ground and optional moving chassis/tyre collision proxies.
// Coefficients are illustrative; there is no measured team crash dataset.
export type DebrisSpec={size:Vector3,mass:number,cd:number,restitution:number,friction:number,pressureOffset:Vector3,support?:readonly Vector3[]}
export type DebrisState={position:Vector3,velocity:Vector3,rotation:Quaternion,omega:Vector3,
  groundHits:number,carHits:number,grounded:boolean,impactSpeed:number,distance:number}
export type DebrisObstacle={centre:Vector3,half:Vector3,rotation:Quaternion,velocity:Vector3}
const UP=new Vector3(0,1,0)
export const debrisDt=1/250
const GROUND=-.006
const EPS=1e-8
function clone(s:DebrisState):DebrisState{
  return {...s,position:s.position.clone(),velocity:s.velocity.clone(),rotation:s.rotation.clone(),omega:s.omega.clone()}
}
export class DebrisBody{
  readonly state:DebrisState
  readonly corners:Vector3[]=[]
  readonly inverseInertia:Vector3
  private airForce=new Vector3()
  private angularStep=new Quaternion()
  private invRotation=new Quaternion()
  private tmp=new Vector3()
  private tangent=new Vector3()
  private impulse=new Vector3()
  private normal=new Vector3()
  private relative=new Vector3()
  private contact=new Vector3()
  private local=new Vector3()
  private axis=new Vector3()
  private groundCooldown=0
  private carCooldown=0
  readonly spec:DebrisSpec
  constructor(spec:DebrisSpec,position:Vector3,rotation:Quaternion,vehicleVelocity:Vector3,kick:Vector3,kickPoint:Vector3){
    this.spec=spec
    const {size,mass}=spec
    this.inverseInertia=new Vector3(
      12/(mass*(size.y**2+size.z**2)),12/(mass*(size.x**2+size.z**2)),12/(mass*(size.x**2+size.y**2)))
    if(spec.support?.length)this.corners.push(...spec.support.map(p=>p.clone()))
    else for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
      this.corners.push(new Vector3(x,y,z).multiply(size))
    this.state={position:position.clone(),velocity:vehicleVelocity.clone(),rotation:rotation.clone(),omega:new Vector3(),
      grounded:false,groundHits:0,carHits:0,impactSpeed:0,distance:0}
    // Kick is the local velocity change from the structural release, not
    // the original car speed. A displaced impulse gives angular momentum.
    const j=kick.clone().applyQuaternion(rotation).multiplyScalar(mass)
    this.applyImpulse(j,kickPoint.clone().applyQuaternion(rotation))
  }
  private invertInertia(v:Vector3){
    const rot=this.state.rotation
    return v.applyQuaternion(this.invRotation.copy(rot).invert()).multiply(this.inverseInertia).applyQuaternion(rot)
  }
  private applyImpulse(j:Vector3,r:Vector3){
    const s=this.state
    s.velocity.addScaledVector(j,1/this.spec.mass)
    s.omega.add(this.invertInertia(this.tmp.crossVectors(r,j)))
  }
  private effectiveMass(r:Vector3,direction:Vector3){
    return 1/this.spec.mass+this.invertInertia(this.tmp.crossVectors(r,direction)).cross(r).dot(direction)
  }
  private contactImpulse(r:Vector3,n:Vector3,pointVelocity:Vector3,restitution:number,mu:number){
    const s=this.state
    this.relative.crossVectors(s.omega,r).add(s.velocity).sub(pointVelocity)
    const closing=-this.relative.dot(n)
    if(closing<=EPS)return 0
    const j=closing*(1+(closing>.55?restitution:0))/Math.max(EPS,this.effectiveMass(r,n))
    this.applyImpulse(this.impulse.copy(n).multiplyScalar(j),r)
    this.relative.crossVectors(s.omega,r).add(s.velocity).sub(pointVelocity)
    this.tangent.copy(this.relative).addScaledVector(n,-this.relative.dot(n))
    const speed=this.tangent.length()
    if(speed>EPS){
      this.tangent.divideScalar(speed)
      const drag=Math.min(mu*j,speed/Math.max(EPS,this.effectiveMass(r,this.tangent)))
      this.applyImpulse(this.impulse.copy(this.tangent).multiplyScalar(-drag),r)
    }
    return closing
  }
  bottom(){
    const s=this.state
    let y=Infinity
    for(const corner of this.corners)y=Math.min(y,this.contact.copy(corner).applyQuaternion(s.rotation).y)
    return y+s.position.y
  }
  kinetic(){
    const s=this.state
    const w=s.omega.clone().applyQuaternion(s.rotation.clone().invert())
    return .5*this.spec.mass*s.velocity.lengthSq()+.5*(w.x**2/this.inverseInertia.x+w.y**2/this.inverseInertia.y+w.z**2/this.inverseInertia.z)
  }
  step(dt:number,wind=new Vector3(),obstacles:readonly DebrisObstacle[]=[]){
    const s=this.state,{mass,size,cd,pressureOffset,friction,restitution}=this.spec
    this.groundCooldown=Math.max(0,this.groundCooldown-dt)
    this.carCooldown=Math.max(0,this.carCooldown-dt)
    const previous=s.position.clone()
    // Project a box onto the actual air-relative velocity. A tumbling
    // broad face experiences much greater resistance than its edge.
    const v=this.airForce.copy(s.velocity).sub(wind),speed=v.length()
    if(speed>EPS){
      this.local.copy(v).divideScalar(speed).applyQuaternion(this.invRotation.copy(s.rotation).invert())
      const area=Math.abs(this.local.x)*size.y*size.z+Math.abs(this.local.y)*size.x*size.z+Math.abs(this.local.z)*size.x*size.y
      const scale=.5*1.2*cd*area*speed
      v.multiplyScalar(-scale)
      // Avoid numerically reversing the relative velocity in a single sample.
      if(v.length()*dt>speed*mass)v.setLength(speed*mass/dt)
      s.velocity.addScaledVector(v,dt/mass)
      this.contact.copy(pressureOffset).applyQuaternion(s.rotation)
      s.omega.addScaledVector(this.invertInertia(this.tmp.crossVectors(this.contact,v)),dt)
    }
    s.velocity.y-=9.81*dt
    const angularDrag=.52+.029*speed
    s.omega.multiplyScalar(Math.exp(-angularDrag*dt))
    // Finite rotation per fixed sample keeps a thin fragment's contact
    // manifold stable even at the upper end of illustrative impact speeds.
    s.omega.clampLength(0,64)
    const omega=s.omega.length()
    if(omega>EPS)s.rotation.premultiply(this.angularStep.setFromAxisAngle(this.axis.copy(s.omega).divideScalar(omega),omega*dt)).normalize()
    s.position.addScaledVector(s.velocity,dt)

    // Check oriented corners against moving chassis and wheel boxes. The
    // car remains an infinite-mass prescribed collider in this experiment.
    // No artificial impulse if a corner is already exiting the proxy.
    for(const obstacle of obstacles){
      let depth=0,best=new Vector3(),direction=new Vector3()
      const inverse=obstacle.rotation.clone().invert()
      for(const corner of this.corners){
        const r=this.contact.copy(corner).applyQuaternion(s.rotation)
        this.local.copy(r).add(s.position).sub(obstacle.centre).applyQuaternion(inverse)
        const dx=obstacle.half.x-Math.abs(this.local.x),dy=obstacle.half.y-Math.abs(this.local.y),dz=obstacle.half.z-Math.abs(this.local.z)
        const pen=Math.min(dx,dy,dz)
        if(pen<=depth)continue
        depth=pen;best.copy(r)
        direction.set(pen===dx?Math.sign(this.local.x)||1:0,pen===dy?Math.sign(this.local.y)||1:0,pen===dz?Math.sign(this.local.z)||1:0)
      }
      if(depth>0){
        direction.applyQuaternion(obstacle.rotation)
        const impact=this.contactImpulse(best,direction,obstacle.velocity,.15,.35)
        s.position.addScaledVector(direction,depth+.001)
        if(impact>.5&&!this.carCooldown){s.carHits++;s.impactSpeed=Math.max(s.impactSpeed,impact);this.carCooldown=.025}
      }
    }

    // Resolve deepest points first. Support, sliding friction, spin transfer
    // and restitution all derive from contact-point velocities and inertia.
    let bottom=this.bottom()
    s.grounded=bottom<=GROUND+.0015
    if(s.grounded){
      let impact=0
      const contacts=this.corners.map(p=>p.clone().applyQuaternion(s.rotation)).sort((a,b)=>a.y-b.y)
      const lowest=contacts[0].y
      // At high speed, most frames have only one point of contact.
      const zero=this.normal.set(0,0,0)
      for(let k=0;k<3;k++)for(const r of contacts){
        if(r.y-lowest>.008)break
        impact=Math.max(impact,this.contactImpulse(r,UP,zero,k===0?restitution:0,friction))
      }
      bottom=this.bottom()
      if(bottom<GROUND)s.position.y+=GROUND-bottom+.0002
      if(impact>.5&&!this.groundCooldown){
        s.groundHits++;s.impactSpeed=Math.max(s.impactSpeed,impact);this.groundCooldown=.035
      }
      // Sliding/rolling contact continues to dissipate kinetic energy;
      // suppress only near-static residual angular/vertical jitter.
      if(Math.abs(s.velocity.y)<.045&&s.velocity.length()<.12&&s.omega.length()<.9){
        s.velocity.set(0,0,0);s.omega.multiplyScalar(.65)
      }
    }
    s.distance+=previous.distanceTo(s.position)
    return s
  }
}

// A single fixed sample history serves both real-time playback and arbitrary
// timeline seeks. Stepping backwards reads existing poses, never integrates
// negative time or emits new random impulses.
export class DebrisFlight{
  readonly history:DebrisState[]
  private body:DebrisBody
  private air:(seconds:number)=>Vector3
  private obstacles:(seconds:number)=>readonly DebrisObstacle[]
  constructor(body:DebrisBody,air:(seconds:number)=>Vector3,
    obstacles:(seconds:number)=>readonly DebrisObstacle[]=()=>[]){
    this.body=body;this.air=air;this.obstacles=obstacles
    this.history=[clone(body.state)]
  }
  at(seconds:number){
    const x=Math.max(0,Math.min(22,seconds))/debrisDt,i=Math.floor(x),f=x-i
    while(this.history.length<=Math.ceil(x)){
      const t=this.history.length*debrisDt
      this.history.push(clone(this.body.step(debrisDt,this.air(t),this.obstacles(t))))
    }
    const a=this.history[i],b=this.history[i+1]
    if(!f||!b)return a
    // Keep discrete impact counters on the earlier fixed sample.
    return {...a,position:a.position.clone().lerp(b.position,f),velocity:a.velocity.clone().lerp(b.velocity,f),
      omega:a.omega.clone().lerp(b.omega,f),rotation:a.rotation.clone().slerp(b.rotation,f)}
  }
}