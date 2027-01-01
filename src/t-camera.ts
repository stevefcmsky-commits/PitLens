import {Vector3,type PerspectiveCamera} from 'three'
import type {Car} from './car'
import {DriverLook} from './driver-look.ts'

// Forward-facing onboard pod, mounted to the roll structure rather than
// to the driver's helmet. Negative X points forward in every car model.
export class TCamera {
  readonly look=new DriverLook()
  private eye=new Vector3()
  private car:Car
  constructor(car:Car){
    this.car=car
    const halo=car.specimen('halo')!
    const dash=car.assemblies.dash!.bounds.getCenter(new Vector3())
    const pod=car.specimen('cameras')
    const top=halo.center.y+halo.size.y/2
    // Some imported camera groups also contain nose-side pods. Constrain
    // the lens to the upper roll structure, away from the body and halo.
    const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
    this.eye.set(
      clamp(pod?pod.center.x-pod.size.x/2-.035:dash.x+.75,dash.x+.36,dash.x+.93),
      clamp(pod?pod.center.y+pod.size.y/2+.025:top+.20,top+.16,top+.39),
      0 // Keep the onboard optical axis centred on the car.
    )
  }
  set(_dt:number,_speed=0,_ax=0,_ay=0){}
  camera=(cam:PerspectiveCamera,aspect:number)=>{
    cam.near=.025
    cam.fov=2*Math.atan(Math.max(.55,Math.min(1.05,.94/aspect)))*180/Math.PI
    this.look.aim(cam,this.car.root,this.eye,.265)
  }
  dispose(){}
}
