import type {Course} from './course.ts'

// Positions in metres. The Three.js car faces -X, a positive yaw turns to +Z.
// Integrate the body velocity around the centre of mass, then locate the
// model origin (it need not be halfway between the two axles).
export class DrivePath {
  course?:Course
  x=0
  z=0
  heading=0
  readonly wheelbase:number
  readonly rearOffset:number
  readonly halfTrack:readonly number[]
  constructor(wheelbase:number,rearOffset=wheelbase/2,frontTrack=1.6,rearTrack=1.56){
    this.halfTrack=[frontTrack/2,rearTrack/2]
    this.wheelbase=wheelbase
    this.rearOffset=rearOffset
  }
  width(x:number,z:number){return this.course?.width(x,z)??roadWidth(x,z)}
  reset(){
    this.x=this.z=this.heading=0
  }
  integrate(forward:number,left:number,turn:number,rearToCG:number){
    const mid=this.heading+turn/2
    const chord=Math.abs(turn)<1e-6?1:Math.sin(turn/2)/(turn/2)
    const lateral=left+(this.rearOffset-rearToCG)*turn
    this.x+=chord*(-forward*Math.cos(mid)+lateral*Math.sin(mid))
    this.z+=chord*( forward*Math.sin(mid)+lateral*Math.cos(mid))
    this.heading=Math.atan2(Math.sin(this.heading+turn),Math.cos(this.heading+turn))
  }
}

// Distance to the nearest lane centre, in the same 96 m tile and
// 29 m skid circle as the practice ground shader. The road fades into runoff.
export function roadWidth(x:number,z:number){
  const a=Math.abs(x-96*Math.round(x/96)),b=Math.abs(z-96*Math.round(z/96))
  return Math.min(a,b,Math.abs(Math.hypot(48-a,48-b)-29))
}

// Angle is positive toward the driver's left (+Z), front is -X.
export function roadAngle(command:number,side:number,base:number,track:number){
  const angle=-command*.30
  if(!angle)return 0
  const radius=base/Math.tan(Math.abs(angle))
  return Math.sign(angle)*Math.atan(base/(radius-side*Math.sign(angle)*track/2))
}
