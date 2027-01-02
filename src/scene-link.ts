import {levels,type Level} from './race-line.ts'
import {profiles,type Profile,type Route} from './course.ts'
import {compileTrack,readTrack,trackSeed} from './custom-track.ts'
import type {LabLaunch} from './lab-view'
import type {Mode,Pose} from './studio'
import type {Part} from './car'
import {maxSpeed,maxDensity,defaultDensity} from './rolling.ts'
import type {TeamID} from './teams'
import type {Metric} from './compare-data'

const primary='https://pitlens.nicehyssop4096.chatgpt.site/'
export const mirror='https://pitlens-f1.netlify.app/'
// Pages projects live under /<repository>/, including their phone controller.
// Local previews and offline copies need a public URL that another device can open.
export function shareBase(href?:string){
  if(!href)return primary
  const url=new URL(href)
  if(url.origin+'/'===mirror)return mirror
  if(url.protocol==='https:'&&url.hostname.endsWith('.github.io'))return new URL('./',url).href
  return primary
}
export const publicUrl=shareBase(typeof location==='undefined'?undefined:location.href)
export type Scene={
  team:string,mode:Mode,lab?:LabLaunch,part?:string,secondary?:string,driver?:number,rivalDriver?:number,language?:string,
  extra?:string[],extraDrivers?:(number|undefined)[],metric?:Metric,
  split?:number,layer?:string,only?:boolean,pose?:Pose,solo?:boolean,ghost?:boolean,explode?:number,aero?:number,conventional?:boolean,
  airspeed?:number,pace?:number,density?:number,band?:number,colours?:boolean,fan?:boolean,fog?:boolean,thin?:boolean,wake?:boolean,
  tour?:number,route?:Route,duel?:Level,grid?:boolean,slot?:number,laps?:number,performance?:'equal'|'reference',test?:'car'|'wheel'|'guide'|'driver'|'tcam'|'pit',round?:string,pair?:boolean,time?:number,date?:string,row?:number
}

const modes:Mode[]=['studio','parts','wind','evo','compare','telemetry','lab']
const poses:Pose[]=['hero','side','front','rear','top','under','plate']
function number(params:URLSearchParams,key:string,lo:number,hi:number){
  if(!params.has(key))return
  const value=Number(params.get(key))
  return Number.isFinite(value)&&value>=lo&&value<=hi?value:undefined
}
export function readScene(hash:string,teams:readonly TeamID[],parts:readonly Part[]):Scene|undefined{
  if(!hash.startsWith('#')||hash.length>4096)return
  const [path,query]=hash.slice(1).split('?')
  const [team,mode,part]=path.split('/')
  if(!teams.includes(team as TeamID)||!modes.includes(mode as Mode))return
  const p=new URLSearchParams(query)
  const secondary=p.get('against'),pose=p.get('view')
  const date=p.get('date')
  const validSecond=secondary&&secondary!==team&&teams.includes(secondary as TeamID)?secondary:undefined
  const extra:string[]=[],extraDrivers:(number|undefined)[]=[]
  if(mode==='compare'&&validSecond)for(const key of ['c','d']){
    const id=p.get(key)
    if(id&&id!==team&&id!==validSecond&&teams.includes(id as TeamID)&&!extra.includes(id)){
      extra.push(id);extraDrivers.push(number(p,key+'driver',1,99))
    }
  }
  const sheet=p.get('sheet')
  const test=p.get('test')
  const profile=p.get('course') as Profile,seed=p.get('seed')
  const design=p.has('design')?readTrack(p.get('design')!):undefined
  if(hash.length>512&&!design)return
  const route:Route|undefined=mode==='studio'&&(test==='driver'||test==='tcam'||test==='car'||test==='wheel'||test==='guide')&&profiles.includes(profile)&&seed&&/^[1-9]\d{4}$/.test(seed)
    ?{profile,seed:Number(seed)}:undefined
  if(route?.profile==='circuit'&&design&&compileTrack(design).ok){route.design=design;route.seed=trackSeed(design)}
  const pace=p.get('duel') as Level
  const duel=route?.profile==='circuit'&&validSecond&&levels.includes(pace)?pace:undefined
  const lab=mode==='lab'?{name:part??'freeze',values:p}:undefined
  return {team,mode:mode as Mode,lab,route,duel,slot:number(p,'slot',1,22),laps:number(p,'laps',1,10),performance:p.get('performance')==='reference'?'reference':'equal',grid:!!duel&&p.get('grid')==='1',tour:mode==='studio'&&!test?number(p,'tour',1,6):undefined,test:mode==='studio'&&(test==='car'||test==='wheel'||test==='guide'||test==='driver'||test==='tcam'||test==='pit')?test:undefined,language:p.get('lang')==='en'?'en':'zh-CN',
    part:parts.includes(part as Part)?part:undefined,
    secondary:validSecond,extra,extraDrivers,metric:sheet==='model'||sheet==='files'?sheet:'lap',
    pose:poses.includes(pose as Pose)&&(pose!=='plate'||mode==='studio')?pose as Pose:undefined,
    solo:p.get('solo')==='1',ghost:p.get('ghost')==='1',conventional:p.get('standard')==='1',
    split:number(p,'split',0,100),layer:p.get('layer')??undefined,only:p.get('only')==='1',
    explode:number(p,'explode',0,100),aero:number(p,'wing',0,100),driver:number(p,'driver',1,99),
    rivalDriver:number(p,'other',1,99),round:p.get('round')??undefined,pair:p.get('pair')==='1',time:number(p,'t',0,240),
    airspeed:number(p,'speed',40,maxSpeed),pace:number(p,'pace',0,2)??1,density:number(p,'density',15,maxDensity),band:number(p,'slice',-1,2),
    fan:p.get('fan')!=='0',fog:p.get('fog')!=='0',thin:p.get('thin')==='1',wake:p.get('wake')==='1',
    colours:p.get('field')==='1',date:date&&/^20\d\d-\d\d-\d\d$/.test(date)?date:undefined,
    row:number(p,'row',0,100)
  }
}
export function sceneLink(s:Scene){
  const pairs=new URLSearchParams()
  function put(key:string,value?:string|number|boolean){
    if(value!==undefined&&value!==false)pairs.set(key,value===true?'1':String(value))
  }
  if(s.language==='en')put('lang','en')
  if(s.round)put('round',s.round)
  put('driver',s.driver)
  if(s.mode==='studio'){
    put('test',s.test)
    if(s.duel&&s.secondary&&s.route?.profile==='circuit'){
      put('duel',s.duel);put('grid',s.grid);if(s.grid){put('slot',s.slot);if(s.laps&&s.laps!==1)put('laps',s.laps);if(s.performance==='reference')put('performance',s.performance)};put('against',s.secondary);put('other',s.rivalDriver)
    }
    if(!s.test)put('tour',s.tour)
    if(s.route&&s.test&&s.test!=='pit'){put('course',s.route.profile);put('seed',s.route.seed);if(s.route.design)put('design',JSON.stringify(s.route.design))}
  }
  if(s.mode==='compare'){
    put('against',s.secondary);put('other',s.rivalDriver)
    s.extra?.slice(0,2).forEach((id,i)=>{
      const key=i?'d':'c'
      put(key,id);put(key+'driver',s.extraDrivers?.[i])
    })
    if(s.metric&&s.metric!=='lap')put('sheet',s.metric)
    if(s.part)put('solo',s.solo)
    if(s.explode)put('explode',s.explode)
  }
  if(s.mode==='parts'){
    put('solo',s.solo);put('ghost',s.ghost)
    if(s.solo&&s.part){
      if(s.split)put('split',s.split)
      if(s.layer){put('layer',s.layer);put('only',s.only)}
    }
    if(s.explode!==58)put('explode',s.explode)
    if(s.part==='rear-wing')put('standard',s.conventional)
    if(s.part==='ftm')put('date',s.date)
  }
  if(s.mode==='wind'){
    if(s.airspeed!==240)put('speed',s.airspeed)
    if(s.pace!==1)put('pace',s.pace)
    if(s.density!==defaultDensity)put('density',s.density)
    if(s.band!==-1)put('slice',s.band)
    put('field',s.colours)
    if(s.fan===false)put('fan',0)
    if(s.fog===false)put('fog',0)
    put('thin',s.thin)
    put('wake',s.wake)
  }
  if(s.mode==='telemetry'){
    put('pair',s.pair)
    if(s.time)put('t',Number(s.time.toFixed(3)))
  }
  if(s.mode==='evo'){put('date',s.date);put('row',s.row)}
  if(s.aero&&['parts','wind','compare'].includes(s.mode))put('wing',s.aero)
  if(s.pose&&s.pose!==(s.mode==='wind'||s.mode==='compare'?'side':'hero'))put('view',s.pose)
  if(s.mode==='lab'&&s.lab?.values){
    for(const [k,v] of s.lab.values)pairs.set(k,v)
  }
  const path=[s.team,s.mode,s.mode==='lab'?s.lab?.name:s.mode==='parts'||s.mode==='compare'?s.part:undefined].filter(Boolean).join('/')
  return publicUrl+'#'+path+(pairs.size?'?'+pairs:'')
}
