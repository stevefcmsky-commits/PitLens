import {Sector,SectorRun,type SetupTrack} from './sector.ts'
import {load,neutral,stopDistance,type Setup} from './handling.ts'

// A reproducible experiment on the existing sector model. Both variants use
// exactly the same fixed-step driver policy, including the existing adaptive
// braking policy. These are simulated results, not team or track telemetry.
export type SetupFrame={
  time:number,distance:number,speed:number,slide:number,clearance:number,down:number,drag:number,
  brake:boolean,gripUse:number
}
export type SetupResult={
  plan:Sector,frames:SetupFrame[],outcome:NonNullable<SectorRun['result']>,
  seconds:number|null,topSpeed:number,cornerSpeed:number|null,minClearance:number,
  strikeDistance:number,dragWork:number,maxSlide:number,brakingDistance:number
}

export const setupPresets={
  neutral:{...neutral},
  corner:{front:3,wing:0,ride:3,stiff:95},
  straight:{front:-2,wing:.85,ride:6,stiff:110},
  kerb:{front:1,wing:0,ride:10,stiff:85},
} as const satisfies Record<string,Setup>
export type SetupPreset=keyof typeof setupPresets

export function runSetup(config:Setup,track:SetupTrack):SetupResult{
  const plan=new Sector(config,track),run=new SectorRun(plan)
  let topSpeed=run.v*3.6,cornerSpeed=Infinity,minClearance=Infinity,strikeDistance=0,dragWork=0,maxSlide=0,brakingDistance=0
  const frames:SetupFrame[]=[]
  const frame=(brake:boolean):SetupFrame=>{
    const speed=run.v*3.6,p=load(speed,config),f=plan.at(run.v)
    const curve=plan.sample(run.distance).curve
    return {time:run.t,distance:run.distance,speed,slide:run.slide,
      clearance:27+config.ride-p.compression,down:p.down,drag:p.drag,brake,
      gripUse:Math.abs(run.v*run.v*curve)/Math.max(.01,f.grip)}
  }
  let prev=frame(false)
  frames.push(prev);minClearance=prev.clearance
  for(let step=1;!run.result&&step<=6000;step++){
    const brake=run.v>run.target*.96
    run.advance(1/120,1,0,true)
    const next=frame(brake),d=next.distance-prev.distance
    topSpeed=Math.max(topSpeed,next.speed)
    if(Math.abs(plan.sample(next.distance).curve)>1e-6)cornerSpeed=Math.min(cornerSpeed,next.speed)
    minClearance=Math.min(minClearance,next.clearance)
    if(next.clearance<7)strikeDistance+=d
    if(brake)brakingDistance+=d
    dragWork+=(prev.drag+next.drag)*.5*d/1000 // kJ of aerodynamic drag work, not fuel/ERS use
    maxSlide=Math.max(maxSlide,Math.abs(next.slide))
    if(step%4===0||run.result)frames.push(next)
    prev=next
  }
  const outcome=run.result??'time'
  return {plan,frames,outcome,seconds:outcome==='finish'?run.t:null,topSpeed,cornerSpeed:Number.isFinite(cornerSpeed)?cornerSpeed:null,
    minClearance,strikeDistance,dragWork,maxSlide,brakingDistance}
}

export function atSetup(result:SetupResult,value:number,axis:'distance'|'time'='distance'){
  const points=result.frames,last=points.at(-1)!
  if(value<=0)return points[0]
  if(value>last[axis]+1e-7)return undefined // never extrapolate a failed or completed run
  if(value>=last[axis])return last
  let lo=0,hi=points.length-1
  while(hi-lo>1){
    const i=(lo+hi)>>1
    if(points[i][axis]<=value)lo=i
    else hi=i
  }
  const a=points[lo],b=points[hi],u=(value-a[axis])/Math.max(1e-9,b[axis]-a[axis])
  const lerp=(k:Exclude<keyof SetupFrame,'brake'>)=>a[k]+(b[k]-a[k])*u
  return {time:lerp('time'),distance:lerp('distance'),speed:lerp('speed'),slide:lerp('slide'),clearance:lerp('clearance'),
    down:lerp('down'),drag:lerp('drag'),gripUse:lerp('gripUse'),brake:a.brake}
}

export const setupMetrics=[
  'seconds','topSpeed','cornerSpeed','minClearance','strikeDistance','dragWork','brakingDistance','maxSlide'
] as const

export function setupAtSpeed(config:Setup,speed:number){
  const p=load(speed,config)
  return {...p,stopping:stopDistance(speed,config),clearance:27+config.ride-p.compression}
}