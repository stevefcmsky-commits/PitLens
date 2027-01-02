import type {Compound} from './service.ts'
import {clamp} from './contact.ts'

export const weatherModes=['dry','light','rain','snow','dynamic','random'] as const
export type WeatherMode=typeof weatherModes[number]
export const weatherMode=(v:string|null,defaultMode:WeatherMode='dry')=>weatherModes.includes(v as WeatherMode)?v as WeatherMode:defaultMode
export type RaceTime=number|'random'
export function raceTime(value:string|null):RaceTime{
  if(value==='random')return 'random'
  const n=value!==null&&value.trim()!==''?Number(value):14
  return Number.isInteger(n)&&n>=0&&n<=23?n:14
}
export const raceHour=(time:RaceTime,seed:number)=>time==='random'?Math.abs(Math.imul(seed,1664525)+1013904223)%24:time
export function daylight(hour:number){
  const sun=Math.sin((hour-6)*Math.PI/12)
  return {hour,day:clamp(sun*1.35),dusk:Math.max(0,1-Math.abs(sun)*3.8)}
}
export type WeatherState={rain:number,water:number,snow:number,snowfall:number}
export const dryWeather:WeatherState={rain:0,water:0,snow:0,snowfall:0}
export function weatherIntensity(value:string|null|number,defaultValue=1){
  const n=value!==null&&value!==''?Number(value):defaultValue
  return Number.isFinite(n)?clamp(n):defaultValue
}

/** Absolute time based, deterministic and frame-rate independent. Fixed
 * initial conditions preserve preset rain starts; snowfall deposits over time.
 * A changed offline forecast starts a fresh segment with the existing surface
 * state rather than retroactively rescaling accumulated snow. */
export function raceWeather(mode:WeatherMode,elapsed:number,seed:number,rainStrength=1,snowStrength=1,initial?:Pick<WeatherState,'water'|'snow'>,forecastElapsed=elapsed):WeatherState{
  if(mode==='random')mode=(['dry','light','rain','dynamic','snow'] as const)[Math.abs(Math.imul(seed,11939)^seed>>>5)%5]
  const t=Math.max(0,elapsed),r=weatherIntensity(rainStrength),s=weatherIntensity(snowStrength)
  if(mode==='snow'){
    const snow=s?1-(1-(initial?.snow??0))*Math.exp(-t*s/43):(initial?.snow??0)*Math.exp(-t/100)
    return {rain:0,water:(initial?.water??0)*Math.exp(-t/25),snow,snowfall:s}
  }
  let rain=0,water=0
  if(mode==='light'){rain=.34*r;water=.37*r}
  if(mode==='rain'){rain=.85*r;water=.84*r}
  if(mode==='dynamic'){
    const onset=32+(seed%13),period=270+(seed%31),phase=Math.max(0,forecastElapsed)%period-onset
    rain=clamp(phase/20)*clamp((146-phase)/30)*r
    water=clamp((phase-7)/48)*clamp((period-onset-8-phase)/66)*.88*r
  }
  if(!initial)return {rain,water,snow:0,snowfall:0}
  const snow=initial.snow*Math.exp(-t/(rain>.01?35:100))
  // Melting snow contributes liquid water; drainage is gradual.
  water=clamp(water+(initial.water-water)*Math.exp(-t/24)+(initial.snow-snow)*.48*Math.exp(-t/70))
  return {rain,water,snow,snowfall:0}
}
export const suggestedTyre=(water:number,snow=0):Compound=>snow>.53?'snow':water>.63?'wet':water>.24?'intermediate':'medium'
export const wearPercent=(values:readonly number[])=>Math.max(0,Math.min(100,Math.round(Math.max(0,...values)*100)))

/** One marked service strip at the right margin of the start sector.
 * It deliberately stays on the existing paved surface; no track teleport. */
export function serviceBay(at:number,offset:number){
  return {approach:at>=12&&at<=118&&offset< -2.45&&offset> -4.65,
    box:at>=46&&at<=112&&offset< -2.6&&offset> -4.25}
}
export function canService(at:number,offset:number,speed:number,headingError:number,requested:boolean){
  return requested&&serviceBay(at,offset).box&&speed<=.12&&Math.abs(headingError)<.30
}
