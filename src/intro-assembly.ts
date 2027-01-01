import {MathUtils,Mesh,Vector3,type Material,type PerspectiveCamera} from 'three'
import {FactoryRig} from './factory-rig'
import type {Studio} from './studio'
import type {Car,Part} from './car.ts'

type Step=readonly [start:number,end:number,x:number,y:number,z:number]
const steps:Record<Part,Step>={
  floor:[-.045,.19,0,.22,0],
  chassis:[.015,.31,0,.72,0],
  cockpit:[.10,.36,-.17,.55,0],
  battery:[.09,.29,0,.72,0],
  v6:[.14,.38,.68,.83,0],
  turbo:[.19,.41,.55,.7,0],
  gearbox:[.20,.44,.85,.47,0],
  electric:[.18,.41,.24,.58,.35],
  'front-suspension':[.24,.51,-.35,.16,.64],
  'rear-suspension':[.25,.51,.32,.16,.64],
  brakes:[.31,.58,0,.12,.84],
  sidepods:[.34,.64,.09,.42,.69],
  boards:[.36,.64,0,.19,.61],
  'engine-cover':[.35,.67,.25,.85,0],
  nose:[.38,.65,-.93,.30,0],
  halo:[.43,.68,0,.78,0],
  mirrors:[.46,.72,0,.5,.5],
  'front-wing':[.51,.77,-1.19,.17,0],
  'front-plates':[.52,.77,-.8,.25,.43],
  'rear-wing':[.51,.77,.78,.64,0],
  'rear-plates':[.52,.77,.58,.40,.40],
  exhaust:[.52,.76,.52,.32,0],
  ftm:[.53,.76,.55,.22,0],
  'rain-light':[.58,.79,.65,.15,0],
  'front-wheels':[.59,.87,-.08,.12,1.08],
  'rear-wheels':[.61,.88,.09,.12,1.08],
  cameras:[.62,.86,0,.54,0],
}
const internal=new Set<Part>(['v6','turbo','battery','electric','gearbox'])
const {smootherstep,clamp}=MathUtils

export function assemblyPose(key:Part,side:number,progress:number){
  const [start,end,x,y,z]=steps[key]
  const p=clamp(progress,0,1)
  const move=1-smootherstep(p,start,end)
  const reveal=smootherstep(p,start-.035,start+.085)
  // The power unit is visible while the body is open, then retires under
  // the closed shells, matching the showroom's normal visibility.
  const alpha=reveal*(internal.has(key)?1-smootherstep(p,.61,.77):1)
  return {x:x*move,y:y*move,z:z*side*move,alpha,visible:alpha>.001}
}

export function assemblyPhase(p:number){
  return p<.20?0:p<.40?1:p<.60?2:p<.86?3:4
}
export const assemblyDuration=4250

// Run on the same real car, same canvas and final opening camera; no
// second WebGL context, copies of assets or image-to-model substitution.
export class IntroAssembly {
  private parts: {part:Car['pieces'][number],materials:Material[]}[]
  private factory:FactoryRig
  constructor(studio:Studio){
    const car=studio.car
    this.factory=new FactoryRig(studio)
    this.parts=car.pieces.map(part=>{
      const materials:Material[]=[]
      part.group.traverse(o=>{if(o instanceof Mesh&&!Array.isArray(o.material))materials.push(o.material)})
      return {part,materials}
    })
  }
  apply(camera:PerspectiveCamera,progress:number){
    for(const {part,materials} of this.parts){
      const pose=assemblyPose(part.key,part.side,progress)
      part.group.position.set(pose.x,pose.y,pose.z)
      part.group.visible=pose.visible
      if(pose.visible&&pose.alpha<.999)for(const m of materials){
        m.opacity*=pose.alpha;m.transparent=true;m.depthWrite=false
      }
    }
    // Widen to fit the detached assemblies, then converge exactly to the
    // existing hero lens and projection at the last assembly frame.
    this.factory.update(progress)
    const drift=1-smootherstep(progress,.18,.95)
    if(drift>.0001){
      const focus=new Vector3(-.28,.51,0)
      camera.position.sub(focus).applyAxisAngle(new Vector3(0,1,0),.15*drift).add(focus)
      camera.position.y+=.95*drift
      camera.lookAt(focus)
      camera.updateMatrixWorld()
    }
    const expansion=1+(.6+.10*(camera.aspect<1?1:0))*(1-smootherstep(progress,.49,.98))
    const offset=camera.projectionMatrix.elements[9]
    camera.fov=2*Math.atan(Math.tan(camera.fov*Math.PI/360)*expansion)*180/Math.PI
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[9]=offset
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  dispose(){this.factory.dispose()}
}
