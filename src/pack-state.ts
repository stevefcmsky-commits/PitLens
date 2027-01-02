import {isCompound,type Compound} from './service.ts'
import type {AiPitPhase} from './ai-tyres.ts'
import type {GridDriver} from './grid-race.ts'
export type PackState={x:number,z:number,heading:number,speed:number,progress:number,steer:number,wheelTravel:[number,number,number,number],finish:number|null,compound?:Compound,wear?:number,stops?:number,pit?:AiPitPhase}
export const packState=(d:GridDriver):PackState=>({x:d.car.dynamics.path.x,z:d.car.dynamics.path.z,heading:Math.atan2(Math.sin(d.car.dynamics.path.heading),Math.cos(d.car.dynamics.path.heading)),speed:d.speed*3.6,progress:d.at,steer:d.steer,wheelTravel:[...d.wheelTravel],finish:Number.isFinite(d.finish)?d.finish:null,compound:d.tyres.compound,wear:Math.round(d.tyres.wear*1000)/1000,stops:d.tyres.stops,pit:d.tyres.phase})
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
export function validatePack(value:unknown,count:number,length:number,laps:number):PackState[]|undefined{
  if(!Array.isArray(value)||value.length!==count)return
  if(value.some((v:PackState)=>!v||![v.x,v.z,v.heading,v.speed,v.progress,v.steer].every(finite)||Math.abs(v.x)>50000||Math.abs(v.z)>50000||Math.abs(v.heading)>Math.PI+.01||v.speed<0||v.speed>450||Math.abs(v.steer)>1||v.progress< -200||v.progress>length*(laps+25)||!Array.isArray(v.wheelTravel)||v.wheelTravel.length!==4||v.wheelTravel.some(t=>!finite(t)||t<0||t>length*(laps+26))||v.finish!==null&&(!finite(v.finish)||v.finish<0||v.finish>420*laps)||v.compound!==undefined&&!isCompound(v.compound)||v.wear!==undefined&&(!finite(v.wear)||v.wear<0||v.wear>1)||v.stops!==undefined&&(!Number.isInteger(v.stops)||v.stops<0||v.stops>100)||v.pit!==undefined&&!['race','queued','approach','service','exit'].includes(v.pit)))return
  return value
}
export function interpolatePack(a:PackState,b:PackState,t:number):PackState{
  const f=Math.max(0,Math.min(1,t)),mix=(x:number,y:number)=>x+(y-x)*f
  return {...b,x:mix(a.x,b.x),z:mix(a.z,b.z),heading:a.heading+Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading))*f,steer:mix(a.steer,b.steer),speed:mix(a.speed,b.speed),wheelTravel:a.wheelTravel.map((v,i)=>mix(v,b.wheelTravel[i])) as PackState['wheelTravel']}
}
