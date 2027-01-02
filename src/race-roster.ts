import {teams,seasonNumbers,type TeamID} from './teams.ts'
export type Identity={id:TeamID,number:number}
export type PerformanceMode='equal'|'reference'
export const performanceMode=(value:unknown):PerformanceMode=>value==='reference'?'reference':'equal'
// Best lap per team normalized by each round's best. Median of 20 bundled
// qualifying rounds. Educational pace handicap, NOT measured race-car power.
export const referencePace:Record<TeamID,number>={"mcl":0.99575,"rbr":0.99546,"aud":0.98425,"alp":0.9851,"cad":0.96349,"mer":1.0,"amr":0.9642,"fer":0.99632,"vca":0.98705,"wil":0.97584,"haa":0.97807}
export const paceFactor=(id:TeamID,mode:PerformanceMode)=>mode==='equal'?1:referencePace[id]
export const roster=teams.flatMap(t=>seasonNumbers[t.id].map(number=>({id:t.id,number})))
export const identity=(id:TeamID,number?:number):Identity=>({id,number:seasonNumbers[id].includes(number as never)?number!:seasonNumbers[id][0]})
export const sameDriver=(a:Identity,b:Identity)=>a.id===b.id&&a.number===b.number
export const rosterWithout=(humans:readonly Identity[],seed:number,count=22-humans.length)=>{
  const remaining=roster.filter(r=>!humans.some(h=>sameDriver(h,r))),out:Identity[]=[]
  for(let i=0;i<count&&remaining.length;i++)out.push(remaining.splice((seed+i*7)%remaining.length,1)[0])
  return out
}
export const aiCount=(v:unknown)=>Number(v)===20?20:Number(v)===6?6:0
export type RaceEntry=Identity&{label:string,progress:number,finish:number|null,penalty:number}
export function classify(entries:readonly RaceEntry[]){
  return [...entries].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish+a.penalty-b.finish-b.penalty:a.finish!==null?-1:b.finish!==null?1:b.progress-a.progress)
}
