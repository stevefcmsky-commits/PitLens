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

// Painted bodywork drains much faster than the ground. Snow thaw feeds a
// little residual liquid water; precipitation/clear transitions are gradual.
// Time constants are accelerated art-direction values, not measured F1 data.
export function advanceBodySurface(state:SurfaceDeposit,weather:StudioWeather,seconds:number):SurfaceDeposit{
  const dt=Math.max(0,seconds)
  if(weather==='rain'){
    const melt=Math.min(state.snow,dt/11)
    return {water:clamp(state.water+dt/10+melt*.37),snow:clamp(state.snow-melt)}
  }
  const drain=(water:number,tau:number)=>{const film=clamp(water*Math.exp(-dt/tau));return film<.002?0:film}
  if(weather==='snow')return {water:drain(state.water,4),snow:clamp(state.snow+dt/22)}
  const melt=Math.min(state.snow,dt/30)
  return {water:drain(state.water+melt*.60,5),snow:clamp(state.snow-melt)}
}
