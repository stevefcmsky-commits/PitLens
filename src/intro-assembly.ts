import {MathUtils,Mesh,Vector3,type Group,type Material,type MeshStandardMaterial,type PerspectiveCamera} from 'three'
import {FactoryRig} from './factory-rig'
import type {Studio} from './studio'
import type {Car,Part} from './car'
import {assemblyPose,assemblyShot} from './assembly-motion.ts'

const {smootherstep,lerp}=MathUtils
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const hero=v(-.28,.51,0)
const point=(car:Car,key:Part,side=0)=>{
  const part=car.pieces.find(p=>p.key===key&&p.side===side)??car.specimen(key)
  return part?part.center.clone().addScaledVector(part.group.position,.32):hero.clone()
}
function move(from:Vector3,to:Vector3,t:number){return from.lerp(to,smootherstep(t,0,1))}
function shot(camera:PerspectiveCamera,target:Vector3,eye:Vector3,span:number,blend=0){
  const aspect=camera.aspect
  const startHeight=span*(aspect<1?.90:Math.max(1,aspect/2.1))/(2*aspect)
  const endHeight=camera.position.distanceTo(hero)*Math.tan(MathUtils.degToRad(camera.fov)/2)
  const offset=camera.projectionMatrix.elements[9]
  eye.lerp(camera.position,blend);target.lerp(hero,blend)
  const height=startHeight*Math.pow(endHeight/startHeight,blend)
  camera.position.copy(eye);camera.lookAt(target)
  camera.fov=MathUtils.radToDeg(2*Math.atan(height/Math.max(.2,eye.distanceTo(target))))
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[9]=offset*blend
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
}

// Seven different camera setups, with deliberate dark match cuts between
// them: overhead crane, side dolly, rear powertrain push, low axle tracking,
// bodywork sweep, axial hub detail and an exact pullback to the live hero.
export function assemblyCamera(camera:PerspectiveCamera,p:number,car:Car){
  if(p>=.998)return
  const {index,local:t}=assemblyShot(p)
  let target:Vector3,relative:Vector3,span:number
  switch(index){
    case 0:
      target=move(v(-.30,.14,0),point(car,'floor'),t)
      relative=move(v(.5,8.6,-2.1),v(-.68,5.0,-2.15),t)
      span=lerp(8.2,5.9,smootherstep(t,0,1));break
    case 1:
      target=move(point(car,'battery'),point(car,'chassis'),t)
      relative=move(v(-2.22,4.8,-3.0),v(-.56,3.5,-2.25),t)
      span=lerp(5.7,4.5,smootherstep(t,0,1));break
    case 2:
      target=move(point(car,'v6'),point(car,'gearbox'),t)
      relative=move(v(1.9,4.4,-1.8),v(1.1,2.9,-1.5),t)
      span=lerp(4.5,3.3,smootherstep(t,0,1));break
    case 3:
      target=move(point(car,'front-suspension',-1),point(car,'brakes',-1),t)
      relative=move(v(.52,3.0,-2.0),v(-1.45,1.64,-1.85),t)
      span=lerp(4.5,3.7,smootherstep(t,0,1));break
    case 4:
      target=move(point(car,'sidepods',-1),point(car,'engine-cover'),t)
      relative=move(v(1.66,4.4,-2.5),v(-1.68,3.45,-2.75),t)
      span=lerp(5.4,5.8,smootherstep(t,0,1));break
    case 5:
      target=move(point(car,'front-wing'),point(car,'front-wheels',-1),t)
      relative=move(v(-2.47,2.2,-2.76),v(-1.07,1.14,-2.43),t)
      span=lerp(4.6,3.2,smootherstep(t,0,1));break
    default:
      target=point(car,'front-wheels',-1)
      relative=v(-1.07,1.14,-2.43)
      shot(camera,target,target.clone().add(relative),3.2,smootherstep(t,0,.98))
      return
  }
  shot(camera,target,target.clone().add(relative),span)
}

export class IntroAssembly {
  private parts:{part:Car['pieces'][number],materials:Material[]}[]
  private factory:FactoryRig
  private limit:number
  private frameCount=0
  private slowCount=0
  private tier=0
  private surfaces:{material:MeshStandardMaterial,roughness:number,metalness:number,envMapIntensity:number}[]=[]
  constructor(private studio:Studio,model:Group){
    this.limit=studio.openingPixelLimit
    studio.openingPixelLimit=950000
    studio.resize()
    this.factory=new FactoryRig(studio,model)
    const seen=new Set<MeshStandardMaterial>()
    for(const mesh of studio.car.meshes){
      const m=mesh.material
      if(seen.has(m))continue
      seen.add(m)
      const rubber=/tyre|sidewall|tread|tire|slick|rubber/i.test(m.name)
      const carbon=/carbon|carbon-fibre|carbon_fibre/i.test(m.name)
      const metal=/steel|aluminium|aluminum|titanium|alloy/i.test(m.name)
      if(!rubber&&!carbon&&!metal)continue
      this.surfaces.push({material:m,roughness:m.roughness,metalness:m.metalness,envMapIntensity:m.envMapIntensity})
      if(rubber){m.roughness=Math.max(.84,m.roughness);m.metalness=Math.min(.04,m.metalness);m.envMapIntensity*=.48}
      else if(carbon){m.roughness=Math.max(.48,m.roughness);m.envMapIntensity*=.72}
      else{m.roughness=Math.max(.35,m.roughness);m.envMapIntensity*=.86}
    }
    this.parts=studio.car.pieces.map(part=>{
      const materials=new Set<Material>()
      part.group.traverse(o=>{if(o instanceof Mesh)for(const m of [o.material].flat())materials.add(m)})
      return {part,materials:[...materials]}
    })
  }
  pace(dt:number){
    if(dt<=0||dt>.20)return
    this.frameCount++
    if(dt>.029)this.slowCount++
    if(this.frameCount<30)return
    if(this.slowCount>=10&&this.tier<2){
      this.tier++
      this.studio.openingPixelLimit=[950000,680000,440000][this.tier]
      this.studio.resize()
    }
    this.frameCount=this.slowCount=0
  }
  apply(camera:PerspectiveCamera,p:number){
    // Studio.draw calls Car.pose first and restores the native material flags.
    for(const {part,materials} of this.parts){
      const pose=assemblyPose(part.key,part.side,p,part.axle)
      part.group.position.set(pose.x,pose.y,pose.z)
      part.group.visible=pose.visible
      if(pose.visible&&pose.alpha<.999)for(const m of materials){
        m.opacity*=pose.alpha;m.transparent=true;m.depthWrite=false
      }
    }
    this.factory.update(p)
    assemblyCamera(camera,p,this.studio.car)
  }
  dispose(){
    this.factory.dispose()
    for(const {material,roughness,metalness,envMapIntensity} of this.surfaces){material.roughness=roughness;material.metalness=metalness;material.envMapIntensity=envMapIntensity}
    this.studio.openingPixelLimit=this.limit
    this.studio.resize()
  }
}
