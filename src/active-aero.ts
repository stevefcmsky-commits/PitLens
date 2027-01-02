import type {DrivePath} from './drive-path.ts'

// An illustrative track-aware driving aid, not official circuit-specific
// activation zones or a reproduction of an FIA control/permission system.
export type AeroInputs={path:DrivePath,speed:number,gear:number,gas:number,brake:number,steer:number,water:number,blocked:boolean,open:boolean}
export function automaticStraight({path,speed,gear,gas,brake,steer,water,blocked,open}:AeroInputs){
  const course=path.course
  if(!course||blocked||gear<=0||water>.16||brake>.055||gas<(open?.035:.20)||speed<(open?85:120)||Math.abs(steer)>(open?.13:.08))return false
  const here=course.locate(path.x,path.z)
  // Do not open in a pit lane, on runoff or while pointing across the road.
  // The road is six metres wide on either side of the centreline; use a
  // tighter central corridor and a conservative straight-ahead angle.
  const heading=Math.atan2(Math.sin(path.heading-here.heading),Math.cos(path.heading-here.heading))
  if(here.distance> (open?4.1:3.6)||Math.abs(heading)>(open?.12:.08)||Math.abs(course.points[here.index].curve)>1e-5)return false
  // Look ahead along the actual sampled track, not vehicle distance travelled
  // or a fixed time interval. Separate opening/closing margins avoid chatter.
  const metresPerSecond=speed/3.6
  const margin=open?Math.max(75,metresPerSecond*1.65+20):Math.max(115,metresPerSecond*2.2+35)
  return here.ahead>margin
}
