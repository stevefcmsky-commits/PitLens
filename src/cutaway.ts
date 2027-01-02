import * as T from 'three'
import type {Studio} from './studio'

// Some car meshes contain an opaque envelope in the same volume as the
// mechanical insert. Section the envelope only, not the visible internals.
export class Cutaway {
  private back=new T.Plane(new T.Vector3(-1,0,0),4)
  private bottom=new T.Plane(new T.Vector3(0,1,0),4)
  private previous=new Map<T.Material,T.Plane[]|null>()
  private enabled:boolean
  constructor(private s:Studio){
    this.enabled=s.renderer.localClippingEnabled
    s.renderer.localClippingEnabled=true
    for(const m of s.car.meshes){
      if(m.userData.part!=='chassis'||m.userData.layer&&m.userData.layer!=='shell'||this.previous.has(m.material))continue
      this.previous.set(m.material,m.material.clippingPlanes)
      m.material.clippingPlanes=[this.back,this.bottom]
      m.material.needsUpdate=true
    }
  }
  section(x=4,y=-4){
    this.back.constant=x;this.bottom.constant=-y
  }
  dispose(){
    for(const [mat,planes] of this.previous){
      mat.clippingPlanes=planes
      mat.needsUpdate=true
    }
    this.s.renderer.localClippingEnabled=this.enabled
  }
}
