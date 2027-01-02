import type {Compound} from './service.ts'
import {clamp} from './contact.ts'

export const weatherModes=['dry','light','rain','dynamic','random'] as const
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
export type WeatherState={rain:number,water:number}
export const dryWeather:WeatherState={rain:0,water:0}

/** Deterministic weather evaluated from synchronized race elapsed time. No
 * client-dependent random calls or frame-step accumulation. Rates are illustrative. */
export function raceWeather(mode:WeatherMode,elapsed:number,seed:number):WeatherState{
  if(mode==='random')mode=(['dry','light','rain','dynamic'] as const)[Math.abs(Math.imul(seed,11939)^seed>>>5)%4]
  if(mode==='dry')return dryWeather
  if(mode==='light')return {rain:.34,water:.37}
  if(mode==='rain')return {rain:.85,water:.84}
  const onset=32+(seed%13),period=270+(seed%31)
  const time=((Math.max(0,elapsed)%period)+period)%period
  const t=time-onset
  // Leading edge, downpour, clearing sky, slower surface drainage.
  const rain=clamp(t/20)*clamp((146-t)/30)
  const water=clamp((t-7)/48)*clamp((period-onset-8-t)/66)
  return {rain,water:water*.88}
}
export const suggestedTyre=(water:number):Compound=>water>.63?'wet':water>.24?'intermediate':'medium'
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
