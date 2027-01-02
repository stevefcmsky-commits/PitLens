import {Mirrors} from './mirrors'
import type {Studio} from './studio'
import * as T from 'three'
import type {Car} from './car'
import {DriverLook} from './driver-look'
import {Seat} from './seat'
import {frontAxle} from './front-axle'
import {Suspension} from './service'

export class Chassis extends Suspension{
  private axles
  private linkages
  lift=0
  frontRightDrop=0
  constructor(private car:Car){
    super()
    this.axles=[car.specimen('front-wheels')!.center,car.specimen('rear-wheels')!.center]
    const pickup=frontAxle[car.team.id]
    this.linkages=car.pieces.filter(p=>p.key.endsWith('-suspension')).map(p=>{
      const front=p.key==='front-suspension'
      const hub=this.axles[front?0:1]
      const inner=front?pickup.rod[2]/1000:Math.max(.07,Math.abs(p.center.z)-p.size.z/2)
      const outer=Math.min(Math.abs(hub.z),Math.abs(p.center.z)+p.size.z/2)
      return {group:p.group,inner,outer,side:p.side,x:hub.x,front}
    })
    car.afterPose=()=>this.apply()
  }
  private apply(){
    const [front,rear]=this.axles
    const pitch=this.pitch*2/(rear.x-front.x),roll=this.roll/Math.abs(front.z)
    const mid=(rear.x+front.x)/2
    for(const p of this.car.pieces){
      if(p.key.endsWith('-suspension'))continue
      p.group.position.y+=this.lift
      if(p.key.endsWith('-wheels')||p.key==='brakes'){
        if(p.side<0&&(p.key==='front-wheels'||p.axle==='F'))p.group.position.y-=this.frontRightDrop
        continue
      }
      p.group.position.y-=this.heave+pitch*mid
      p.group.rotation.set(roll,0,pitch)
    }
    for(const {group,inner,outer,x,side,front} of this.linkages){
      // Interpolate chassis pickup displacement to zero at the upright.
      const travel=-this.heave+pitch*(x-mid)-roll*side*inner
      const drop=front&&side<0?this.frontRightDrop:0
      const slope=(travel+drop)/Math.max(.18,outer-inner)
      group.matrixAutoUpdate=false
      group.matrix.identity()
      group.matrix.elements[9]=-side*slope
      group.matrix.elements[13]=this.lift-drop+outer*slope
      group.matrixWorldNeedsUpdate=true
    }
  }
  dispose(){
    this.car.afterPose=undefined
    for(const p of this.car.pieces){
      p.group.rotation.set(0,0,0)
      p.group.matrixAutoUpdate=true
      p.group.position.set(0,0,0)
      p.group.updateMatrix()
    }
  }
}

// Keep the driver's eye and gaze in the moving car's coordinate system.
export class DriverView{
  private eye:T.Vector3
  private target=new T.Vector3()
  readonly look=new DriverLook()
  private restoreHalo?:()=>void
  private trim:Seat
  private mirrors:Mirrors
  constructor(private car:Car,studio:Studio,changed:()=>void){
    if(car.racer)car.racer.head.visible=false // First-person lens lives inside its own helmet.
    this.mirrors=new Mirrors(studio,car)
    this.trim=new Seat(car.team.id,changed)
    const dash=car.assemblies.dash!.bounds.getCenter(new T.Vector3())
    const halo=car.specimen('halo')!
    const height=halo.center.y+halo.size.y/2
    const level=Math.min(dash.y+.138,height-.106)
    this.eye=dash.clone().add(new T.Vector3(.307,0,0))
    this.eye.y=Math.max(dash.y+.126,level)
    this.eye.z=0
    if(car.team.id==='wil'){
      // The FW48 projects the exterior lettering through both sides of
      // the hoop. Reflect just those two patches when seen from the seat.
      const mesh=car.meshes.find(m=>m.userData.part==='halo'&&m.material.name==='paint-atlas')
      if(mesh){
        const outer=mesh.material,inside=mesh.material=outer.clone()
        inside.userData.emission=outer.emissive.clone()
        inside.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 innerUV=vMapUv;
            if(abs(innerUV.y-.65833)<.008){
              if(abs(innerUV.x-.43946)<.0148)innerUV.x=.87892-innerUV.x;
              else if(abs(innerUV.x-.40714)<.009)innerUV.x=.81428-innerUV.x;
            }
            ${T.ShaderChunk.map_fragment.replaceAll('vMapUv','innerUV')}`)
        }
        this.restoreHalo=()=>{mesh.material=outer;inside.dispose()}
      }
    }
  }
  private forward=0
  private sway=0
  private rush=0
  private readonly reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  set(dt:number,speed=0,ax=0,ay=0){
    const lag=1-Math.exp(-dt*8)
    if(this.reduce)return
    // Restrained helmet displacement with a small speed-related field of view.
    this.forward+=(Math.max(-.018,Math.min(.009,ax*.00057))-this.forward)*lag
    this.sway+=(Math.max(-.022,Math.min(.022,-ay*.00061))-this.sway)*lag
    this.rush+=(Math.min(1,speed/320)**2-this.rush)*lag
  }
  camera=(cam:T.PerspectiveCamera,aspect:number)=>{
    cam.near=.018
    const {forward,height,field}=this.trim
    cam.fov=2*Math.atan(Math.max(.55,Math.min(1.1,.765/aspect)))*180/Math.PI+this.rush*3+field
    const root=this.car.root
    this.target.copy(this.eye)
    this.target.x+=this.forward-forward*.001
    this.target.y+=height*.001
    this.target.z+=this.sway
    // Keep the road and shift lights visible at every seating distance.
    const pitch=.227+forward*.0008+height*.0013-this.forward*.64
    this.look.aim(cam,root,this.target,pitch)
    this.mirrors.update(cam,this.trim.monitor)
  }
  dispose(){
    if(this.car.racer)this.car.racer.head.visible=true
    this.mirrors.dispose()
    this.trim.dispose()
    this.restoreHalo?.()
  }
}
