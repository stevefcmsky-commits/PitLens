import * as T from 'three'
import type {Car,Part} from './car.ts'
import type {Studio} from './studio'
type Task=readonly [key:Part,start:number,end:number]
const {smootherstep,lerp,clamp}=T.MathUtils
const up=new T.Vector3(0,1,0)
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const front:Task[]=[['chassis',0,.27],['front-suspension',.25,.5],['front-wheels',.59,.87]]
const middle:Task[]=[['floor',0,.18],['battery',.13,.29],['sidepods',.35,.64],['mirrors',.65,.76]]
const rear:Task[]=[['gearbox',.17,.4],['rear-suspension',.26,.53],['rear-wheels',.61,.88]]
const nose:Task[]=[['cockpit',.05,.36],['nose',.39,.65],['front-wing',.54,.78]]
const power:Task[]=[['v6',.12,.37],['engine-cover',.37,.65],['rear-wing',.54,.78]]

class Robot {
  readonly root=new T.Group()
  private base:T.Vector3
  private elbow=new T.Vector3()
  private wrist=new T.Vector3()
  private target=new T.Vector3()
  private park:T.Vector3
  private first:T.Mesh
  private second:T.Mesh
  private pistonA:T.Mesh
  private pistonB:T.Mesh
  private hinge:T.Mesh
  private hand=new T.Group()
  private direction=new T.Vector3()
  private perpendicular=new T.Vector3()
  private reach: {part:Car['pieces'][number],task:Task}[]=[]
  constructor(car:Car,x:number,z:number,side:number,tasks:Task[],frame:FactoryRig){
    this.base=v(x,.48,z)
    const inward=v(-x,0,-z).normalize()
    this.park=this.base.clone().addScaledVector(inward,.70).add(v(0,.80,0))
    const mesh=(geo:T.BufferGeometry,mat:T.Material)=>new T.Mesh(geo,mat)
    const pedestal=mesh(frame.baseGeo,frame.dark);pedestal.position.set(x,.16,z)
    const turntable=mesh(frame.jointGeo,frame.steel);turntable.position.copy(this.base);turntable.scale.set(1.15,.8,1.15)
    this.first=mesh(frame.linkGeo,frame.steel)
    this.second=mesh(frame.linkGeo,frame.dark)
    this.pistonA=mesh(frame.rodGeo,frame.chrome);this.pistonB=mesh(frame.rodGeo,frame.chrome)
    this.hinge=mesh(frame.jointGeo,frame.accent)
    const wristJoint=mesh(frame.jointGeo,frame.steel);wristJoint.scale.setScalar(.62)
    this.hand.add(wristJoint)
    const palm=mesh(frame.palmGeo,frame.dark);palm.position.y=-.10;this.hand.add(palm)
    for(const sign of [-1,1]){
      const finger=mesh(frame.fingerGeo,frame.chrome)
      finger.position.set(sign*.11,-.19,0);this.hand.add(finger)
      const pad=mesh(frame.padGeo,frame.accent)
      pad.position.set(sign*.095,-.27,0);this.hand.add(pad)
    }
    this.root.add(pedestal,turntable,this.first,this.second,this.pistonA,this.pistonB,this.hinge,this.hand)
    this.reach=tasks.flatMap(task=>{
      const candidates=car.pieces.filter(p=>p.key===task[0])
      const part=candidates.find(p=>side!==0&&p.side===side)??candidates.find(p=>p.side===0)??candidates[0]
      return part?[{part,task}]:[]
    })
  }
  private link(mesh:T.Mesh,a:T.Vector3,b:T.Vector3,offset=0){
    this.direction.subVectors(b,a)
    const length=this.direction.length()
    mesh.position.copy(a).addScaledVector(this.direction,.5)
    mesh.quaternion.setFromUnitVectors(up,this.direction.normalize())
    mesh.scale.set(1,length,1)
    if(offset)mesh.position.add(v(offset,0,0).applyQuaternion(mesh.quaternion))
  }
  update(p:number){
    this.target.copy(this.park)
    let total=0
    for(const {part,task:[,start,end]} of this.reach){
      const w=smootherstep(p,start-.12,start+.025)*(1-smootherstep(p,end,end+.075))
      if(w<.001)continue
      const point=part.center.clone().add(part.group.position)
      point.y+=part.size.y*.46+.29
      this.target.addScaledVector(point.sub(this.park),w);total+=w
    }
    if(total>1)this.target.sub(this.park).divideScalar(total).add(this.park)
    this.direction.subVectors(this.target,this.base)
    const distance=clamp(this.direction.length(),.15,3.06)
    this.direction.normalize()
    const a=(1.57**2-1.58**2+distance**2)/(2*distance)
    const h=Math.sqrt(Math.max(.012,1.57**2-a*a))
    this.perpendicular.copy(up).addScaledVector(this.direction,-up.dot(this.direction))
    if(this.perpendicular.lengthSq()<.0001)this.perpendicular.set(0,0,1)
    this.perpendicular.normalize()
    this.elbow.copy(this.base).addScaledVector(this.direction,a).addScaledVector(this.perpendicular,h)
    this.wrist.copy(this.base).addScaledVector(this.direction,distance)
    this.link(this.first,this.base,this.elbow)
    this.link(this.second,this.elbow,this.wrist)
    this.link(this.pistonA,this.base,this.elbow,.14)
    this.link(this.pistonB,this.elbow,this.wrist,.14)
    this.hinge.position.copy(this.elbow)
    this.hand.position.copy(this.wrist)
    const retreat=smootherstep(p,.855,1)
    this.root.position.copy(v(this.base.x,0,this.base.z).normalize()).multiplyScalar(retreat*3.8)
  }
}

// Eight articulated robot stations and moving key/rim lighting. Existing
// showroom environment and exposure are restored exactly after the reveal.
export class FactoryRig {
  readonly root=new T.Group()
  readonly steel=new T.MeshStandardMaterial({color:0x89949d,metalness:.68,roughness:.31})
  readonly dark=new T.MeshStandardMaterial({color:0x303943,metalness:.55,roughness:.42})
  readonly chrome=new T.MeshStandardMaterial({color:0xcbd5df,metalness:.85,roughness:.24})
  readonly accent=new T.MeshStandardMaterial({color:0xb44d18,metalness:.44,roughness:.36})
  readonly linkGeo=new T.CylinderGeometry(.115,.18,1,8)
  readonly rodGeo=new T.CylinderGeometry(.035,.05,1,12)
  readonly baseGeo=new T.CylinderGeometry(.34,.45,.32,24)
  readonly jointGeo=new T.SphereGeometry(.19,12,8)
  readonly palmGeo=new T.BoxGeometry(.28,.10,.16)
  readonly fingerGeo=new T.BoxGeometry(.065,.19,.075)
  readonly padGeo=new T.BoxGeometry(.09,.06,.1)
  private arms:Robot[]
  private lights:{light:T.DirectionalLight,intensity:number,position:T.Vector3}[]
  private env:number
  private exposure:number
  constructor(private studio:Studio){
    const car=studio.car
    this.arms=[new Robot(car,-4.15,0,0,nose,this),new Robot(car,3.85,0,0,power,this)]
    for(const side of [-1,1])for(const [x,tasks] of [[-2.1,front],[0,middle],[1.95,rear]] as const)
      this.arms.push(new Robot(car,x,side*2.75,side,tasks,this))
    this.arms.forEach(a=>this.root.add(a.root))
    this.root.name='assembly-cell'
    studio.scene.add(this.root)
    this.env=studio.scene.environmentIntensity
    this.exposure=studio.renderer.toneMappingExposure
    this.lights=studio.scene.children.filter((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight)
      .map(light=>({light,intensity:light.intensity,position:light.position.clone()}))
  }
  update(p:number){
    for(const arm of this.arms)arm.update(p)
    const reveal=smootherstep(p,.80,1),pulse=.5+.5*Math.sin(p*Math.PI*7-.8)
    const fade=1-smootherstep(p,.91,.99)
    for(const mat of [this.steel,this.dark,this.chrome,this.accent]){
      mat.opacity=fade;mat.transparent=fade<.999;mat.depthWrite=fade>=.999
    }
    this.root.visible=fade>.002
    this.studio.renderer.toneMappingExposure=this.exposure*lerp(.67+.22*pulse,1,reveal)
    this.studio.scene.environmentIntensity=this.env*lerp(.58+.22*pulse,1,reveal)
    this.lights.forEach(({light,intensity,position},i)=>{
      const k=i%2?1-pulse:pulse
      light.intensity=intensity*lerp(.36+1.12*k,1,reveal)
      light.position.set(position.x+(i%2?-1:1)*(p*5-2.5)*(1-reveal),position.y+.7*(1-reveal),position.z)
    })
  }
  dispose(){
    this.root.removeFromParent()
    this.studio.renderer.toneMappingExposure=this.exposure
    this.studio.scene.environmentIntensity=this.env
    for(const {light,intensity,position} of this.lights){light.intensity=intensity;light.position.copy(position)}
    for(const geo of [this.linkGeo,this.rodGeo,this.baseGeo,this.jointGeo,this.palmGeo,this.fingerGeo,this.padGeo])geo.dispose()
    for(const m of [this.steel,this.dark,this.chrome,this.accent])m.dispose()
  }
}
