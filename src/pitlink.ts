import type {Role,Telemetry} from './crew-link'

// Static GitHub Pages uses the same first-party relay as the hosted app.
// No outbound fallback calls in offline builds or unofficial mirrors.
export function isLAN(){
  return location.protocol==='http:'&&/^(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+$/.test(location.hostname)
}
export function relayURL(){
  const {origin,hostname}=location
  if(hostname==='stevefcmsky-commits.github.io')return 'https://pitlens.nicehyssop4096.chatgpt.site/api/pitlink'
  if(isLAN()||hostname==='pitlens.nicehyssop4096.chatgpt.site'||hostname==='127.0.0.1'||hostname==='localhost')return origin+'/api/pitlink'
  return ''
}
export const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
export type PairRequest={role:Role,pin:string,client?:string,respond:(allow:boolean)=>void}
type Action={n:number,data:unknown}
type Seat={role:Role,client:string,age:number,pin:string,status:string,seq:number,ack:number,input?:unknown,command?:Action}
type Reply={role:Role,client:string,status:string,ack:number}
type ResponseData={status:string,pin?:string,seats?:Seat[],ack?:number,state?:Telemetry}
type Host={pending?:PairRequest,direct:(role:Role)=>boolean}

async function post<T extends {op:string}>(data:T,ending=false):Promise<ResponseData>{
  const url=relayURL()
  if(!url)throw Error('offline')
  const abort=new AbortController()
  const timer=window.setTimeout(()=>abort.abort(),data.op==='join'||data.op==='open'?10000:4500)
  try{
    const result=await fetch(url,{method:'POST',body:JSON.stringify(data),cache:'no-store',credentials:'same-origin',
      referrerPolicy:'strict-origin',keepalive:ending,signal:abort.signal})
    if(!result.ok)throw Error([401,403,429].includes(result.status)?'blocked':result.status===404?'missing':'server')
    if(!result.headers.get('content-type')?.includes('application/json'))throw Error('blocked')
    return await result.json()
  }catch(e){
    if(abort.signal.aborted)throw Error('slow')
    if(e instanceof TypeError)throw Error('network')
    throw e
  }finally{clearTimeout(timer)}
}

// A single in-flight exchange coalesces fast steering events. One-shot
// commands wait for a host acknowledgement, unlike continuous pedal inputs.
export class PhoneLink {
  private credentials
  private input:unknown
  private actions:Action[]=[]
  private online=false
  private pending=false
  private sending=false
  private urgent=false
  private start=0
  private seq=0
  private command=0
  private timer=0
  private closed=false
  private errors=0
  constructor(code:string,role:Role,key:string|undefined,private receive:(response:ResponseData)=>void){
    this.credentials={code,role,secret:secret()}
    void this.loop(true,key)
  }
  send(data:unknown,urgent=false){
    if(data&&typeof data==='object'&&'steer' in data)this.input=data
    else if(this.actions.length<8)this.actions.push({n:++this.command,data})
    this.pending=true
    this.urgent||=urgent
    if(this.online&&!this.sending&&!this.closed)this.schedule()
  }
  private schedule(){
    // Never overlap requests. If a change arrived during the last exchange,
    // forward the newest value as soon as that request returns.
    const local=isLAN()
    const period=!this.online?(local?100:320):this.urgent?0:
      this.credentials.role==='driver'?(local?16:46):(local?50:110)
    clearTimeout(this.timer)
    const delay=period-(performance.now()-this.start)
    if(delay<=0&&this.pending)void this.loop()
    else this.timer=window.setTimeout(()=>this.loop(),Math.max(3,delay))
  }
  private async loop(join=false,key?:string){
    this.start=performance.now()
    this.sending=true;this.pending=this.urgent=false
    try{
      const r=await post(join?{...this.credentials,op:'join',key}:
        {...this.credentials,op:'tick',seq:++this.seq,input:this.input,command:this.actions[0]})
      if(this.closed)return
      if(join&&r.status==='offline'&&this.errors<2)throw Error('offline')
      this.errors=0
      if(r.ack&&this.actions[0]?.n<=r.ack)this.actions.shift()
      this.online=r.status==='online'
      this.receive(r)
      this.sending=false
      if(!this.closed)this.schedule()
    }catch(error){
      if(this.closed)return
      this.online=this.sending=false
      const status=error instanceof Error?error.message:'unavailable'
      if(!['blocked','missing'].includes(status)&&++this.errors<3){
        this.receive({status:'retry'})
        this.timer=window.setTimeout(()=>this.loop(join,key),this.errors*480)
      }else this.receive({status})
    }
  }
  dispose(){
    if(this.closed)return
    this.closed=true
    clearTimeout(this.timer)
    void post({...this.credentials,op:'leave'},true).catch(()=>{})
  }
}

export class HostLink {
  private credentials
  private timer=0
  private closed=false
  private replies:Reply[]=[]
  private seats=new Map<Role,{id:string,seq:number,ack:number}>()
  private choice?:{client:string,allow:boolean}
  private errors=0
  private signature=''
  ready=false
  failed=false
  state?:Telemetry
  constructor(code:string,private keys:Record<Role,string>,private host:Host,
    private changed:()=>void,private receive:(role:Role,m:unknown)=>void){
    this.credentials={code,secret:secret()}
    void this.loop(true)
  }
  online(role:Role){return this.seats.has(role)}
  private update(list:Seat[]){
    const {host}=this
    if(host.pending?.client&&!list.some(s=>s.client===host.pending?.client))host.pending=undefined
    for(const [role,seat] of this.seats){
      if(!list.some(s=>s.role===role&&s.client===seat.id&&s.status==='online'&&s.age<4500))this.seats.delete(role)
    }
    this.replies=[]
    for(const s of list){
      if(s.status==='reject'||s.status==='busy')continue
      const {role,client}=s
      const reply=(status:string,ack=s.ack)=>this.replies.push({role,client,status,ack})
      if(host.direct(role)){reply('busy');continue}
      if(s.status==='confirm'){
        if(this.choice?.client===client){reply(this.choice.allow?'online':'reject');continue}
        if(!host.pending){
          host.pending={role,pin:s.pin,client,respond:allow=>{
            if(host.pending?.client!==client)return
            this.choice={client,allow};host.pending=undefined;this.changed()
          }}
        }
        continue
      }
      if(s.status==='ready'){reply('online');continue}
      if(s.status!=='online'||s.age>=4500)continue
      const track=this.seats.get(role)??{id:client,seq:0,ack:s.ack}
      this.seats.set(role,track)
      if(s.input&&s.age<440&&s.seq>track.seq)this.receive(role,s.input)
      track.seq=Math.max(track.seq,s.seq)
      if(s.command&&Number.isSafeInteger(s.command.n)&&s.command.n>track.ack){
        track.ack=s.command.n
        if(s.age<1800)this.receive(role,s.command.data)
      }
      if(track.ack>s.ack)reply('online',track.ack)
    }
  }
  private async loop(open=false){
    let delay=isLAN()?300:1200,reopen=false
    const start=performance.now()
    try{
      const direct=Number(this.host.direct('driver'))+2*Number(this.host.direct('engineer'))
      const r=await post(open?{...this.credentials,op:'open',...this.keys}:
        {...this.credentials,op:'sync',direct,replies:this.replies,state:this.seats.size||this.replies.length?this.state:undefined})
      if(this.closed)return
      if(r.status!=='ok'){
        // A sleeping host can outlive the relay TTL. Reopen its own room
        // with the same credentials so the QR on screen remains usable.
        if(r.status==='offline')reopen=true
        throw Error('unavailable')
      }
      this.ready=true;this.failed=false;this.errors=0
      this.update(r.seats??[])
      if(r.seats?.length)delay=this.online('driver')?(isLAN()?16:46):this.seats.size?(isLAN()?50:110):(isLAN()?60:180)
    }catch{
      if(this.closed)return
      if(++this.errors<3){delay=500*this.errors;reopen=reopen||open}
      else{
        this.ready=false;this.failed=true;this.update([])
        reopen=true;delay=Math.min(30000,2500*2**Math.min(this.errors-3,4))
      }
    }
    const signature=[this.ready,this.failed,this.host.pending?.client,...this.seats.keys()].join('/')
    if(signature!==this.signature){this.signature=signature;this.changed()}
    if(!this.closed)this.timer=window.setTimeout(()=>this.loop(reopen),Math.max(3,delay-(performance.now()-start)))
  }
  dispose(){
    if(this.closed)return
    this.closed=true
    clearTimeout(this.timer)
    this.seats.clear()
    if(this.host.pending?.client)this.host.pending=undefined
    if(this.ready)void post({...this.credentials,op:'stop'},true).catch(()=>{})
    this.ready=false
  }
}
