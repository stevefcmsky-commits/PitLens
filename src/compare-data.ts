import type {Lap} from './laps'
import type {Team,TeamID} from './teams'

export const maxCars=4
export type Metric='lap'|'model'|'files'

// Swap an already visible team into the requested slot. A single GLB can
// then serve a car for the whole session, even after reordering the grid.
export function replaceSlot(list:Team[],index:number,team:Team){
  const next=list.slice()
  if(index<0||index>=list.length)return next
  const other=next.indexOf(team)
  if(other>=0)next[other]=next[index]
  next[index]=team
  return next
}
export function lineupFor(primary:Team,requested:readonly Team[],all:readonly Team[]){
  const grid=[...new Set([primary,...requested])].slice(0,maxCars)
  if(grid.length<2)grid.push(all.find(t=>t!==primary)!)
  return grid
}

// Compare with the same nearest-sample convention used in the replay.
// Weight by time, as OpenF1 samples do not arrive at equal intervals.
export function lapSummary({samples,duration}:Lap){
  let full=0,braking=0,speed=0,up=0,down=0
  let peak=0,minimum=Infinity,rpm=0
  let start=0
  for(let i=0;i<samples.length;i++){
    const [time,kmh,throttle,brake,gear,revs]=samples[i]
    const stop=i===samples.length-1?duration:(time+samples[i+1][0])*.5
    const dt=stop-start
    speed+=dt*kmh
    if(throttle>=99)full+=dt
    if(brake)braking+=dt
    if(i&&gear>samples[i-1][4])up++
    if(i&&gear<samples[i-1][4])down++
    peak=Math.max(peak,kmh);minimum=Math.min(minimum,kmh)
    rpm=Math.max(rpm,revs)
    start=stop
  }
  return {peak,minimum,rpm,up,down,average:speed/duration,full:full/duration*100,braking:braking/duration*100}
}

export const modelOrigin:Record<TeamID,string>={
  fer:'SF-26',rbr:'RB22',mcl:'MCL40',mer:'W17',amr:'AMR26',aud:'R26',cad:'MAC-26',
  vca:'VCARB 03',alp:'A526',wil:'FW48',haa:'VF-26'
}
