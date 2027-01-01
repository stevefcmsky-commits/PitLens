import {MathUtils} from 'three'
import type {Part} from './car.ts'

// A manufacturing narrative in seven different camera setups. The initial
// bay has no visible car at all; each subsystem arrives before body closure.
export const assemblyDuration=18
export function advanceAssembly(p:number,dt:number){
  const next=p+Math.max(0,Math.min(dt,.08))/assemblyDuration
  return next>=1-1e-10?1:next
}
const cuts=[0,.15,.29,.45,.61,.76,.89,1]
export function assemblyShot(p:number){
  const progress=MathUtils.clamp(p,0,1)
  let index=0
  while(index<cuts.length-2&&progress>=cuts[index+1])index++
  const local=(progress-cuts[index])/(cuts[index+1]-cuts[index])
  return {index,local}
}
export function assemblyPhase(p:number){return assemblyShot(p).index}
// Briefly dim each motivated cut, not a flash or a constant orbit.
export function assemblyLightGate(p:number){
  let gate=.16+.84*MathUtils.smootherstep(p,0,.035)
  for(const cut of cuts.slice(1,-2)){
    const distance=Math.abs(p-cut)
    gate=Math.min(gate,.15+.85*MathUtils.smootherstep(distance,0,.018))
  }
  return gate
}

type Step=readonly [start:number,end:number,x:number,y:number,z:number]
const front:Step=[.420,.562,-.22,.12,.90]
const rear:Step=[.455,.587,.18,.12,.91]
const frontBrake:Step=[.570,.650,0,.05,.88]
const rearBrake:Step=[.595,.675,0,.05,.89]
const pods:Step=[.590,.729,.03,.36,.98]
const frontWing:Step=[.795,.879,-1.08,.10,0]
const rearWing:Step=[.784,.879,.92,.54,0]
const steps:Record<Part,Step>={
  floor:[.043,.148,0,.78,0],
  battery:[.106,.225,-.03,.70,0],
  chassis:[.153,.291,-.13,1.18,0],
  electric:[.220,.346,.25,.62,.42],
  v6:[.249,.385,.51,.93,0],
  turbo:[.300,.422,.46,.65,0],
  gearbox:[.348,.446,1.03,.36,0],
  exhaust:[.430,.505,.61,.40,0],
  'front-suspension':front,'rear-suspension':rear,brakes:frontBrake,
  cockpit:[.510,.647,-.12,.75,0],
  sidepods:pods,boards:pods,
  'engine-cover':[.648,.775,.06,.99,0],
  halo:[.652,.762,0,.81,0],
  mirrors:[.744,.820,0,.51,.49],
  nose:[.662,.787,-1.03,.19,0],
  'front-wing':frontWing,'front-plates':frontWing,
  'rear-wing':rearWing,'rear-plates':rearWing,
  ftm:[.749,.860,.55,.19,0],'rain-light':[.737,.847,.63,.11,0],
  'front-wheels':[.789,.891,0,0,1.15],
  'rear-wheels':[.768,.876,0,0,1.15],
  cameras:[.731,.824,0,.58,0]
}
export const stroke=(key:Part,axle='')=>key==='brakes'&&axle==='R'?rearBrake:steps[key]
const internals=new Set<Part>(['v6','turbo','battery','electric','gearbox'])
const {smootherstep}=MathUtils

export function assemblyPose(key:Part,side:number,p:number,axle=''){
  const [start,end,x,y,z]=stroke(key,axle)
  const t=(p-start)/(end-start)
  // Last 3.4% is a slow axial seating stroke. Parts never spring past
  // their final mounting position. No assembled body at time zero.
  const left=.966*(1-smootherstep(t,0,.83))+.034*(1-smootherstep(t,.8,1))
  const appear=smootherstep(p,start-.025,start+.048)
  const alpha=appear*(internals.has(key)?1-smootherstep(p,.73,.795):1)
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
