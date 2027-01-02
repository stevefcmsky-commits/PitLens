// Standard Gamepad API exposes each recognised controller's normalized axes
// and buttons. Calibration is local, explicit and shared across all driving modes.
export type PadSample=Pick<Gamepad,'mapping'|'buttons'|'axes'|'index'|'connected'|'id'>
export type RigSource={device:string,kind:'axis'|'button',index:number}
export type RigAxis=RigSource&{rest:number,negative?:number,positive:number,dead:number}
export type RigProfile={enabled:boolean,steer:RigAxis,gas:RigAxis,brake:RigAxis,down?:RigSource,up?:RigSource,boost?:RigSource}
export type RigDevices=Map<string,PadSample>
const storeKey='pitlens-rig-v1'
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)
const unit=(x:number)=>Math.max(0,Math.min(1,x))
export function rigDevices(pads:Iterable<PadSample|null|undefined>):RigDevices{
  const result:RigDevices=new Map(),counts=new Map<string,number>()
  for(const p of pads){
    if(!p?.connected)continue
    const id=JSON.stringify([p.id,p.axes.length,p.buttons.length])
    const n=counts.get(id)??0
    counts.set(id,n+1);result.set(id+'#'+n,p)
  }
  return result
}
export function connectedRigs(){
  try{return rigDevices(navigator.getGamepads?.()??[])}catch{return new Map<string,PadSample>()}
}
export function rigValue(devices:RigDevices,s:RigSource):number|undefined{
  const p=devices.get(s.device)
  const n=s.kind==='axis'?p?.axes[s.index]:p?.buttons[s.index]?.value
  return finite(n)?n:undefined
}
const sourceValid=(s:unknown):s is RigSource=>{
  if(!s||typeof s!=='object')return false
  const a=s as RigSource
  return typeof a.device==='string'&&['axis','button'].includes(a.kind)&&Number.isInteger(a.index)&&a.index>=0
}
export const sameRigSource=(a:RigSource,b:RigSource)=>a.device===b.device&&a.kind===b.kind&&a.index===b.index
export function validRigAxis(a:RigAxis|undefined,steer=false){
  if(!sourceValid(a)||!finite(a.rest)||!finite(a.positive)||!finite(a.dead)||a.dead<0||a.dead>.25||Math.abs(a.positive-a.rest)<.18)return false
  return !steer||(a.kind==='axis'&&finite(a.negative)&&Math.abs(a.negative-a.rest)>=.18&&(a.positive-a.rest)*(a.negative-a.rest)<0)
}
export function validRigProfile(p:unknown):p is RigProfile{
  if(!p||typeof p!=='object')return false
  const a=p as RigProfile
  if(typeof a.enabled!=='boolean'||!validRigAxis(a.steer,true)||!validRigAxis(a.gas)||!validRigAxis(a.brake))return false
  if(sameRigSource(a.steer,a.gas)||sameRigSource(a.steer,a.brake))return false
  // A combined pedal axis is legitimate if the two working ranges oppose each other.
  if(sameRigSource(a.gas,a.brake)&&(Math.abs(a.gas.rest-a.brake.rest)>.12||(a.gas.positive-a.gas.rest)*(a.brake.positive-a.brake.rest)>=0))return false
  const shifts=[a.down,a.up,a.boost].filter((x):x is RigSource=>!!x)
  return shifts.every(s=>sourceValid(s)&&s.kind==='button'&&![a.steer,a.gas,a.brake].some(a=>sameRigSource(a,s)))&&
    shifts.every((s,i)=>!shifts.slice(0,i).some(x=>sameRigSource(x,s)))
}
export function calibratedAxis(raw:number,a:RigAxis,steering=false){
  const d=raw-a.rest
  let sign=1,span=a.positive-a.rest
  if(steering&&d*span<0){sign=-1;span=a.negative!-a.rest}
  const fraction=unit(d/span)
  return sign*unit((fraction-a.dead)/(1-a.dead))
}
export function rigRead(p:RigProfile,devices:RigDevices){
  const values=[p.steer,p.gas,p.brake].map(a=>rigValue(devices,a))
  if(values.some(x=>x===undefined))return
  const [steer,gas,brake]=values as number[]
  const keys=[p.boost,undefined,undefined,undefined,p.down,p.up].reduce((mask,s,i)=>
    mask|((s&&((rigValue(devices,s)??0)>.5))?1<<i:0),0)
  return {steer:calibratedAxis(steer,p.steer,true),gas:calibratedAxis(gas,p.gas),brake:calibratedAxis(brake,p.brake),keys}
}
let profile:RigProfile|undefined
let loaded=false
let generation=0
export function rigSettings(){
  if(!loaded){
    loaded=true
    try{const value:unknown=JSON.parse(localStorage.getItem(storeKey)??'null');if(validRigProfile(value))profile=value}catch{/* calibration can still be used this session */}
  }
  return {profile,generation}
}
export function saveRig(p:RigProfile){
  if(!validRigProfile(p))return false
  profile=p;loaded=true;generation++
  try{localStorage.setItem(storeKey,JSON.stringify(p))}catch{/* private session */}
  return true
}