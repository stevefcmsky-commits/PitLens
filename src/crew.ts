import {isLAN,relayURL} from './pitlink'
import {Instruments} from './instruments'
import {DrivingPad} from './gamepad'
import {publicUrl} from './scene-link'
import {CrewService,PedalLatch,statusOf} from './crew-service'
import {PitModel} from './pit-model'
import {stations,stationCommand} from './crew-stations'
import QRCode from 'qrcode'
import {Room,Pads,calls,controls,neutral,compounds,type Call,type Compound,type Role,type Telemetry} from './crew-link'
import {Bench,lock} from './bench'
import {Chassis,DriverView} from './chassis'
import {Practice} from './practice'
import {action,buttons,heading,note,textAt,type Experiment,type LabShell} from './lab-view'
import {t,en,toast} from './ui'
import {sound} from './sound'

export class Crew implements Experiment{
 private role:Role='driver'
 private room?:Room
 private pad=new DrivingPad()
 private instruments=new Instruments()
 private pads:Pads
 private carState:Bench
 private chassis:Chassis
 private practice:Practice
 private seat?:DriverView
 private events=new AbortController()
 private remote=neutral()
 private last=-Infinity
 private echo?:number
 private frame=0
 private warmup=0
 private elapsed=0
 private lastCall=-Infinity
 private next:Compound='medium'
 private call:Call|''
 private ack=false
 private service?:CrewService
 private manual=false
 private model?:PitModel
 private pedal=new PedalLatch()
 private restore?:()=>void
 private dial?:number
 private unavailable=false
 constructor(private ui:LabShell){
   const {s,deck,stage}=ui
   this.call=''
   this.change(stage.dataset.experiment!)
   this.chassis=new Chassis(s.car)
   sound.driving()
   s.practice=true
   this.practice=new Practice(s.car)
   this.carState=new Bench(s.car.team.id,this.practice.path)
   this.practice.show(true)
   this.pads=new Pads(deck,this.events.signal)
   const {signal}=this.events
   window.addEventListener('pagehide',()=>this.stop(),{signal})
   this.reset()
 }
 change(name:string){this.role=name==='engineer'?'engineer':'driver'}
 settings(){return {}}
 key(e:KeyboardEvent){return this.pads.key(e)}
 reset(){
   const {s}=this.ui
   this.seat?.dispose();this.seat=undefined;s.fixedCamera=undefined;s.onLook=undefined
   this.dial=undefined;s.onDial=undefined
   s.setView('hero');s.desired.yaw=-.56;s.desired.elevation=.17;Object.assign(s.rig,s.desired)
   this.ui.deck.querySelector('[data-act=seat]')?.setAttribute('aria-pressed','false')
 }
 render(){
   const {hud,deck}=this.ui
   hud.innerHTML=`<div class="lab-stamp"><div class="lab-state">APEXFORM  /  RADIO</div><b id="crew-radio" aria-live="polite"></b></div>
   <div class="lab-scope"><strong id="crew-speed"></strong>KM/H　<span id="crew-rpm"></span>　<span id="crew-heading"></span></div>`
   this.practice.attach(hud,()=>{
     this.pads.clear();this.pad.guard()
     this.carState.grid();this.dial=undefined
     this.ui.s.car.steer(0);this.ui.s.car.roll(0)
     this.ui.s.changed=true
   })
   this.instruments.mount(hud)
   this.pads.clear()
   deck.innerHTML=`<div class="drivepads"><button data-pad="left" aria-label="A">←</button><button data-pad="right" aria-label="D">→</button><button data-pad="brake" title="${t('持续按住，停稳后倒车','Hold after stopping to reverse')}">${t('刹车 / 倒车','Brake / Reverse')}</button><button data-pad="gas">${t('油门','Gas')}</button></div><div class="lab-options crew-actions">${action('seat',t('座舱','Seat'),undefined,!!this.seat)}${action('wing',t('直道','Aero'),undefined,this.carState.straight)}${action('ack',t('收到','Copy'))}${action('pit',t('进站','Pit'))}</div>`
   this.panel()
   this.update(false,false)
 }
 private panel(){
   const {panel}=this.ui,room=this.room
   if(this.service){
     panel.innerHTML=heading('PIT STOP',this.next.toUpperCase(),t('逐轮操作，全部锁紧后放行。','Lock all four wheels before release.'))+'<div class="stations"></div>'
     stations(panel.querySelector('.stations')!,statusOf(this.service))
     return
   }
   const driver=this.role==='driver'
   const ready=room?.ready
   const eligible=typeof RTCPeerConnection!=='undefined'||!!relayURL()
   const controller=new URL('remote.html',isLAN()?location.href:publicUrl).href
   const request=room?.pending
   const online=(r:Role)=>room?.online(r)?' ●':''
   panel.innerHTML=(driver?heading('07   /   CONTROLLER',t('手机方向盘','Phone controller'),t('用手机扫码，连接后倾斜转向或拖动滑杆。电脑也可用 WASD 试车。','Scan to steer with tilt or touch. WASD also works on the host.')):
    heading('08   /   PIT WALL',t('工程师席','Pit wall'),t('让朋友看实时遥测、指定下一套胎并呼叫进站。车手按「收到」或「进站」回应。','Invite a friend to read live data and call a stop. Press Copy or Pit to respond.')))+
    buttons('role',[['driver',t('车手','Driver')+online('driver')],['engineer',t('工程师','Engineer')+online('engineer')]],this.role)+
    (ready?`<div class="crew-code"><button data-act="enlarge" aria-label="${t('放大二维码','Enlarge QR code')}"><canvas id="pair-code"></canvas></button><a id="pair-link" target="_blank" rel="noopener noreferrer">${driver?t('打开方向盘','Open controls'):t('打开工程师席','Open pit wall')} ↗</a>
    <small>${room.relayed(this.role)&&isLAN()?t('已连接 · 局域网','Connected · LAN'):room.relayed(this.role)?t('已连接 · 备用通道','Via relay'):room.direct(this.role)?t('已连接 · 直连','Direct'):t('等待扫码','Waiting for scan')}</small><span class="crew-number">${room.code.slice(0,5)} ${room.code.slice(5)}</span></div><div class="lab-options">${action('copy',t('复制邀请','Copy invite'),'Copy')}${action('stop',t('结束联机','End session'))}</div>`:
    eligible?`<button data-act="pair" class="lab-primary">${room&&!room.failed?t('正在连接 · 取消','Connecting · cancel'):t('生成配对码','Create pairing code')}</button>${room?.failed||this.unavailable?' <p>'+t('连接失败，请检查网络或换浏览器重试。','Connection failed. Check your network or try another browser.')+'</p>':''}`:
    `<a class="lab-caption" href="${publicUrl}#${this.ui.s.car.team.id}/lab/${driver?'phone':'engineer'}">${t('打开在线版配对','Pair on the live site')} ↗</a>`)+
    (ready&&room.backupFailed?`<small class="link-note">${t('转发暂时断开，正在重连。也可在便携版运行「启动局域网联机」再扫码。','Reconnecting. You can also start a LAN room in the portable build.')}</small>`:'')+
    (ready&&room.backup?`<small class="link-note">${isLAN()?t('局域网已就绪。手机连同一 Wi-Fi 后扫码，无需公网。','LAN ready. Scan on the same Wi-Fi.'):t('直连失败时可用本站转发。请保持本页打开。','Site relay available. Keep this page open.')}</small>`:'')+
    `<a class="lab-caption join-page" target="_blank" rel="noopener noreferrer" href="${controller}">${ready?t('扫不开？在手机打开控制页，输入上方配对码','Can’t scan? Type the code on your phone'):t('已有配对码？用这台设备加入','Have a code? Join here')} ↗</a>`+
    `<p class="lab-caption">${t('车手和工程师可同时接入。切换车队或退出联机会使邀请失效。','One driver and one engineer can join together. Switching cars or leaving expires both links.')}</p>`+
    (isLAN()?note('仅在可信的家庭网络使用。局域网使用 HTTP，支持滑杆转向，关闭启动窗口即停止服务。','Trusted home networks only. LAN uses HTTP and touch steering. Close the server window to end.'):note('联机时通过 PeerJS 建立点对点连接，双方可能看到对方网络地址。仅邀请信任的人。只传模拟数据与按键，无麦克风。','PeerJS connects peers who may see each other’s network addresses. Invite trusted people only. Simulated data and controls only. No microphone.'))
   panel.insertAdjacentHTML('beforeend',`<div class="lab-options"><button data-act="manual" aria-pressed="${this.manual}">${t('协作换胎','Manual service')}</button></div>`)
   if(ready){
     if(request){
       panel.insertAdjacentHTML('afterbegin',`<section class="pair-request" role="status"><b>${request.role==='driver'?t('车手','Driver'):t('工程师','Engineer')} · ${request.pin}</b><p>${t('核对手机上的四位数后再允许加入。','Match the four digits on the phone before allowing access.')}</p><div class="lab-options">${action('approve',t('允许加入','Allow'))}${action('reject',t('拒绝','Reject'))}</div></section>`)
       panel.scrollTop=0
     }
     const url=room.link(this.role,en()?'en':'zh',controller)
     panel.querySelector<HTMLAnchorElement>('#pair-link')!.href=url
     void QRCode.toCanvas(panel.querySelector('canvas')!,url,{margin:4,scale:10,errorCorrectionLevel:"M"}).catch(()=>toast(t('请复制邀请链接','Copy the invitation instead')))
   }
 }
 private receive(role:Role,packet:unknown){
   const data=packet as {sent?:number,action?:string,call:Call,tyre:Compound,manual?:boolean,station?:unknown}
   if(role==='driver'){
     const v=controls(data)
     if(v){
       this.last=performance.now();this.remote=v
       this.echo=Number.isFinite(data.sent)?data.sent:undefined
     }
     else if(data?.action&&['ack','pit','wing'].includes(data.action))this.act(data.action,'')
   }else if(data?.station){this.operate(data.station)}else if(calls.includes(data?.call)&&compounds.includes(data.tyre)&&!this.service&&performance.now()-this.lastCall>350){
     this.lastCall=performance.now()
     if(data.call==='box')this.manual=data.manual===true
     this.next=data.tyre;this.call=data.call;this.ack=false
     if(this.call==='box')void sound.radio()
     else sound.click('gear')
   }
 }
 private operate(op:unknown){
   if(this.service?.command(op))sound.wrench()
 }
 private stop(){
   this.room?.dispose();this.room=undefined;this.remote=neutral()
 }
 act(id:string,value:string){
   const {s,deck,panel}=this.ui
   const b=this.carState
   if(id==='pair'){
     if(this.room&&!this.room.failed)this.stop()
     else{
       this.stop()
       this.unavailable=false
       this.warmup=4
       try{this.room=new Room(()=>{if(!this.room?.online('driver'))this.remote=neutral();this.panel()},(role,m)=>this.receive(role,m))}
       catch{this.unavailable=true}
     }
     this.panel()
   }
   if(id==='stop'){this.stop();this.panel()}
   if(id==='role'){this.ui.stage.querySelector<HTMLButtonElement>('[data-experiment="'+(value==='driver'?'phone':'engineer')+'"]')?.click()}
   if(id==='approve'||id==='reject')this.room?.pending?.respond(id==='approve')
   if(id==='enlarge'){
     panel.querySelector('.crew-code')?.classList.toggle('expanded')
     panel.querySelector('#pair-code')?.scrollIntoView({block:'nearest'})
     return
   }
   if(id==='copy'){
     const url=panel.querySelector<HTMLAnchorElement>('#pair-link')!.href
     const fallback=()=>window.prompt(t('复制临时邀请','Copy temporary link'),url)
     if(navigator.clipboard)void navigator.clipboard.writeText(url).then(()=>toast(t('邀请已复制','Invite copied')),fallback)
     else fallback()
   }
   if(id==='manual'&&!this.service){this.manual=!this.manual;this.panel()}
   if(id==='station')this.operate(stationCommand(value))
   if(id==='seat'&&!this.model){
     if(this.seat)this.reset()
     else{
       this.seat=new DriverView(s.car,s,()=>{s.changed=true})
       s.fixedCamera=this.seat.camera
       s.onLook=this.seat.look.drag
       s.onDial=delta=>{
         this.dial=delta===undefined?undefined:Math.max(-1,Math.min(1,(this.dial??b.steer)+delta/lock))
       }
       deck.querySelector('[data-act=seat]')!.setAttribute('aria-pressed','true')
     }
     this.seat?.set(0);s.changed=true
   }
   if(id==='wing'){
     b.straight=!b.straight;s.setWing(+b.straight)
     deck.querySelector('[data-act=wing]')!.setAttribute('aria-pressed',String(b.straight))
   }
   if(id==='ack'&&this.call)this.ack=true
   if(id==='pit'&&!this.service){this.service=new CrewService(this.next,this.manual);this.ack=true;this.call='box';this.panel()}
 }
 private update(gas:boolean,brake:boolean){
   const {hud,deck,s}=this.ui,b=this.carState
   const speed=Math.round(b.speed),rpm=Math.round(b.rpm),tyre=s.car.compound??'soft'
   const state:Telemetry={frame:++this.frame,echo:this.echo,speed,rpm,temperatures:b.dynamics.tyres.map(w=>Math.round(w.temperature)),
     wear:b.dynamics.tyres.map(w=>Math.round(w.wear*100)),gear:b.gear,steer:Math.round(b.steer*100),gas,brake,gasLevel:b.throttle,brakeLevel:b.brake,straight:b.straight,call:this.call,tyre,next:this.next,ack:this.ack,stop:this.service?statusOf(this.service):undefined,releaseGas:this.pedal.waiting,service:this.service?Math.max(.1,this.service.seconds):0,car:s.car.team.car}
   this.room?.send(state)
   textAt(hud.querySelector('#crew-speed'),String(speed))
   textAt(hud.querySelector('#crew-rpm'),(b.gear<0?'R':'G'+b.gear)+'  /  '+rpm+' RPM')
   textAt(hud.querySelector('#crew-heading'),(this.pad.connected?'PAD · ':'')+t('航向 ','HDG ')+String(this.practice.heading).padStart(3,'0')+'°')
   const radio=this.service?(b.speed?t('进站减速','Stopping'):t('换胎 ','Fitting ')+this.service.seconds.toFixed(1)+' s'):this.call?({box:'BOX BOX',stay:'STAY OUT',push:'PUSH',lift:'LIFT & COAST'})[this.call]+' · '+this.next.toUpperCase()+(this.ack?' ✓':''):s.car.team.car+'  /  '+tyre.toUpperCase()
   const grid=this.ui.panel.querySelector('.stations')
   if(grid)stations(grid,state.stop)
   deck.querySelector<HTMLButtonElement>('[data-act=seat]')!.disabled=!!this.model
   textAt(hud.querySelector('#crew-radio'),!this.service&&this.pedal.waiting?t('请松开油门再起步','Release throttle to start'):radio)
   deck.querySelector<HTMLButtonElement>('[data-act=pit]')!.disabled=!!this.service
   deck.querySelector<HTMLButtonElement>('[data-act=ack]')!.disabled=!this.call||this.ack
 }
 tick(dt:number){
   if(this.practice.choosing){this.pads.clear();this.pad.guard();sound.stopEngine();return false}
   const {s}=this.ui,b=this.carState,prev=b.speed,old=b.gear,angle=b.steer
   if(this.warmup>0){this.warmup--;s.changed=true}
   const live=performance.now()-this.last<450
   const remote=live?this.remote:neutral(),local=this.pads.value()
   const pad=this.pad
   pad.poll(!!this.service)
   if(this.seat?.look.step(dt,pad.lookX,pad.lookY))s.changed=true
   if(pad.connected){
     if(!this.seat)pad.orbit(s,dt,this.model?.15:.035)
     if(!this.service){
       if(pad.pressed(3))this.act('seat','')
       if(pad.pressed(0))this.act('wing','')
       if(pad.pressed(2))this.act('ack','')
       if(pad.pressed(1))this.act('pit','')
       if(pad.pressed(4))b.shift(-1)
       if(pad.pressed(5))b.shift(1)
       if(pad.pressed(9))b.auto=!b.auto
     }else if(!this.service.auto){
       if(pad.pressed(0))this.operate({op:'release'})
       if(pad.pressed(2))this.operate({op:'finish'})
       for(const [index,key] of [14,12,13,15].entries())if(pad.pressed(key))this.operate({op:'wheel',index,stage:this.service.tyres[index].stage})
     }
   }
   const pedal=Math.max(local.gasLevel??0,remote.gas?(remote.gasLevel??1):0,pad.gas)
   const pressure=Math.max(local.brakeLevel??0,remote.brake?(remote.brakeLevel??1):0,pad.brake)
   const throttle=this.pedal.step(!!pedal,!!this.service)
   const brake=!!this.service||!!pressure,gas=!brake&&throttle
   b.dynamics.compound=s.car.compound??'soft'
   const analog=!this.service&&!local.gas&&!local.brake&&!!(live||pad.gas||pad.brake)
   const steer=this.dial??(pad.rig&&!local.steer&&!remote.steer?pad.steer:b.assisted(local.steer||pad.steer||remote.steer))
   b.drive(dt,gas?pedal:0,this.service?1:pressure,this.service?0:steer,analog,!this.service&&!pedal&&!!(local.reverse&&local.brake||remote.reverse&&remote.brake||(pad.rig?pad.brake>.9:pad.brake>.05)))
   this.practice.step(b,dt)
   this.instruments.update(b,false)
   const moving=this.chassis.moving,service=this.service
   if(service&&!b.speed){
     if(!this.model){
       const inside=!!this.seat,view={...s.desired}
       if(inside)this.reset()
       this.model=new PitModel(s.car)
       s.pitOrbit=true
       s.setView('hero')
       Object.assign(s.desired,{yaw:-.2,elevation:1,x:-.17,y:.35,z:0,zoom:1})
       Object.assign(s.rig,s.desired)
       this.restore=()=>{
         s.pitOrbit=false
         Object.assign(s.desired,view);Object.assign(s.rig,view)
         if(inside)this.act('seat','')
       }
     }
     service.tick(dt,b.speed)
     this.chassis.lift=this.model.tick(service)
     if(service.phase==='done'){
       this.model.dispose();this.model=undefined
       s.car.fit(service.compound);b.dynamics.compound=service.compound
       this.service=undefined;this.call='';b.grid()
       this.restore?.();this.restore=undefined
       this.panel();sound.click('gear')
     }
   }
   this.practice.show(!this.model)
   this.chassis.step(dt,old<0?-prev:prev,b.gear<0?-b.speed:b.speed,b.steer,b.straight,b.dynamics.ay)
   this.seat?.set(dt,b.speed,b.dynamics.ax,b.dynamics.ay)
   if(angle!==b.steer)s.car.steer(b.steer)
   this.elapsed+=dt
   if(this.elapsed>=(this.room?.online('driver')?1/36:.06)||old!==b.gear){
     this.elapsed=0;this.update(gas,brake)
   }
   sound.engine(this.model?0:b.rpm,b.throttle,b.gear,!!this.seat,b.dynamics)
   return !!(prev||b.speed||angle!==b.steer||moving||this.practice.fading||this.chassis.moving||service)
 }
 dispose(){
   this.events.abort();this.stop()
   this.model?.dispose();this.ui.s.pitOrbit=false;this.ui.s.practice=false
   this.seat?.dispose();this.ui.s.fixedCamera=undefined;this.ui.s.onLook=undefined;this.ui.s.onDial=undefined
   this.chassis.dispose();this.practice.dispose();sound.stopEngine()
 }
}
