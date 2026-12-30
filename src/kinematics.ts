import ratios from '../data/transmission.json' with {type:'json'}
// Dimensions and rates below describe the cutaway, not race telemetry.
// 80 mm bore, 1.6 L across six cylinders. FIA 2026 C5.4.
const radius=.0016/(6*Math.PI*.04**2*2),rod=.12
export const borePitch=.101
// Representative timing, not a manufacturer's firing order or cam profile.
export function valvePhase(index:number,intake:boolean,theta:number){
  const side=index%2?1:-1
  const cycle=theta+Math.floor(index/2)*Math.PI*2/3-side*Math.PI/6
  const revolution=[0,1,1,0,0,1][index]*Math.PI*2
  return (cycle+revolution-(intake?2.5:1.5)*Math.PI)/2
}
export function valveLift(phase:number){
  return .009*Math.max(0,Math.cos(phase*2))**2*(Math.cos(phase)>0?1:0)
}
export const rodLength=rod
export const crankRadius=radius
export function piston(index:number,theta:number){
  const side=index%2?1:-1
  const bank=side*Math.PI/4
  const phase=theta+Math.floor(index/2)*Math.PI*2/3+side*Math.PI/12
  const x=(Math.floor(index/2)-1)*borePitch+side*.011
  const pinY=radius*Math.cos(phase),pinZ=radius*Math.sin(phase)
  const tilt=bank-Math.asin(radius*Math.sin(phase-bank)/rod)
  const y=pinY+rod*Math.cos(tilt),z=pinZ+rod*Math.sin(tilt)
  return {x,bank,y,z,pinY,pinZ,tilt}
}
// A common pitch diameter sum keeps every pair on the same two shafts.
export const toothCounts=[18,21,24,28,31,34,36,38]
export const totalTeeth=70
// The unknown final drive and tyre radius cancel in the relative speeds.
// Use 1:1 as the eighth gear reference in this illustrative gear train.
export function gearsFor(id:keyof typeof ratios){
  const {rate}=ratios[id]
  return rate.map(v=>Math.round(totalTeeth*rate[7]/(rate[7]+v)))
}
export const outputAngle=(i:number,theta:number,counts=toothCounts)=>-theta*counts[i]/(totalTeeth-counts[i])
