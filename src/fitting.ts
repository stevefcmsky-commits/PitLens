import type {Part} from './car'

// Each part first lines up with the locating faces, then travels along
// the fitting axis. Distances are display offsets in metres.
type Track=[number,number,number,number,number]
// Start, finish and approach vector. Carry joined aero surfaces as units
// to keep their mounting faces coincident throughout the move.
const nose:Track=[0,.84,-1.18,0,0],rear:Track=[.18,.84,0,.86,0]
const engine:Track=[0,.84,.92,.48,0],tray:Track=[0,.84,0,-.215,0]
const travel:Record<Part,Track>={
  chassis:[0,1,0,0,0],battery:[0,.84,0,-.236,0],
  v6:engine,electric:engine,
  turbo:[0,.39,0,.64,0],gearbox:[.31,.66,.95,0,0],
  exhaust:[.39,.74,.88,0,0],'rain-light':[.59,.84,1.08,0,0],
  floor:tray,boards:tray,
  'front-suspension':[0,.52,0,0,.58],'rear-suspension':[.07,.59,0,0,.58],
  brakes:[.54,.84,0,0,.92],
  cockpit:[0,.52,0,.72,0],halo:[.43,.84,0,1.32,0],
  sidepods:[0,.47,0,0,.87],'engine-cover':[.26,.68,0,1.02,0],
  mirrors:[.58,.84,0,.26,.56],cameras:[.59,.84,0,1.36,0],
  nose,'front-wing':nose,'front-plates':nose,
  'rear-wing':rear,'rear-plates':rear,ftm:[0,.42,.69,0,0],
  'front-wheels':[.09,.84,0,0,.83],'rear-wheels':[0,.75,0,0,.83]
}
export const durations=[0,1.74,2.12,2.35,1.65,2.33,2.58,2.36,2.14,1.88,2.62]
export function smooth(x:number){
  const t=Math.max(0,Math.min(1,x))
  return t*t*t*(10+t*(-15+6*t))
}
// Clearance paths for the individual shells, in car coordinates. Keep
// the rear plane and its endplates on the same rigid trajectory.
function route(key:Part,team:string){
  const [start,end,x,y,z]=travel[key]
  let axis=[x,y,z]
  if(key==='sidepods'){
    if(team==='aud')axis=[0,.75,.28]
    else if(['fer','mer','rbr','wil','vca','cad'].includes(team))axis=[0,.9,0]
  }
  if((key==='rear-wing'||key==='rear-plates')&&['fer','mcl','rbr','wil','alp','aud','mer'].includes(team)){
    axis=team==='aud'||team==='mer'?[.94,0,0]:[1.1,.27,0]
  }
  if(key==='rear-suspension'&&team==='mer')axis=[0,.08,.55]
  if(key==='front-suspension'&&team==='amr')axis=[-.54,.28,.44]
  if(key==='mirrors'&&(team==='amr'||team==='aud'))axis=[0,.68,0]
  return [start,end,...axis]
}
export function fitting(key:Part,side:number,u:number,team=''){
  const [start,end,x,y,z]=route(key,team)
  const t=(u-start)/(end-start)
  const approach=1-smooth(t/.69),seat=1-smooth((t-.52)/.48)
  const remaining=.79*approach+.21*seat
  return {
    x:x*remaining,y:y*((key==='v6'||key==='electric')?approach:remaining),z:z*side*remaining,
    yaw:0,pitch:0,remaining
  }
}
