// A visible teaching cycle, not the vehicle's real crank/rotor RPM.
// The slow preset preserves the original 2.25 rad/s inspection motion;
// standard doubles it and fast makes the component mechanism easier to
// watch when the viewer wants a continuous cycle.
export const mechanicalRates=[.5,1,2] as const
export type MechanicalRate=typeof mechanicalRates[number]
export const defaultMechanicalRate:MechanicalRate=.5
export const teachingAngularSpeed=4.5

export function mechanicalRateOf(value:number|string):MechanicalRate|undefined{
  const n=Number(value)
  return mechanicalRates.find(v=>v===n)
}
export function advanceMechanicalAngle(theta:number,elapsed:number,rate:MechanicalRate,playing:boolean){
  if(!playing||!Number.isFinite(elapsed)||elapsed<=0)return theta
  // Keep the existing frame budget: a stalled/background tab does not
  // skip a large section of the combustion or meshing cycle on resume.
  return theta+Math.min(.05,elapsed)*teachingAngularSpeed*rate
}