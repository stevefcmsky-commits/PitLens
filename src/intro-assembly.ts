import {CatmullRomCurve3,MathUtils,Mesh,Vector3,type Group,type Material,type PerspectiveCamera} from 'three'
import {FactoryRig} from './factory-rig'
import type {Studio} from './studio'
import type {Car} from './car'
import {assemblyPose} from './assembly-motion.ts'

const {smootherstep,lerp,clamp}=MathUtils
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
function track(...points:Vector3[]){return new CatmullRomCurve3(points,false,'catmullrom',.46)}

// Travel through the working envelope in the same scene. The camera follows
// the engine down the spine, tracks across the nose and meets the near hub.
const dolly=track(
  v(1.75,2.68,-2.36),v(1.29,2.86,-2.10),v(.90,2.58,-1.80),
  v(-.31,2.82,-1.64),v(-1.98,2.31,-1.76),v(-3.31,1.57,-2.32),v(-3.59,1.20,-2.94))
const subject=track(
  v(-.23,.77,0),v(.33,.91,0),v(.72,.87,-.02),v(-.28,.65,-.22),
  v(-1.37,.50,-.32),v(-1.94,.40,-.94),v(-1.68,.40,-.78))
const hero=v(-.28,.51,0)
export function assemblyCamera(camera:PerspectiveCamera,p:number){
  if(p>=.996)return
  const t=clamp(p/.83,0,1),blend=smootherstep(p,.755,.996)
  const target=subject.getPoint(t),eye=dolly.getPoint(t)
  const narrow=smootherstep(1/camera.aspect,.72,1.9)
  const span=lerp(4.05,1.85,narrow)*Math.max(1,camera.aspect/2.05)
    *(1-.23*Math.sin(t*Math.PI)**2-.16*smootherstep(t,.57,.92))
  const startHeight=span/(2*camera.aspect)
  const endHeight=camera.position.distanceTo(hero)*Math.tan(MathUtils.degToRad(camera.fov)/2)
  eye.lerp(camera.position,blend)
  target.lerp(hero,blend)
  const height=startHeight*Math.pow(endHeight/startHeight,blend)
  camera.position.copy(eye)
  camera.lookAt(target)
  camera.fov=MathUtils.radToDeg(2*Math.atan(height/eye.distanceTo(target)))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export class IntroAssembly {
  private parts:{part:Car['pieces'][number],materials:Material[]}[]
  private factory:FactoryRig
  private limit:number
  constructor(private studio:Studio,model:Group){
    this.limit=studio.openingPixelLimit
    studio.openingPixelLimit=1350000
    studio.resize()
    this.factory=new FactoryRig(studio,model)
    this.parts=studio.car.pieces.map(part=>{
      const materials=new Set<Material>()
      part.group.traverse(o=>{if(o instanceof Mesh)for(const m of [o.material].flat())materials.add(m)})
      return {part,materials:[...materials]}
    })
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
    assemblyCamera(camera,p)
  }
  dispose(){
    this.factory.dispose()
    this.studio.openingPixelLimit=this.limit
    this.studio.resize()
  }
}
