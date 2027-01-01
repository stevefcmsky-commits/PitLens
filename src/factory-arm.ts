import * as T from 'three'
import {stroke,joints,solveShoulder} from './assembly-motion.ts'
import {baseHeight,bedHeight,toolDepth,type RobotTools} from './robot-tools'
import type {Car,Part} from './car'

type v3=T.Vector3
type Job=[part:Part,x:number,z:number,axle?:string]
type Pickup={part:Car['pieces'][number],point:T.Vector3,from:number,to:number,axial:boolean}
const half=Math.PI/2,up=new T.Vector3(0,1,0)
const {lerp,clamp,smootherstep}=T.MathUtils
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

// Probe the actual top skin or the outboard hub. Centres of bounding boxes
// are often in empty space, especially on suspension, floor and wing meshes.
function locate(car:Car,[key,x,z,axle]:Job,side:number):Pickup|undefined{
  const matches=(p:Car['pieces'][number])=>p.key===key&&(!axle||p.axle===axle)
  const part=car.pieces.find(p=>matches(p)&&p.side===side)??car.pieces.find(p=>matches(p)&&p.side===0)
  if(!part)return
  const axial=key==='front-wheels'||key==='rear-wheels'
  const [from,to]=stroke(key,part.axle)
  const sign=side||1
  const dir=axial?v(0,0,-sign):v(0,-1,0)
  const ray=new T.Raycaster()
  const origins=axial?[v(part.center.x,part.center.y,3*sign)]:[
    v(x,3,z*sign),v(part.center.x,3,part.center.z),
    v(part.center.x+part.size.x*.22,3,part.center.z),
    v(part.center.x-part.size.x*.22,3,part.center.z)
  ]
  for(const origin of origins)for(const distance of [0,.023,.052,.106,.17,.24]){
    for(const [a,b] of [[0,1],[1,0],[0,-1],[-1,0],[1,1],[-1,-1]]){
      ray.set(origin.clone().add(axial?v(a*distance,b*distance,0):v(a*distance,0,b*distance)),dir)
      const hit=ray.intersectObject(part.group,true)[0]
      if(hit)return {part,from,to,axial,point:part.group.worldToLocal(hit.point)}
      if(distance===0)break
    }
  }
}

function span(mesh:T.Mesh,from:T.Vector3,to:T.Vector3){
  const delta=mesh.position.subVectors(to,from)
  mesh.scale.y=delta.length()
  mesh.quaternion.setFromUnitVectors(up,delta.normalize())
  mesh.position.lerpVectors(from,to,.5)
}

export class Robot {
  readonly root=new T.Group()
  private mount=new T.Group()
  private axis=Array.from({length:7},()=>new T.Group())
  private fingers:T.Mesh[]=[]
  private work:Pickup[]
  private barrel:T.Mesh
  private piston:T.Mesh
  private strut=v()
  private lug=v(.162,-.185,-.226)
  private pin=v(0,-.185,.588)
  private guide:v3
  private tip=v()
  private parked:v3
  private outward:v3
  private reach=v()
  private begin=v()
  private end=v()
  private pitch=half
  private grip=0
  constructor(car:Car,tools:RobotTools,along:number,side:number,jobs:Job[]){
    const firstWheel=jobs.find(j=>j[0].endsWith('wheels'))
    const wheel=firstWheel&&car.pieces.find(p=>p.key===firstWheel[0]&&p.side===side)
    this.outward=side?v(0,0,side):v(Math.sign(along),0,0)
    this.guide=side?v(wheel?.center.x??along,0,0):v()
    this.work=jobs.flatMap(job=>locate(car,job,side)??[]).sort((a,b)=>a.from-b.from)
    this.parked=this.guide.clone().addScaledVector(this.outward,side?1.42:3.12)
    this.parked.y=.98
    this.root.name='station-'+jobs.at(-1)![0]+'-'+side
    const angle=Math.atan2(this.outward.z,-this.outward.x)
    const rail=tools.rail.clone()
    rail.rotation.y=angle
    rail.position.copy(this.guide).addScaledVector(this.outward,side?4.68:5.85)
    this.root.add(rail,this.mount)
    this.mount.rotation.x=-half
    const slider=tools.slider.clone()
    slider.rotation.z=angle
    slider.position.z=-baseHeight+bedHeight
    this.mount.add(slider)
    // The model uses ROS Z-up. Preserve the original axes, offsets and
    // separation of every cast link. Only the carriage moves along the bed.
    const j=this.axis
    const offsets=[[0,0],[0,joints.base],[joints.shoulder,0],[0,joints.upper],[0,joints.offset],[joints.fore,0],[joints.wrist,0]]
    j.forEach((joint,i)=>{
      joint.name='axis-'+i
      joint.add(tools.links[i].clone())
      joint.position.set(offsets[i][0],0,offsets[i][1])
      const carrier=i>1?j[i-1]:this.mount
      carrier.add(joint)
    })
    j[0].rotation.z=angle
    for(const [index,y] of [[2,-.308],[3,.247]]){
      const cap=tools.cap.clone()
      cap.position.y=y
      cap.rotation.z=Math.sign(y)*half
      j[index].add(cap)
    }
    this.barrel=new T.Mesh(tools.ram,tools.graphite)
    this.piston=new T.Mesh(tools.rod,tools.shaft)
    j[1].add(this.barrel,this.piston)
    const coupling=tools.coupling.clone()
    coupling.name='tool'
    j[6].add(coupling)
    for(const sign of [-1,1]){
      const finger=tools.finger.clone()
      finger.position.y=sign
      j[6].add(finger)
      this.fingers.push(finger)
    }
  }

  private follow(p:number){
    let last:Pickup|undefined,next:Pickup|undefined
    for(const job of this.work){
      if(p<job.from){next=job;break}
      if(p<=job.to){
        this.tip.addVectors(job.point,job.part.group.position)
        this.pitch=job.axial?0:half
        this.grip=1
        this.root.userData.holding=job.part.key
        return
      }
      last=job
    }
    this.root.userData.holding=null
    this.begin.copy(this.parked);this.end.copy(this.parked)
    if(last)this.begin.addVectors(last.point,last.part.group.position)
    if(next)this.end.addVectors(next.point,next.part.group.position)
    const start=last?.to??(next?.from??0)-.103
    const finish=next?.from??start+.092
    const t=clamp((p-start)/(finish-start),0,1)
    const u=smootherstep(t,.10,.88)
    this.tip.lerpVectors(this.begin,this.end,u)
    // Release before the traverse. Stay clear of panels and above the next
    // assembly until the wrist is aligned for the final approach.
    const lift=smootherstep(t,.02,.36)*(1-smootherstep(t,.69,.98))
    if(last?.axial)this.tip.addScaledVector(this.outward,.26*lift)
    else this.tip.y+=lift*(next?.axial?.61:.36)
    this.pitch=lerp(last?.axial?0:half,next?.axial?0:half,smootherstep(t,.29,.78))
    this.grip=(last?1-smootherstep(t,0,.16):0)+(next?smootherstep(t,.82,1):0)
    if(!next){
      // A staggered exit on straight rails, not a uniform scaling/fade.
      const retreat=smootherstep(p,start+.033,Math.min(.984,start+.25))
      this.tip.addScaledVector(this.outward,retreat*4.2)
    }
  }

  update(p:number){
    this.follow(p)
    const n=this.outward,j=this.axis
    const wrist=this.reach.copy(this.tip).addScaledVector(n,Math.cos(this.pitch)*(toolDepth+joints.wrist))
    wrist.y+=Math.sin(this.pitch)*(toolDepth+joints.wrist)
    const along=wrist.dot(n)
    const cross=n.z?wrist.x-this.guide.x:wrist.z
    const height=wrist.y-baseHeight
    const limit=joints.shoulder+Math.sqrt(Math.max(0,2.30**2-(height-joints.base)**2))
    const distance=clamp(n.z?2.48:3.81,along+1.54,along+Math.sqrt(Math.max(.1,limit*limit-cross*cross)))
    this.mount.position.copy(this.guide).addScaledVector(n,distance)
    this.mount.position.y=baseHeight
    const dx=wrist.x-this.mount.position.x,dz=wrist.z-this.mount.position.z
    const pose=solveShoulder(Math.hypot(dx,dz),height,this.pitch)
    j[1].rotation.z=Math.atan2(-dz,dx)
    j[2].rotation.y=pose.shoulder
    j[3].rotation.y=pose.elbow
    j[5].rotation.y=pose.wrist
    // Do not rotate the grip through the surface while carrying a part.
    j[6].rotation.x=.32*(1-this.grip)*Math.sin(this.pitch)
    for(const finger of this.fingers)finger.position.y=Math.sign(finger.position.y)*lerp(.117,.069,this.grip)
    this.strut.copy(this.pin).applyQuaternion(j[2].quaternion).add(j[2].position)
    span(this.piston,this.lug,this.strut)
    this.strut.sub(this.lug).setLength(.38).add(this.lug)
    span(this.barrel,this.lug,this.strut)
  }
}
