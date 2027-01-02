// Relative teaching speed, never the vehicle's actual crank/rotor RPM.
export const minMechanicalRate=.25
export const maxMechanicalRate=12
export const mechanicalRateStep=.25
export type MechanicalRate=number
export const defaultMechanicalRate:MechanicalRate=1.5
export const teachingAngularSpeed=4.5

export function mechanicalRateOf(value:number|string):MechanicalRate|undefined{
  if(typeof value==='string'&&!value.trim())return
  const n=Number(value)
  return Number.isFinite(n)&&n>=minMechanicalRate&&n<=maxMechanicalRate?n:undefined
}
export function advanceMechanicalAngle(theta:number,elapsed:number,rate:MechanicalRate,playing:boolean){
  if(!playing||!Number.isFinite(elapsed)||elapsed<=0)return theta
  // Keep the existing frame budget: a stalled/background tab does not
  // skip a large section of the combustion or meshing cycle on resume.
  return theta+Math.min(.05,elapsed)*teachingAngularSpeed*rate
}
