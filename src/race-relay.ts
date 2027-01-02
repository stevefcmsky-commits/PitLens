import {HostLink,PhoneLink,secret,type PairRequest} from './pitlink'
import type {Telemetry} from './crew-link'
type Frame={n:number,data:unknown}
type Envelope={protocol:'pitlens-race-v1',steer:0,serial:number,ack:number,control:Frame[],latest?:Frame}
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
/** Existing first-party relay carries an opaque latest reading. A bounded, acked
 * control window makes start/ready reliable even if an HTTP exchange coalesces
 * state. Movement is latest-only, never queued behind a lost frame. */
class Bridge{
  private queue:Frame[]=[]
  private latest?:Frame
  private seq=0
  private movement=0
  private ack=0
  private last=0
  private remoteSerial=0
  private serial=0
  constructor(private send:(v:Envelope)=>void,private receive:(v:unknown)=>void){}
  private push(){this.send({protocol:'pitlens-race-v1',steer:0,serial:++this.serial,ack:this.ack,control:this.queue.slice(),latest:this.latest})}
  write(v:unknown){
    if((v as {type?:string})?.type==='snapshot')this.latest={n:++this.movement,data:v}
    else{
      if(this.queue.length>=10)return
      this.queue.push({n:++this.seq,data:v})
    }
    this.push()
  }
  read(raw:unknown){
    const e=raw as Envelope
    if(e?.protocol!=='pitlens-race-v1'||!integer(e.serial)||e.serial<=this.remoteSerial||!integer(e.ack)||!Array.isArray(e.control)||e.control.length>10)return
    this.remoteSerial=e.serial
    this.queue=this.queue.filter(p=>p.n>e.ack)
    let changed=false
    for(const f of e.control)if(integer(f?.n)&&f.n===this.ack+1){
      this.ack=f.n;changed=true;this.receive(f.data)
    }
    if(integer(e.latest?.n)&&e.latest.n>this.last){this.last=e.latest.n;this.receive(e.latest.data)}
    if(changed)this.push()
  }
}
export class RaceRelay{
  private hostLink?:HostLink
  private phoneLink?:PhoneLink
  private bridge:Bridge
  private pending?:Envelope
  private early:unknown[]=[]
  private connected=false
  private disposed=false
  private seat:{pending?:PairRequest,direct:()=>boolean}={direct:()=>false}
  constructor(room:string,key:string,host:boolean,private change:(state:'waiting'|'connected'|'failed'|'closed')=>void,private receive:(data:unknown)=>void){
    // A dedicated race namespace with a 128-bit role key. The existing server
    // accepts 10-character room locators; driver-control rooms never share this key.
    const code='0'+BigInt('0x'+room).toString(36).slice(-9).padStart(9,'0')
    this.bridge=new Bridge(v=>{
      this.pending=v
      if(this.hostLink)this.hostLink.state=v as unknown as Telemetry
      this.phoneLink?.send(v)
    },v=>{if(this.connected)this.receive(v);else if(this.early.length<12)this.early.push(v)})
    if(host){
      const link=this.hostLink=new HostLink(code,{driver:key,engineer:secret()},this.seat,()=>{
        if(this.disposed)return
        this.seat.pending?.respond(false)
        if(link.failed){this.change('failed');return}
        if(link.online('driver'))this.open()
        else if(this.connected)this.change('closed')
        else if(link.ready)this.change('waiting')
      },(role,v)=>{if(!this.disposed&&role==='driver')this.bridge.read(v)})
      if(this.pending)link.state=this.pending as unknown as Telemetry
    }else{
      this.phoneLink=new PhoneLink(code,'driver',key,r=>{
        if(this.disposed)return
        if(r.status==='online'){this.open();if(r.state)this.bridge.read(r.state)}
        else if(r.status==='ready'||r.status==='retry'){if(!this.connected)this.change('waiting')}
        else this.change('failed')
      })
      if(this.pending)this.phoneLink.send(this.pending)
    }
  }
  private open(){
    if(this.connected||this.disposed)return
    this.connected=true;this.change('connected')
    for(const m of this.early)this.receive(m)
    this.early=[]
  }
  send(v:unknown){if(!this.disposed)this.bridge.write(v)}
  close(){this.disposed=true;this.hostLink?.dispose();this.phoneLink?.dispose();this.early=[]}
}

