import type {Bench} from './bench.ts'
import type {Duel} from './duel.ts'
import {GridRace} from './grid-race.ts'
import type {LapTimer} from './course.ts'

// Snapshot only scalar simulation state and scalar arrays; geometry, Course,
// materials, event handlers, DOM, and other object graphs remain live. This
// explicitly traverses physics/AI/timing records and avoids cloning WebGL.
type Scalar=number|string|boolean|null|undefined
export type Flat=Record<string,Scalar|Scalar[]>
const scalar=(v:unknown):v is Scalar=>v==null||typeof v==='number'||typeof v==='string'||typeof v==='boolean'
export function flatState(value:object):Flat{
  const state:Flat={}
  for(const [key,v] of Object.entries(value)){
    if(scalar(v))state[key]=v
    else if(Array.isArray(v)&&v.every(scalar))state[key]=[...v]
  }
  return state
}
export function restoreFlat(target:object,state:Flat){for(const [key,v] of Object.entries(state))Object.assign(target,{[key]:Array.isArray(v)?[...v]:v})}
function benchState(b:Bench){const d=b.dynamics;return {bench:flatState(b),dynamics:flatState(d),path:flatState(d.path),tyres:d.tyres.map(flatState)}}
function restoreBench(b:Bench,state:ReturnType<typeof benchState>){const d=b.dynamics;restoreFlat(b,state.bench);restoreFlat(d,state.dynamics);restoreFlat(d.path,state.path);d.tyres.forEach((t,i)=>restoreFlat(t,state.tyres[i]))}
function timerState(timer:LapTimer){return {timer:flatState(timer),splits:flatState(timer.splits)}}
function restoreTimer(timer:LapTimer,state:ReturnType<typeof timerState>){restoreFlat(timer,state.timer);restoreFlat(timer.splits,state.splits)}
export function raceState(g:Duel){return {game:flatState(g),player:benchState(g.player),rival:benchState(g.rival),timer:timerState(g.timer),other:timerState(g.other),drivers:g instanceof GridRace?g.drivers.map(d=>({driver:flatState(d),car:benchState(d.car),tyres:flatState(d.tyres)})):[]}}
export type RaceState=ReturnType<typeof raceState>
export function restoreRace(g:Duel,state:RaceState){
  restoreFlat(g,state.game);restoreBench(g.player,state.player);restoreBench(g.rival,state.rival)
  restoreTimer(g.timer,state.timer);restoreTimer(g.other,state.other)
  if(g instanceof GridRace){if(g.drivers.length!==state.drivers.length)throw Error('Race roster changed');g.drivers.forEach((d,i)=>{const s=state.drivers[i];restoreFlat(d,s.driver);restoreBench(d.car,s.car);restoreFlat(d.tyres,s.tyres)})}
}
export class CheckpointHistory<T>{
  private entries:{time:number,state:T}[]=[]
  readonly window:number;readonly interval:number
  constructor(window=8,interval=.25){this.window=window;this.interval=interval}
  get seconds(){return this.entries.length>1?this.entries.at(-1)!.time-this.entries[0].time:0}
  get oldest(){return this.entries[0]?.time}
  clear(){this.entries=[]}
  record(time:number,read:()=>T){
    if(!Number.isFinite(time)||this.entries.length&&time-this.entries.at(-1)!.time<this.interval-1e-6)return
    this.entries.push({time,state:read()})
    while(this.entries.length>1&&this.entries[1].time<time-this.window)this.entries.shift()
  }
  target(now:number,seconds=5){
    if(!this.entries.length)return
    let i=this.entries.findLastIndex(e=>e.time<=now-seconds)
    if(i<0)i=0
    const entry=this.entries[i]
    if(now-entry.time<.20)return
    return {...entry,seconds:now-entry.time,index:i}
  }
  rewind(now:number,seconds=5){
    const entry=this.target(now,seconds)
    if(!entry)return
    this.entries=this.entries.slice(0,entry.index+1)
    return entry
  }
}
