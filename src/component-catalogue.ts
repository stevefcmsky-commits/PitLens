import type {Part} from './car'
import {guide} from './parts.ts'
import {inspection,type Inspection} from './inspection.ts'
import {stepsFor} from './fitting.ts'

export type ComponentInfo={
  key:string,part:Part,layer?:string,
  name:[string,string],note:[string,string],
  parent:[string,string],step:number
}
type Inspect=(part:Part)=>Inspection|undefined
// One catalogue supplies both the assembly inventory and the exploded view.
// A team mate uses the same model/kit while retaining their selected decals.
export function componentInfo(part:Part,team:string,id?:string,find?:Inspect):ComponentInfo|undefined{
  const row=guide[part]
  if(!row||part==='ftm'&&team!=='fer')return
  const step=stepsFor(team).findIndex(s=>s[2].includes(part))
  if(id){
    const item=(find?find(part):inspection(part,team))?.layers.find(l=>l.id===id)
    if(!item)return
    return {key:part+'/'+id,part,layer:id,name:item.name,note:item.note,parent:[row[0],row[1]],step}
  }
  return {key:part,part,name:[row[0],row[1]],note:[row[2],row[3]],parent:[row[0],row[1]],step}
}
export function componentCatalogue(team:string,find?:Inspect){
  return stepsFor(team).flatMap(step=>step[2].flatMap(part=>{
    const info=componentInfo(part,team,undefined,find)
    if(!info)return []
    const layers=(find?find(part):inspection(part,team))?.layers??[]
    return [info,...layers.map(layer=>componentInfo(part,team,layer.id,find)!)]
  }))
}