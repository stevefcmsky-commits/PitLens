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

// Brief nested assembly of the existing packed engineering layers. These are
// illustrative docking paths for preassemblies, not confidential factory order.
// All child groups reach their installed positions before their parent joint.
export const introSubparts=[
  {part:'v6',id:'manifold',start:19,end:30,shift:[.09,-.10,-.21]},
  {part:'v6',id:'covers',start:21,end:33,shift:[-.10,.24,0]},
  {part:'v6',id:'injection',start:24,end:35,shift:[.17,.19,-.11]},
  {part:'v6',id:'intake',start:27,end:37,shift:[0,.33,0]},
  {part:'v6',id:'water',start:28,end:38,shift:[.06,-.08,-.19]},
  {part:'gearbox',id:'drive',start:36,end:48,shift:[0,.16,.17]},
  {part:'gearbox',id:'driven',start:38,end:50,shift:[0,.14,-.20]},
  {part:'gearbox',id:'selector',start:41,end:51,shift:[0,.24,0]},
  {part:'gearbox',id:'tail',start:43,end:53,shift:[.22,.04,0]},
  {part:'gearbox',id:'couplings',start:44,end:54,shift:[.15,.08,0]}
] as const
export function subpartTravel(frame:number,start:number,end:number){
  return 1-smootherstep(frame,start,end)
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
    const originalDepth=Math.max(1,-target.dot(eye))
    target.multiplyScalar(originalDepth).add(eye)
    // Begin on the structural joint, not an isolated far-off tub. Pull back
    // within the first third-second and reveal the incoming machinery earlier.
    const initial=1-smootherstep(frame,0,12)
    // Let the widening and the focus return overlap as one deliberate camera move.
    const spread=smootherstep(frame,5,30)*(1-smootherstep(frame,52,86))
    target.x-=.82*initial;target.y+=.08*initial
    eye.y+=.20*initial+1.15*spread
    eye.z*=1+.27*spread
    target.x=target.x*(1-.30*spread)+(.06+.44*(1-smootherstep(frame,14,43)))*spread
    target.y=lerp(target.y,.48,.28*spread)
    const depth=eye.distanceTo(target)
    const a=camera.aspect
    // Keep the horizontal framing on a wide screen. Move closer to the joint
    // on phones, then open up before the four wheel carriers approach.
    const portrait=1-smootherstep(a,.50,1.4)
    const crop=1-portrait*(.36-.23*smootherstep(frame,37,98))
    const jointWide=smootherstep(frame,8,30)*(1-smootherstep(frame,38,54))
    const half=18/lens*crop/Math.min(a,2.25)*(1-.05*initial+.11*spread+.32*jointWide)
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
