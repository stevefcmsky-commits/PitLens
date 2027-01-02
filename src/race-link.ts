import {Peer,type DataConnection} from 'peerjs'
import {secret,relayURL} from './pitlink'
import {RaceRelay} from './race-relay'
import type {TrackDesign} from './custom-track'
import type {Compound} from './service'
import type {WeatherMode,RaceTime} from './race-weather'

export type LinkState='opening'|'waiting'|'connected'|'failed'|'closed'
type Pipe={send:(m:unknown)=>void,close:()=>void,buffer:()=>number}
type Signal={type:'offer'|'answer',sdp:string}
export const raceRoom=()=>secret().slice(0,20)
export const validRoom=(v:string)=>/^[0-9a-f]{20}$/.test(v)
export const validKey=(v:string)=>/^[0-9a-f]{32}$/.test(v)
export const inviteLink=(base:string,local:string,rival:string,seed:number,room:string,key:string,language:string,laps=1,design?:TrackDesign,via?:'relay'|'manual',weather?:WeatherMode,time?:RaceTime,race?:{ai:number,level:string,performance:string,localNumber:number,rivalNumber:number},rain=1,snow=1,startTyre:Compound|'auto'='auto')=>{
  const u=new URL(base)
  const q=new URLSearchParams({lead:local,seed:String(seed),room,key,lang:language,laps:String(laps)})
  if(design)q.set('design',JSON.stringify(design))
  if(via)q.set('via',via)
  if(weather)q.set('weather',weather)
  q.set('rainStrength',String(rain));q.set('snowStrength',String(snow));q.set('startTyre',startTyre)
  if(time!==undefined)q.set('time',String(time))
  if(race){q.set('ai',String(race.ai));q.set('aiLevel',race.level);q.set('performance',race.performance);q.set('driver',String(race.rivalNumber));q.set('leadDriver',String(race.localNumber))}
  u.hash=rival+'/lab/online?'+q
  return u.href
}
const encode=(v:Signal)=>btoa(JSON.stringify(v))
export function signalCode(raw:string,type:Signal['type']):Signal|undefined{
  if(raw.length>50000)return
  try{
    const s=JSON.parse(atob(raw.trim()))
    if(s?.type===type&&typeof s.sdp==='string'&&s.sdp.startsWith('v=0')&&s.sdp.length<32000)return {type,sdp:s.sdp}
  }catch{/* A pasted invalid code is not a signaling instruction. */}
}
async function readyICE(pc:RTCPeerConnection){
  if(pc.iceGatheringState==='complete')return
  await new Promise<void>(resolve=>{
    const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve()}
    const check=()=>{if(pc.iceGatheringState==='complete')finish()}
    const timer=window.setTimeout(finish,7000)
    pc.addEventListener('icegatheringstatechange',check)
  })
}
export class RaceWire{
  private peer?:Peer
  private direct?:DataConnection
  private rtc?:RTCPeerConnection
  private data?:RTCDataChannel
  private pipe?:Pipe
  private relayLink?:RaceRelay
  private deadline=0
  private generation=0
  private dead=false
  state:LinkState='closed'
  kind:'P2P'|'SDP'|'RELAY'='P2P'
  constructor(readonly room:string,private key:string,readonly host:boolean,
      private changed:(state:LinkState)=>void,private receive:(data:unknown)=>void){}
  private status(s:LinkState){this.state=s;this.changed(s)}
  private end(s:LinkState){
    ++this.generation
    clearTimeout(this.deadline)
    const p=this.peer,rtc=this.rtc,pipe=this.pipe,channel=this.direct,relay=this.relayLink
    this.peer=this.direct=this.rtc=this.data=this.pipe=this.relayLink=undefined
    pipe?.close();channel?.close();p?.destroy();rtc?.close();relay?.close()
    this.status(s)
  }
  private opened(pipe:Pipe){
    if(this.pipe){pipe.close();return}
    this.pipe=pipe;clearTimeout(this.deadline);this.status('connected')
  }
  private timer(g:number){clearTimeout(this.deadline);this.deadline=window.setTimeout(()=>{if(g===this.generation&&!this.pipe)this.end('failed')},18000)}
  start(){
    if(this.dead)return
    this.kind='P2P';this.end('opening')
    const g=this.generation
    const alive=()=>g===this.generation&&!this.dead
    try{
      const p=this.peer=this.host?new Peer('pl-race-'+this.room):new Peer()
      const fail=()=>{if(alive()&&!this.pipe)this.end('failed')}
      p.on('error',fail)
      p.on('disconnected',fail)
      const attach=(c:DataConnection)=>{
        if(!alive()||this.direct){c.close();return}
        if(this.host&&(c.metadata?.protocol!==1||c.metadata?.key!==this.key)){c.close();return}
        this.direct=c
        c.on('open',()=>{if(alive()&&this.direct===c)this.opened({send:m=>c.send(m),close:()=>c.close(),buffer:()=>c.dataChannel?.bufferedAmount??0})})
        c.on('data',m=>{if(alive()&&this.direct===c&&this.pipe)this.receive(m)})
        const gone=()=>{if(alive()&&this.direct===c)this.end('closed')}
        c.on('close',gone);c.on('error',gone)
      }
      p.on('connection',c=>{if(this.host)attach(c);else c.close()})
      p.on('open',()=>{
        if(!alive())return
        if(this.host){clearTimeout(this.deadline);this.status('waiting')}
        else attach(p.connect('pl-race-'+this.room,{metadata:{protocol:1,key:this.key},reliable:true,serialization:'json'}))
      })
      this.timer(g)
    }catch{this.end('failed')}
  }
  relay(){
    if(this.dead||!relayURL())return
    this.kind='RELAY';this.end('opening')
    const g=this.generation
    let relay:RaceRelay
    try{
      relay=this.relayLink=new RaceRelay(this.room,this.key,this.host,state=>{
        if(g!==this.generation)return
        if(state==='connected')this.opened({send:m=>relay.send(m),close:()=>relay.close(),buffer:()=>0})
        else if(state==='waiting'){if(this.host)clearTimeout(this.deadline);this.status('waiting')}
        else this.end(state)
      },m=>{if(g===this.generation&&this.pipe)this.receive(m)})
      this.timer(g)
    }catch{this.end('failed')}
  }
  private manual(){
    this.kind='SDP';this.end('opening')
    const g=this.generation
    const pc=this.rtc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
    const alive=()=>g===this.generation&&!this.dead
    const attach=(c:RTCDataChannel)=>{
      if(!alive()||this.data){c.close();return}
      this.data=c
      c.onopen=()=>{if(alive())this.opened({send:m=>c.send(JSON.stringify(m)),close:()=>c.close(),buffer:()=>c.bufferedAmount})}
      c.onmessage=e=>{if(alive()&&typeof e.data==='string'&&e.data.length<16000){try{this.receive(JSON.parse(e.data))}catch{/* Ignore malformed data. */}}}
      c.onclose=c.onerror=()=>{if(alive())this.end('closed')}
    }
    pc.ondatachannel=e=>{if(!this.host&&e.channel.label==='pitlens-race-v1')attach(e.channel);else e.channel.close()}
    pc.onconnectionstatechange=()=>{if(alive()&&['closed','failed'].includes(pc.connectionState))this.end('failed')}
    if(this.host)attach(pc.createDataChannel('pitlens-race-v1'))
    return {pc,g}
  }
  async offer(){
    if(!this.host||this.dead)return
    try{
      const {pc,g}=this.manual()
      await pc.setLocalDescription(await pc.createOffer());await readyICE(pc)
      if(g!==this.generation||!pc.localDescription)return
      this.status('waiting');return encode({type:'offer',sdp:pc.localDescription.sdp})
    }catch{this.end('failed')}
  }
  async answer(raw:string){
    if(this.host||this.dead)return
    const offer=signalCode(raw,'offer');if(!offer)return
    try{
      const {pc,g}=this.manual()
      await pc.setRemoteDescription(offer);await pc.setLocalDescription(await pc.createAnswer());await readyICE(pc)
      if(g!==this.generation||!pc.localDescription)return
      if(!this.pipe)this.status('waiting');return encode({type:'answer',sdp:pc.localDescription.sdp})
    }catch{this.end('failed')}
  }
  async accept(raw:string){
    if(!this.host||!this.rtc||!signalCode(raw,'answer'))return false
    const g=this.generation
    try{await this.rtc.setRemoteDescription(signalCode(raw,'answer')!);if(!this.pipe)this.timer(g);return g===this.generation}
    catch{this.end('failed');return false}
  }
  send(data:unknown,latest=false){
    if(this.pipe&&this.pipe.buffer()<(latest?1200:20000)){try{this.pipe.send(data);return true}catch{this.end('failed')}}
    return false
  }
  close(){if(!this.dead){this.dead=true;this.end('closed')}}
}

