import {Vector3,type Object3D,type PerspectiveCamera} from 'three'
import {clamp} from './contact.ts'

// Head angles live in the driver's coordinate system. Input from the
// steering wheel never rotates the head. A released stick looks ahead.
export class DriverLook{
  private yaw=0
  private tilt=0
  private dragX=0
  private dragY=0
  private target=new Vector3()
  drag=(dx?:number,dy=0)=>{
    if(dx===undefined){this.dragX=this.dragY=0;return}
    this.dragX=clamp(this.dragX+dx,-1,1)
    this.dragY=clamp(this.dragY+dy,-1,1)
  }
  step(dt:number,x:number,y:number){
    const dx=clamp(x+this.dragX,-1,1)*1.51-this.yaw
    const dy=clamp(y+this.dragY,-1,1)*.45-this.tilt
    if(!dx&&!dy)return false
    const ease=1-Math.exp(-dt*15)
    this.yaw+=Math.abs(dx)<.0001?dx:dx*ease
    this.tilt+=Math.abs(dy)<.0001?dy:dy*ease
    return true
  }
  aim(cam:PerspectiveCamera,root:Object3D,eye:Vector3,pitch:number){
    // localToWorld mutates its argument. Transform the eye and target
    // independently or the car's heading gets applied to the target twice.
    root.localToWorld(cam.position.copy(eye))
    const down=Math.atan(pitch)+this.tilt
    this.target.set(-Math.cos(this.yaw)*Math.cos(down),-Math.sin(down),-Math.sin(this.yaw)*Math.cos(down)).add(eye)
    cam.lookAt(root.localToWorld(this.target))
  }
}
