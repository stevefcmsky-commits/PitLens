import type {Part} from './car'

const steps:[string,string,Part[],number[]][]=[
 ['生存舱','Survival cell',['chassis'],[]],
 ['储能系统','Energy store',['battery'],[0]],
 ['混动总成','V6 & MGU-K',['v6','electric'],[1]],
 ['增压与传动','Turbo & drive',['turbo','gearbox'],[2]],
 ['底板','Floor',['floor','boards'],[3]],
 ['前后悬架','Suspension',['front-suspension','rear-suspension'],[4]],
 ['座舱防护','Cockpit',['cockpit','halo'],[0]],
 ['车身与排气','Bodywork & exhaust',['sidepods','engine-cover','cameras','mirrors','exhaust'],[5,6]],
 ['鼻锥与前翼','Nose & wing',['nose','front-wing','front-plates'],[5]],
 ['尾翼组件','Rear wing',['rear-wing','rear-plates','ftm','rain-light'],[3,7]],
 ['制动与四轮','Brakes & wheels',['brakes','front-wheels','rear-wheels'],[8,9]]
]

export function stepsFor(team:string){
  // Respect captive fasteners and the shape of the supplied shells. The
  // R26 mirror stalks are part of the survival cell in this presentation.
  if(team!=='aud'&&team!=='rbr')return steps
  const plan:typeof steps=steps.map(([zh,en,parts,requires])=>[zh,en,parts.slice(),requires])
  const move=(part:Part,from:number,to:number)=>{
    plan[from][2]=plan[from][2].filter(p=>p!==part)
    plan[to][2].push(part)
  }
  if(team==='aud'){
    move('mirrors',7,0);move('rear-suspension',5,10)
    plan[5][0]='前悬架';plan[5][1]='Front suspension'
    plan[10][0]='后悬架、制动与四轮';plan[10][1]='Rear suspension, brakes & wheels'
  }else move('boards',4,7)
  return plan
}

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
  exhaust:[.67,.9,.88,0,0],'rain-light':[.59,.84,1.08,0,0],
  floor:tray,boards:tray,
  'front-suspension':[0,.52,0,0,.58],'rear-suspension':[.07,.59,0,0,.58],
  brakes:[0,.4,0,0,.65],
  cockpit:[0,.52,0,.72,0],halo:[.43,.84,0,1.32,0],
  sidepods:[0,.47,0,0,.87],'engine-cover':[.26,.68,0,1.02,0],
  mirrors:[.58,.84,0,.26,.56],cameras:[.59,.84,0,1.36,0],
  nose,'front-wing':nose,'front-plates':nose,
  'rear-wing':rear,'rear-plates':rear,ftm:[0,.42,.69,0,0],
  'front-wheels':[.4114,.84,0,0,.83],'rear-wheels':[.36,.78857,0,0,.83]
}
export const durations=[0,3.8,5.25,4.85,1.65,2.14,2.58,4.10,2.14,1.88,3.08]
// Retain the existing dependency order and original rigid-body clearance
// routes. The three core packages now assemble their actual layered
// constituents before carrying the finished module into the car.
export const workshopOrder:Partial<Record<Part,readonly string[]>>={
  battery:['cooling','modules','bus','control','lid'],
  v6:['crank','rod','piston','heads','valve','cam','covers','injection','water','manifold','intake','cooler','mount'],
  electric:['stator','coils','rotor','cap'],
  turbo:['bearings','rotor','case','cold','hot'],
  gearbox:['drive','driven','selector','finaldrive','differential','couplings','tail'],
  sidepods:['lines','core','duct','shell'],
  'engine-cover':['inlet','divider','auxiliary','shell']
}
export function workshopTiming(step:number,u:number){
  const p=Math.max(0,Math.min(1,u))
  if(step===1){
    // Assemble the pack beside the survival cell, transfer beneath it,
    // and only then follow the original upward seating route.
    return {phase:Math.min(1,p/.48),fit:Math.max(0,(p-.68)/.32),transfer:1-smooth((p-.48)/.20)}
  }
  if(step===7)return {phase:Math.min(1,p/.48),fit:Math.max(0,(p-.48)/.52),transfer:0}
  if(step===2||step===3)return {phase:Math.min(1,p/.56),fit:Math.max(0,(p-.56)/.44),transfer:0}
  return {phase:1,fit:p,transfer:0}
}
export function smooth(x:number){
  const t=Math.max(0,Math.min(1,x))
  return t*t*t*(10+t*(-15+6*t))
}
// Clearance paths for the individual shells, in car coordinates. Keep
// the rear plane and its endplates on the same rigid trajectory.
function route(key:Part,team:string){
  // These shells contain the exhaust tip fairing or camera mount in the
  // cover itself. Carry those inserts with the cover, just like endplates.
  if(key==='cameras'&&team==='amr'||key==='exhaust'&&['rbr','cad','aud'].includes(team))return travel['engine-cover']
  if(team==='rbr'&&key==='boards')key='sidepods'
  if(team==='rbr'&&key==='mirrors')return [.58,.84,0,.26,1]
  if(team==='aud'&&key==='rear-suspension')return [0,.235,0,0,.58]
  if(team==='aud'&&key==='brakes')return [.215,.44,0,0,.65]
  const [start,end,x,y,z]=travel[key]
  let axis=[x,y,z]
  if(key==='sidepods'){
    if(team==='aud')axis=[.08,.75,.14]
    else if(team==='fer')axis=[-.78,.75,.28]
    else if(team==='mer')axis=[-.78,.42,0]
    else if(team==='amr')axis=[-.42,.75,.28]
    else if(['rbr','wil','vca','cad'].includes(team))axis=[0,.9,0]
  }
  if((key==='rear-wing'||key==='rear-plates')&&['fer','mcl','rbr','wil','alp','aud','mer'].includes(team)){
    axis=team==='aud'||team==='mer'?[.94,0,0]:[1.1,.27,0]
  }
  if(key==='rear-suspension'&&team==='mer')axis=[0,.08,.55]
  if(key==='front-suspension'&&team==='amr')axis=[-.54,.28,.44]
  if(key==='rear-suspension'&&team==='amr')axis=[.42,0,.46]
  if(key==='mirrors'&&team==='amr')axis=[-.78,.2,0]
  if(key==='boards'&&team==='aud')axis=[0,-.215,.04]
  if(key==='rear-wheels'&&team==='mer')axis=[.08,.42,1.1]
  if(key==='cockpit'&&team==='cad')axis=[-.42,.75,0]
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
