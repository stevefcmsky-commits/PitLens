import type {StopStatus} from './crew-service'
import {Peer,type DataConnection} from 'peerjs'

export type Role='driver'|'engineer'
export const roles:Role[]=['driver','engineer']
export const compounds=['soft','medium','hard'] as const
export const calls=['box','stay','push','lift'] as const
export type Compound=typeof compounds[number]
export type Call=typeof calls[number]
type Pressure={gasLevel?:number,brakeLevel?:number}
export type Telemetry=Pressure & {
 speed:number,rpm:number,gear:number,steer:number,gas:boolean,brake:boolean,straight:boolean,
 call:Call|'',tyre:Compound,next:Compound,ack:boolean,service:number,car:string,stop?:StopStatus,releaseGas?:boolean
}
export type Controls=Pressure & {gas:boolean,brake:boolean,steer:number}
export const neutral=():Controls=>({gas:false,brake:false,steer:0})
export function controls(o:unknown):Controls|undefined{
 const m=o as Controls
 if(typeof m?.gas!=='boolean'||typeof m.brake!=='boolean'||!Number.isFinite(m.steer)||Math.abs(m.steer)>1)return
 const result:Controls={gas:m.gas,brake:m.brake,steer:m.steer}
 for(const key of ['gasLevel','brakeLevel'] as const){
   const amount=m[key]
   if(amount===undefined)continue
   if(!Number.isFinite(amount)||amount<0||amount>1)return
   result[key]=amount
 }
 return result
}
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
// The room name is a locator, never a credential. A typed code requires
// explicit confirmation at the host. QR invitations keep the role key.
const alphabet='23456789abcdefghjkmnpqrstuvwxyz'
export const roomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>alphabet[n%alphabet.length]).join('')
export const normalizeCode=(text:string)=>text.replace(/[\s-]/g,'').toLowerCase()
export const validCode=(code:string)=>code.length===10&&[...code].every(c=>alphabet.includes(c))
export const address=(hash:string)=>/^#remote\/(driver|engineer)\/(pl-(?:[\da-f]{32}|[a-z0-9]{10}))\/([\da-f]{32})(?:\/(en|zh))?$/.exec(hash)
export function transmit(c:DataConnection|undefined,data:unknown){
 if(c?.open&&c.dataChannel?.bufferedAmount<8192)c.send(data)
}
// Role keys remain in the invitation fragment. Ordinary scene links never include them.
export class Room{
 readonly code=roomCode()
 private id='pl-'+this.code
 pending?:{role:Role,pin:string,respond:(allow:boolean)=>void}
 private deadline=0
 private keys={driver:random(),engineer:random()}
 private peer=new Peer(this.id)
 private seats=new Map<Role,DataConnection>()
 private alive=true
 ready=false
 failed=false
 constructor(changed:()=>void,receive:(role:Role,m:unknown)=>void){
   const peer=this.peer
   const failed=()=>{if(this.alive){this.failed=true;this.dispose();changed()}}
   this.deadline=window.setTimeout(failed,15000)
   peer.on('open',()=>{if(this.alive){clearTimeout(this.deadline);this.ready=true;changed()}})
   peer.on('disconnected',failed)
   peer.on('error',e=>{if(!['webrtc','peer-unavailable','negotiation-failed'].includes(e.type))failed()})
   peer.on('connection',c=>{
     const role=c.metadata?.role as Role
     let cancel:(()=>void)|undefined
     const gone=()=>{
       cancel?.()
       if(this.seats.get(role)!==c)return
       this.seats.delete(role)
       if(this.alive)changed()
     }
     c.on('error',gone)
     c.on('close',gone)
     c.on('open',()=>{
       const busy=()=>!this.alive||!roles.includes(role)||this.seats.has(role)
       if(busy()){c.close();return}
       const admit=()=>{
         if(busy()||!c.open){c.close();return}
         this.seats.set(role,c)
         c.on('data',m=>{if(this.alive&&this.seats.get(role)===c)receive(role,m)})
         changed()
       }
       if(c.metadata?.key===this.keys[role]){admit();return}
       if(c.metadata?.request!==true||this.pending){c.close();return}
       const pin=String(crypto.getRandomValues(new Uint16Array(1))[0]%10000).padStart(4,'0')
       const respond=(allow:boolean)=>{
         if(this.pending?.respond!==respond)return
         this.pending=undefined;cancel=undefined;clearTimeout(timeout)
         if(allow)admit()
         else{c.close();if(this.alive)changed()}
       }
       cancel=()=>respond(false)
       const timeout=window.setTimeout(cancel,45000)
       this.pending={role,pin,respond}
       transmit(c,{confirm:pin})
       changed()
     })
   })
 }
 online(role:Role){return !!this.seats.get(role)?.open}
 send(state:Telemetry){for(const c of this.seats.values())transmit(c,state)}
 link(role:Role,lang:string,controller:string){
   return controller+'#remote/'+role+'/'+this.id+'/'+this.keys[role]+'/'+lang
 }
 dispose(){
   this.alive=this.ready=false
   clearTimeout(this.deadline)
   this.pending?.respond(false)
   this.seats.clear()
   this.peer.destroy()
 }
}

export class Pads{
 private fingers=new Map<number,string>()
 private travel=new Map<number,{start:number,span:number,value:number}>()
 private keys=new Set<string>()
 private map:Record<string,string>={KeyW:'gas',KeyS:'brake',KeyA:'left',KeyD:'right',ArrowUp:'gas',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right'}
 constructor(private root:HTMLElement,signal:AbortSignal,private refresh=()=>{}){
   root.addEventListener('pointerdown',e=>{
     const b=(e.target as Element).closest<HTMLElement>('[data-pad]')
     if(!b||e.button!==0)return
     e.preventDefault()
     b.setPointerCapture(e.pointerId)
     this.fingers.set(e.pointerId,b.dataset.pad!)
     if(b.dataset.pad==='gas'||b.dataset.pad==='brake')
       this.travel.set(e.pointerId,{start:e.clientY,span:Math.min(112,Math.max(62,b.clientHeight*.64)),value:1})
     this.update()
   },{signal})
   root.addEventListener('pointermove',e=>{
     const held=this.travel.get(e.pointerId)
     if(!held)return
     const value=Math.round(100*Math.max(0,1-Math.max(0,e.clientY-held.start-3)/held.span))/100
     if(held.value!==value){held.value=value;this.update()}
   },{signal})
   const release=(e:PointerEvent)=>{this.travel.delete(e.pointerId);if(this.fingers.delete(e.pointerId))this.update()}
   root.addEventListener('lostpointercapture',release,{signal})
   root.addEventListener('pointerup',release,{signal})
   root.addEventListener('pointercancel',release,{signal})
   window.addEventListener('keyup',e=>{if(this.keys.delete(e.code))this.update()},{signal})
   window.addEventListener('blur',()=>this.clear(),{signal})
   document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear()},{signal})
 }
 key(e:KeyboardEvent){
   if(!this.map[e.code]||(e.target as HTMLElement).matches?.('input,select'))return false
   this.keys.add(e.code)
   if(!e.repeat)this.update()
   return true
 }
 clear(){this.travel.clear();this.fingers.clear();this.keys.clear();this.update()}
 private on(name:string){return Array.from(this.fingers.values()).includes(name)||Array.from(this.keys).some(k=>this.map[k]===name)}
 private pressure(key:string){
   if(Array.from(this.keys).some(k=>this.map[k]===key))return 1
   let n=0
   for(const [id,v] of this.travel)if(this.fingers.get(id)===key)n=Math.max(n,v.value)
   return n
 }
 value():Controls{
   const gasLevel=this.pressure('gas'),brakeLevel=this.pressure('brake')
   return {gas:!!gasLevel,brake:!!brakeLevel,gasLevel,brakeLevel,steer:+this.on('right')- +this.on('left')}
 }
 private update(){
   for(const b of this.root.querySelectorAll<HTMLElement>('[data-pad]'))b.setAttribute('aria-pressed',String(this.on(b.dataset.pad!)))
   this.refresh()
 }
}