import {clamp} from './contact.ts'
import type {Level,LineProfile} from './race-line.ts'

// These are skill settings for fictional computer opponents, not telemetry
// or measured 2026 team/driver performance. Even Club uses race-car speed;
// the difference comes from braking margins, launches, racecraft and reserves.
export type GridPace=LineProfile&{reaction:number,jitter:number,launch:number,power:number,headway:number,anticipate:number,slew:number,defend:boolean,energy:number}
export const gridPace:Record<Level,GridPace>={
  club:{lateral:9.2,aero:.0003,braking:8.6,brakeAero:.00045,cap:77,reaction:.25,jitter:.20,launch:.86,power:.90,headway:.23,anticipate:33,slew:2.35,defend:false,energy:.45},
  sport:{lateral:11.4,aero:.00065,braking:10.8,brakeAero:.00075,cap:84,reaction:.17,jitter:.125,launch:.97,power:1,headway:.17,anticipate:43,slew:2.65,defend:true,energy:.68},
  pro:{lateral:13.4,aero:.0010,braking:12.4,brakeAero:.0011,cap:89,reaction:.135,jitter:.09,launch:1.02,power:1.025,headway:.135,anticipate:55,slew:2.9,defend:true,energy:.85},
}
// Based on the *project's* generic Bench straight-line envelope: around 3 s
// 0–100 and 9.3 s 0–300 in a full-power, straight-wing run, not an F1 timing claim.
const envelope=[[0,8.1],[13.89,9.7],[27.78,11],[41.67,12.1],[55.56,10.2],[69.44,7],[83.33,4],[88.89,2.25],[95,0]]
export function gridAcceleration(speed:number,p:GridPace,pace:number,boost:number,tow:number){
  const i=envelope.findIndex(([v])=>v>speed)
  if(i<0)return 0
  const a=envelope[Math.max(0,i-1)],b=envelope[i],k=clamp((speed-a[0])/(b[0]-a[0]||1))
  const engine=a[1]+k*(b[1]-a[1]),pickup=1+(p.launch-1)*clamp(1-speed/25)
  return Math.max(0,engine*p.power*pace*pickup+(boost*1.15+tow*.85)*clamp((speed-28)/25))
}
export function newDriverPace(grid:number,seed:number,p:GridPace){
  // Deterministic driver-specific reaction, confidence and acceleration.
  // Grid position has a little correlation to pace but no team gets a hidden bonus.
  let x=(Math.imul(grid+1,0x9e3779b1)^seed)>>>0
  const random=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}
  return {pace:.968+.068*random()+.021*(22-grid)/21,reaction:p.reaction+p.jitter*random(),reserve:p.energy*(.82+.18*random()),aggression:.7+.3*random()}
}
