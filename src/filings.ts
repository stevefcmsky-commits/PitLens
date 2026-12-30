import snapshot from '../data/archive.json' with {type:'json'}
import type {Part} from './car'
import type {TeamID} from './teams'
export type Row=[page:number,ordinal:number,name:string,reason:string,zh?:string,en?:string]
export type Report={file:string,date:string,hash:string,teams:Record<TeamID,Row[]>,matches?:Partial<Record<TeamID,Record<number,Example>>>}
export const reports=[...snapshot] as Report[]
export const sourceUrl=(report:Report,page:number)=>`https://www.fia.com/system/files/decision-document/${encodeURIComponent(report.file)}#page=${page}`
const events:Record<string,string>={
  australian:'澳大利亚',chinese:'中国',japanese:'日本',miami:'迈阿密',canadian:'加拿大',monaco:'摩纳哥',
  'barcelona-catalunya':'巴塞罗那',austrian:'奥地利',british:'英国',belgian:'比利时',hungarian:'匈牙利',dutch:'荷兰',
  italian:'意大利',spanish:'西班牙',azerbaijan:'阿塞拜疆',bahrain:'巴林（马来西亚）',singapore:'新加坡',
  united_states:'美国',mexico_city:'墨西哥城',sao_paulo:'圣保罗',las_vegas:'拉斯维加斯',qatar:'卡塔尔',abu_dhabi:'阿布扎比'
}
export function venue(file:string,english:boolean){
  const key=file.split('_grand_prix')[0].slice(5)
  const en=key==='bahrain'?'Bahrain in Malaysia':key.replaceAll('_',' ').replace(/\b[a-z]/g,x=>x.toUpperCase())
  return english||!events[key]?en+' GP':events[key]+'站'
}
const categories:[RegExp,Part,string][]=[
  [/front wing endplate/i,'front-plates','前翼端板'],[/front wing flap/i,'front-wing','前翼襟翼'],[/front wing/i,'front-wing','前翼'],
  [/front suspension/i,'front-suspension','前悬架'],[/front drum/i,'brakes','前轮鼓罩'],[/front corner/i,'front-wheels','前轮区域'],
  [/nose camera/i,'nose','鼻锥摄像机'],[/nose/i,'nose','鼻锥'],[/mirror/i,'mirrors','后视镜及支架'],[/halo/i,'halo','Halo 整流罩'],
  [/rear wing endplate/i,'rear-plates','尾翼端板'],[/rear wing flap/i,'rear-wing','尾翼襟翼'],[/rear wing/i,'rear-wing','尾翼'],
  [/beam wing|brace wing/i,'rear-wing','梁翼与支撑'],[/rear suspension/i,'rear-suspension','后悬架'],
  [/rear corner|rear wheel/i,'rear-wheels','后轮区域'],[/tailpipe/i,'exhaust','排气尾管及支架'],
  [/ris fairing|rear impact/i,'rain-light','后防撞结构区域'],[/tail/i,'rear-wing','车尾导流件'],
  [/floor fences/i,'floor','底板隔板'],[/floor ?board|floor furniture|leading edge|front floor/i,'boards','底板导流结构'],
  [/floor edge|floor corner/i,'floor','底板边缘'],[/floor bib/i,'floor','底板前伸段'],[/floor .*diffuser/i,'floor','底板与扩散器'],
  [/floor/i,'floor','底板'],[/diffuser/i,'floor','扩散器'],[/sidepod inlet/i,'sidepods','侧箱进气口'],[/sidepod/i,'sidepods','侧箱'],
  [/louvre/i,'engine-cover','散热百叶窗'],[/roll hoop/i,'engine-cover','防滚架区域'],[/front bodywork/i,'mirrors','前部车身'],
  [/bodywork|engine cover/i,'engine-cover','车身与引擎盖']
]
export function component(name:string,team?:TeamID){
  if(team==='fer'&&/^(?:RV|Rear) Tail$/i.test(name))return {part:'ftm' as Part,zh:'FTM 排气小翼'}
  const match=categories.find(([re])=>re.test(name))
  return {part:match?.[1],zh:match?.[2]??name}
}
// The mapping describes a nearby assembly. Never infer that a specific
// component was raced from a presentation submission alone.
export function lastFiling(team:TeamID,part:Part){
  for(let n=reports.length-1;n>=0;n--){
    const report=reports[n],rows=report.teams[team]
    const index=rows.findIndex(row=>component(row[2],team).part===part)
    if(index>=0)return {report,index,row:rows[index]}
  }
}
export function intent(reason:string){
  const groups:[RegExp,string][]=[
    [/mechanical/i,'机械调校'],[/structur/i,'结构改进'],[/reliab/i,'可靠性'],[/balance/i,'平衡调节'],
    [/drag range/i,'调整阻力范围'],[/drag reduction/i,'降低阻力'],[/brake cooling/i,'制动冷却'],
    [/local load.*cooling/i,'局部载荷与冷却'],[/load.*flow/i,'局部载荷与导流'],[/cooling|cool/i,'散热管理'],
    [/flow/i,'气流管理'],[/load/i,'局部载荷'],[/correlation/i,'数据相关性'],[/floor/i,'底板气动性能'],[/circuit/i,'赛道适配']
  ]
  return groups.find(([r])=>r.test(reason))?.[1]??reason
}

// An illustration represents a feature mentioned in the geometry description.
// Editorial annotations are tied to the reviewed PDF, never copied to revisions.
export type Example='post'|'cascade'|'board'|'louvre'|'endplate'|'vane'|'hoop'|'ris'|'twin'|'fence'
const reviewed:Record<string,Partial<Record<TeamID,Record<number,Example>>>>={
  '03-06':{vca:{3:'louvre'}},
  '03-13':{fer:{1:'post'},haa:{1:'ris'}},
  '05-01':{mcl:{4:'louvre'}},
  '05-22':{mcl:{3:'louvre',4:'post'},aud:{3:'louvre'}},
  '06-05':{mer:{1:'twin'},haa:{3:'ris'},amr:{2:'louvre'},mcl:{4:'cascade'}},
  '06-12':{mer:{1:'twin'},wil:{1:'twin'},cad:{1:'louvre'}},
  '06-26':{fer:{3:'board'},cad:{4:'louvre'}},
  '07-17':{alp:{1:'post'},cad:{1:'vane'}},
  '07-24':{mer:{1:'twin'},fer:{1:'cascade',2:'cascade'},vca:{1:'hoop',3:'louvre'},amr:{11:'louvre'}},
  '08-21':{amr:{4:'fence'}},
  '09-04':{fer:{1:'board'}},
  '09-24':{mcl:{4:'louvre'},rbr:{3:'louvre'}},
  '10-23':{rbr:{1:'endplate'},cad:{2:'louvre'}},
  '10-30':{fer:{1:'louvre',2:'louvre'},mcl:{1:'louvre'},vca:{2:'louvre'}},
  '11-19':{fer:{1:'board'},rbr:{1:'vane'}},
  '12-04':{rbr:{1:'vane'}}
}
export function example(team:TeamID,r:Report,row:Row):Example|undefined{
  if(!row[4])return r.matches?.[team]?.[row[1]]
  if(r.date.startsWith('2026-'))return reviewed[r.date.slice(5)]?.[team]?.[row[1]]
}
export function mergeReports(incoming:Report[]){
  const base=(file:string)=>file.replace(/_v\d+\.pdf$/,'.pdf')
  const combined=new Map((snapshot as Report[]).map(r=>[base(r.file),r]))
  for(const r of incoming){
    if(!/^20\d\d_[a-z_-]+_car_presentation_submissions(?:_v\d+)?\.pdf$/.test(r.file)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))continue
    if(combined.get(base(r.file))?.hash!==r.hash)combined.set(base(r.file),r)
  }
  reports.splice(0,reports.length,...Array.from(combined.values()).sort((a,b)=>a.date.localeCompare(b.date)))
}
