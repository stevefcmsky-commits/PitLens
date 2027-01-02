export type StudioWeather='clear'|'rain'|'snow'
export type SurfaceDeposit={water:number,snow:number}
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
// Visual accumulation is accelerated for an interactive shoot, not a
// prediction of real precipitation rates. Deposits drain/melt after clearing.
export function advanceSurface(state:SurfaceDeposit,weather:StudioWeather,seconds:number):SurfaceDeposit{
  const dt=Math.max(0,seconds)
  if(weather==='rain')return {water:clamp(state.water+dt/17),snow:clamp(state.snow-dt/12)}
  if(weather==='snow')return {water:clamp(state.water-dt/24),snow:clamp(state.snow+dt/24)}
  return {water:clamp(state.water-dt/22),snow:clamp(state.snow-dt/35)}
}
