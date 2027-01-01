import {MathUtils} from 'three'
import type {Part} from './car.ts'

// Seconds. Use rendered steps, never a wall clock delta since model decoding.
export const assemblyDuration=6
export function advanceAssembly(p:number,dt:number){
  const next=p+Math.max(0,Math.min(dt,1/16))/assemblyDuration
  return next>=1-1e-10?1:next
}
export function assemblyPhase(p:number){
  return p<.205?0:p<.396?1:p<.607?2:p<.865?3:4
}

type Step=readonly [start:number,end:number,x:number,y:number,z:number]
const shell:Step=[.035,.242,0,.92,0]
const power:Step=[.12,.366,.28,1.12,0]
const front:Step=[.292,.506,0,.08,.74]
const rear:Step=[.27,.483,0,.08,.76]
const pods:Step=[.382,.611,.03,.08,1.03]
const frontWing:Step=[.58,.773,-.92,0,0]
const rearWing:Step=[.687,.842,.78,.48,0]
const steps:Record<Part,Step>={
  floor:[-.055,.123,0,.21,0],
  chassis:shell,cockpit:shell,
  battery:[.05,.205,0,.34,0],
  v6:power,turbo:power,gearbox:power,electric:power,exhaust:power,
  'front-suspension':front,'rear-suspension':rear,brakes:front,
  sidepods:pods,boards:pods,
  'engine-cover':[.452,.662,.03,1.02,0],
  nose:[.234,.469,-.97,.12,0],
  halo:[.316,.543,0,.85,0],
  mirrors:[.496,.672,0,.52,.47],
  'front-wing':frontWing,'front-plates':frontWing,
  'rear-wing':rearWing,'rear-plates':rearWing,
  ftm:[.535,.733,.55,.17,0],'rain-light':[.526,.689,.63,.08,0],
  'front-wheels':[.641,.863,0,0,1.11],
  'rear-wheels':[.588,.813,0,0,1.12],
  cameras:[.592,.695,0,.53,0]
}
export const stroke=(key:Part)=>steps[key]
const internals=new Set<Part>(['v6','turbo','battery','electric','gearbox'])
const {smootherstep}=MathUtils

export function assemblyPose(key:Part,side:number,p:number,axle=''){
  const [start,end,x,y,z]=key==='brakes'&&axle==='R'?rear:steps[key]
  // The last 32 mm are a slow, straight seating stroke. No spring overshoot
  // into neighbouring assemblies. Shoes, carriers and wing end plates travel
  // as units. A wheel's centreline never drifts vertically off its hub.
  const t=(p-start)/(end-start)
  const left=.966*(1-smootherstep(t,0,.83))+.034*(1-smootherstep(t,.8,1))
  const appear=start<.08?1:smootherstep(p,start-.035,start+.018)
  const alpha=appear*(internals.has(key)?1-smootherstep(p,.615,.678):1)
  return {x:left?x*left:0,y:y*left,z:left?z*side*left:0,alpha,visible:alpha>.001}
}

// Robot-local plane. Dimensions in metres from the IRB 4600-40/2.55 URDF.
// q2 rotates the upper arm away from vertical; the 175 mm offset between
// q3 and q4 is part of the rigid forearm, not an extendible link.
export const joints={base:.495,shoulder:.175,upper:1.095,offset:.175,fore:1.27,wrist:.135}
const length=Math.hypot(joints.fore,joints.offset)
const bend=Math.atan2(joints.offset,joints.fore)
const acos=(x:number)=>Math.acos(MathUtils.clamp(x,-1,1))
export function solveShoulder(radius:number,height:number,pitch:number){
  const x=radius-joints.shoulder,y=height-joints.base,a=joints.upper,b=length
  const d=Math.max(1e-6,Math.hypot(x,y)),heading=Math.atan2(y,x)
  const shoulder=Math.PI/2-heading-acos((d*d+a*a-b*b)/(2*d*a))
  const fore=bend-heading+acos((d*d+b*b-a*a)/(2*d*b))
  return {shoulder,elbow:fore-shoulder,wrist:pitch-fore}
}
