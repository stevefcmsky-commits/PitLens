import {MathUtils,Vector3,type PerspectiveCamera} from 'three'
import take from '../assets/intro/assembly.json' with {type:'json'}
import type {Part} from './car'

const {lerp,clamp,smootherstep}=MathUtils
export const seconds=5
// Sampled from the approved 30 Hz shot. Distances are metres in car space.
// Only endpoints of stationary holds are stored. No vehicle meshes in the rig.
export type Track=number[][]
export const tracks:Record<string,Track>=take

export function channel(key:Part,side:number,axle:string){
  if(key==='chassis')return 'cell-core'
  if(key==='electric')return 'electric-P'
  if(key==='ftm')return 'exhaust'
  return key+(side>0?'-P':side<0?'-N':'')+(key==='brakes'?'-'+axle:'')
}

export function sample(rows:Track,frame:number,out:number[]){
  let a=0,b=rows.length-1
  while(b-a>1){
    const mid=(a+b)>>1
    if(rows[mid][0]<=frame)a=mid
    else b=mid
  }
  const l=rows[a],r=rows[b],t=clamp((frame-l[0])/(r[0]-l[0]),0,1)
  for(let i=1;i<l.length;i++)out[i-1]=lerp(l[i],r[i],t)
  return out
}

// Flyby has already placed the live entry camera. Ease into its exact pose,
// including the phone's lens and projection, on the same WebGL canvas.
export class IntroCamera {
  private eye=new Vector3()
  private target=new Vector3()
  private live=new Vector3()
  private data:number[]=[]
  apply(camera:PerspectiveCamera,frame:number){
    const settle=smootherstep(frame,98,148)
    if(settle===1)return
    const [x,y,z,dx,dy,dz,lens,shift]=sample(tracks.camera,frame,this.data)
    const eye=this.eye.set(x,y,z),target=this.target.set(dx,dy,dz).normalize()
    const depth=Math.max(1,-target.dot(eye))
    target.multiplyScalar(depth).add(eye)
    const a=camera.aspect
    // Keep the horizontal framing on a wide screen. Move closer to the joint
    // on phones, then open up before the four wheel carriers approach.
    const portrait=1-smootherstep(a,.50,1.4)
    const crop=1-portrait*(.36-.23*smootherstep(frame,37,98))
    const half=18/lens*crop/Math.min(a,2.25)
    const live=this.live.set(-.28,.51,0)
    const scale=depth*half,endScale=camera.position.distanceTo(live)*Math.tan(camera.fov*Math.PI/360)
    const fov=lerp(Math.min(94,2*Math.atan(half)*180/Math.PI),camera.fov,settle)
    const radius=lerp(scale,endScale,settle)/Math.tan(fov*Math.PI/360)
    eye.sub(target).normalize()
    camera.position.sub(live).normalize().lerp(eye,1-settle).normalize().multiplyScalar(radius)
    target.lerp(live,settle)
    camera.position.add(target);camera.lookAt(target)
    camera.fov=fov
    const offset=lerp(shift*2*Math.min(a,2.25),camera.projectionMatrix.elements[9],settle)
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[9]=offset
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
  }
}
