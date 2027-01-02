import {Vector3} from 'three'
import {RaceWire,inviteLink,raceRoom,validRoom,validKey,type LinkState} from './race-link'
import {RaceClock,RaceTiming,snapshot,interpolate,result,type RaceSnapshot} from './race-sync'
import {secret,relayURL} from './pitlink'
import {Bench} from './bench'
import {lapClock} from './driving-hud'
import {currentRoute,selectRoute} from './route-menu'
import {compileTrack,readTrack,trackSeed,type TrackDesign} from './custom-track'
import {trackEditor} from './track-editor'
import {Practice} from './practice'
import {RaceStrategy} from './race-strategy'
import {weatherMode,weatherModes,raceTime,weatherIntensity,raceWeather,type RaceTime,type WeatherMode} from './race-weather'
import {isCompound,tyreOptions,compoundNames,type Compound} from './service'
import {Controls,challengeDeck} from './challenge'
import {DriverView,Chassis} from './chassis'
import {TCamera} from './t-camera'
import {action,heading,note,textAt,params,type Experiment,type LabShell} from './lab-view'
import {teams,teamById,seasonNumbers} from './teams'
import {sampleLap,driverLap} from './telemetry'
import {aiCount,performanceMode,paceFactor,classify,entryBadge,teamPoints,identity,sameDriver,type PerformanceMode,type Identity} from './race-roster'
import {levels,type Level} from './race-line'
import {OnlineField} from './online-field'
import {publicUrl} from './scene-link'
import {t,en,toast} from './ui'
import {sound} from './sound'
import {RaceFullscreen} from './race-fullscreen'

const fmt=(n:number|null)=>n===null?'—':Math.floor(n/60)+':'+(n%60).toFixed(3).padStart(6,'0')
type Mode='lobby'|'countdown'|'race'|'finished'|'aborted'
const number=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
export class OnlineRace implements Experiment{
  private immersion:RaceFullscreen
  private room:string
  private keyCode:string
  private guest:boolean
  private via?:'relay'|'manual'
  private seed:number
  private weather:WeatherMode
  private rainStrength:number
  private snowStrength:number
  private startTyre:Compound|'auto'
  private startTime:RaceTime
  private strategy:RaceStrategy
  private laps:number
  private ai:number
  private aiLevel:Level
  private performance:PerformanceMode
  private player:Identity
  private opponent:Identity
  private field?:OnlineField
  private design?:TrackDesign
  private editor?:HTMLDialogElement
  private wire?:RaceWire
  private clock=new RaceClock()
  private localReady=false
  private remoteReady=false
  private verified=false
  private started=0
  private ack=false
  private mode:Mode='lobby'
  private info=''
  private lastReceive=0
  private lastPing=0
  private sent=0
  private seq=0
  private remote?:RaceSnapshot
  private from?:RaceSnapshot
  private received=0
  private timing:RaceTiming
  private get timer(){return this.timing.timer}
  private get finish(){return this.timing.finish}
  private get penalty(){return this.timing.penalty}
  private practice:Practice
  private b:Bench
  private chassis:Chassis
  private rival
  private shadow
  private controls:Controls
  private driver?:DriverView|TCamera
  private view:'cockpit'|'tcam'|'follow'='tcam'
  private events=new AbortController()
  private manual=false
  private signalIn=''
  private signalOut=''
  private wheelTravel=0
  private elapsed=0
  private disposed=false
  private lastHUD=0
  constructor(private ui:LabShell,p:URLSearchParams){
    const {s,stage,deck}=ui
    this.immersion=new RaceFullscreen(()=>s.resize(),()=>this.immersion.leave())
    const room=p.get('room')??'',key=p.get('key')??''
    this.guest=validRoom(room)&&validKey(key)
    this.via=p.get('via')==='relay'?'relay':p.get('via')==='manual'?'manual':undefined
    this.manual=this.guest&&this.via==='manual'
    this.room=this.guest?room:raceRoom()
    this.keyCode=this.guest?key:secret()
    this.weather=weatherMode(p.get('weather'),'dynamic');this.startTime=raceTime(p.get('time'));this.rainStrength=weatherIntensity(p.get('rainStrength'));this.snowStrength=weatherIntensity(p.get('snowStrength'));const start=p.get('startTyre');this.startTyre=isCompound(start)?start:'auto'
    this.ai=aiCount(p.get('ai'));this.aiLevel=levels.includes(p.get('aiLevel') as Level)?p.get('aiLevel') as Level:'sport';this.performance=performanceMode(p.get('performance'))
    const n=Number(p.get('seed'))
    this.seed=Number.isInteger(n)&&n>=10000&&n<=99999?n:12345
    const laps=Number(p.get('laps'));this.laps=Number.isInteger(laps)&&laps>=1&&laps<=10?laps:1
    const design=p.get('design')?readTrack(p.get('design')!):undefined
    if(design&&compileTrack(design).ok){this.design=design;this.seed=trackSeed(design)}
    if(p.has('design')&&!this.design){this.guest=false;this.room=raceRoom();this.keyCode=secret();this.info=t('邀请赛道无效，已返回本地房间','Invalid invitation track · local lobby instead')}
    const old=currentRoute()
    selectRoute({profile:'circuit',seed:this.seed,design:this.design})
    try{this.practice=new Practice(s.car)}finally{selectRoute(old)}
    this.b=new Bench(s.car.team.id,this.practice.path)
    this.b.dynamics.compound=s.car.compound??'soft'
    this.timing=new RaceTiming(this.practice.path.course!.lap,this.laps)
    this.chassis=new Chassis(s.car)
    this.strategy=new RaceStrategy(this.b,this.practice,s.car,this.chassis,this.weather,this.seed+parseInt(this.room.slice(0,8),16)%100000,true,this.startTime,this.rainStrength,this.snowStrength)
    this.rival=s.rivals[0]
    this.player=identity(s.car.team.id,Number(p.get('driver'))||sampleLap(s.car.team).number)
    this.opponent=identity(this.rival.team.id,Number(p.get('leadDriver'))||sampleLap(this.rival.team).number)
    if(sameDriver(this.player,this.opponent))this.opponent=identity(this.opponent.id,seasonNumbers[this.opponent.id].find(n=>n!==this.player.number))
    this.applyRaceNumbers();this.rival.showRacer(true)
    this.shadow=s.shadow.clone()
    s.scene.add(this.rival.root,this.shadow)
    this.controls=new Controls(deck)
    s.practice=true
    this.grid()
    this.strategy.attach(stage);this.strategy.visible(false)
    this.camera()
    stage.classList.add('online-stage')
    const {signal}=this.events
    window.addEventListener('pagehide',()=>this.disconnect(),{signal})
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&['countdown','race'].includes(this.mode))this.abort(t('切换页面，比赛已终止','Tab hidden. Race aborted.'),true)
    },{signal})
    sound.driving()
  }
  private grid(){
    const {s}=this.ui,p=this.practice.path
    this.b.grid();this.practice.reset();this.strategy.reset();const forecast=raceWeather(this.weather,0,this.seed+parseInt(this.room.slice(0,8),16)%100000,this.rainStrength,this.snowStrength)
    const fitted=this.startTyre==='auto'?(forecast.snowfall>.35?'snow':forecast.water>.63?'wet':forecast.water>.24?'intermediate':'soft'):this.startTyre
    if(s.car.compound!==fitted)s.car.fit(fitted);this.b.dynamics.compound=fitted;for(const tyre of this.b.dynamics.tyres)tyre.reset(true,fitted);this.b.setPerformance(this.performance==='equal',paceFactor(this.player.id,this.performance))
    this.field?.dispose();this.field=this.ai?new OnlineField(s,p.course!,this.guest?this.opponent:this.player,this.guest?this.player:this.opponent,this.ai,this.aiLevel,this.laps,this.performance):undefined
    p.z=this.guest?1.8:-1.8;p.heading=0
    this.timing=new RaceTiming(p.course!.lap,this.laps)
    this.practice.onlineMap={timer:this.timing.timer,elapsed:()=>this.timing.timer.elapsed,rivals:()=>[...(this.remote?[this.remote]:[]),...(this.field?.states??[])]}
    this.wheelTravel=0;this.elapsed=0
    this.b.straight=false;this.b.boost=false;this.syncAero()
    this.remote=this.from=undefined
    this.rival.root.position.set(0,0,-p.z*2)
    this.rival.root.rotation.y=0
    this.rival.roll(0);this.rival.steer(0);s.car.roll(0);s.car.steer(0);s.car.root.rotation.y=0
    this.shadow.position.set(0,-.005,-p.z*2)
    this.practice.show(true)
    this.field?.place(p.x,p.z,performance.now(),this.guest)
  }
  private applyRaceNumbers(){const s=this.ui.s;s.car.numbers.apply(s.car.team,driverLap(s.car.team,this.player.number));this.rival.numbers.apply(this.rival.team,driverLap(this.rival.team,this.opponent.number))}
  private get course(){return this.practice.path.course!}
  private get progress(){return this.timing.progress}
  private get distance(){return this.laps*this.course.lap}
  private get trackName(){return this.design?.name??'GP '+this.seed}
  private get linkKey(){return this.wire?.kind==='RELAY'?'':this.keyCode}
  private hello(type:'hello'|'hello-ok'){return {type,v:1,key:this.linkKey,seed:this.seed,laps:this.laps,weather:this.weather,rainStrength:this.rainStrength,snowStrength:this.snowStrength,startTyre:this.startTyre,time:this.startTime,ai:this.ai,aiLevel:this.aiLevel,performance:this.performance,driver:this.player.number,leadDriver:this.opponent.number,design:this.design?JSON.stringify(this.design):'',team:this.ui.s.car.team.id,against:this.rival.team.id,host:!this.guest,length:this.course.lap}}
  private configure(lead=this.rival.team.id,seed=this.seed,laps=this.laps,design=this.design){this.ui.show({name:'online',values:params({lead,seed,laps,weather:this.weather,rainStrength:this.rainStrength,snowStrength:this.snowStrength,startTyre:this.startTyre,time:this.startTime,ai:this.ai,aiLevel:this.aiLevel,performance:this.performance,driver:this.player.number,leadDriver:this.opponent.number,...design?{design:JSON.stringify(design)}:{}})})}
  private get verifiedLink(){return this.wire?.state==='connected'&&this.verified}
  private get locked(){return this.guest||!!this.wire&&!['closed','failed'].includes(this.wire.state)}
  private invite(){return inviteLink(location.protocol==='file:'?publicUrl:new URL('./',location.href).href,this.ui.s.car.team.id,this.rival.team.id,this.seed,this.room,this.keyCode,en()?'en':'zh',this.laps,this.design,this.wire?.kind==='RELAY'?'relay':this.wire?.kind==='SDP'?'manual':undefined,this.weather,this.startTime,{ai:this.ai,level:this.aiLevel,performance:this.performance,localNumber:this.player.number,rivalNumber:this.opponent.number},this.rainStrength,this.snowStrength,this.startTyre)}
  settings(){return {lead:this.rival.team.id,seed:this.seed,laps:this.laps,weather:this.weather,rainStrength:this.rainStrength,snowStrength:this.snowStrength,startTyre:this.startTyre,time:this.startTime,ai:this.ai,aiLevel:this.aiLevel,performance:this.performance,driver:this.player.number,leadDriver:this.opponent.number,...this.design?{design:JSON.stringify(this.design)}:{}}}
  reset(){this.camera()}
  private camera(){
    const {s}=this.ui
    this.driver?.dispose();this.driver=undefined;s.onLook=undefined
    s.setView('rear');Object.assign(s.rig,s.desired)
    if(this.view==='follow'){
      const eye=new Vector3(),look=new Vector3()
      s.fixedCamera=(cam,aspect)=>{
        const a=s.car.root.rotation.y
        eye.set(7.2*Math.cos(a),2.6,-7.2*Math.sin(a));look.set(-16*Math.cos(a),.75,16*Math.sin(a))
        cam.position.copy(eye);cam.lookAt(look);cam.fov=Math.max(44,Math.min(70,48/aspect));cam.near=.04;cam.far=880
      }
    }else{
      const d=this.driver=this.view==='cockpit'?new DriverView(s.car,s,()=>{s.changed=true}):new TCamera(s.car)
      s.fixedCamera=(cam,aspect)=>{cam.far=880;d.camera(cam,aspect)}
      s.onLook=d.look.drag
    }
    s.changed=true
  }
  private createWire(){
    this.wire?.close()
    this.clock=new RaceClock();this.verified=this.remoteReady=this.localReady=false;this.lastReceive=this.lastPing=0
    let w:RaceWire
    w=new RaceWire(this.room,this.keyCode,!this.guest,state=>{if(this.wire===w)this.linkState(state)},data=>{if(this.wire===w)this.message(data)})
    this.wire=w
    return w
  }
  private linkState(state:LinkState){
    if(this.disposed)return
    if(state==='connected'){
      this.lastReceive=performance.now()
      this.send(this.hello('hello'))
      this.info=t('已建立通道，正在同步赛车','Channel open · verifying car and circuit')
    }else if(state==='failed'||state==='closed'){
      this.verified=this.localReady=this.remoteReady=false
      if(this.mode==='race'||this.mode==='countdown'||this.mode==='finished'&&this.remote?.finish==null){this.abort(t('对手连接已断开，比赛无结果','Connection lost · no result'));return}
      if(this.mode==='lobby')this.info=state==='failed'?t('连接失败，可尝试手动信令','Connection failed · try manual signaling'):t('已断开，重新连接','Disconnected · reconnect')
    }
    this.panel()
  }
  private send(m:unknown,latest=false){return this.wire?.send(m,latest)??false}
  private message(data:unknown){
    if(!data||typeof data!=='object')return
    const m=data as Record<string,unknown>
    if(m.type==='hello'||m.type==='hello-ok'){
      if(m.v!==1||m.key!==this.linkKey||m.seed!==this.seed||m.laps!==this.laps||m.weather!==this.weather||m.rainStrength!==this.rainStrength||m.snowStrength!==this.snowStrength||m.startTyre!==this.startTyre||m.time!==this.startTime||m.ai!==this.ai||m.aiLevel!==this.aiLevel||m.performance!==this.performance||m.driver!==this.opponent.number||m.leadDriver!==this.player.number||m.design!==(this.design?JSON.stringify(this.design):'')||m.length!==this.course.lap||m.team!==this.rival.team.id||m.against!==this.ui.s.car.team.id||m.host!==this.guest){
        this.abort(t('邀请不匹配，请重新创建房间','Invitation mismatch · create a fresh room'),true);return
      }
      this.verified=true;this.lastReceive=performance.now()
      // A hello acknowledgment covers opening order across RTC implementations.
      if(m.type==='hello')this.send(this.hello('hello-ok'))
      this.info=t('双方赛车与赛道已确认','Both cars and circuit confirmed')
      this.panel();return
    }
    if(!this.verifiedLink)return
    const now=performance.now()
    if(m.type==='ping'&&number(m.sent)){this.lastReceive=now;this.send({type:'pong',sent:m.sent,now});return}
    if(m.type==='pong'&&number(m.sent)&&number(m.now)&&this.clock.pong(m.sent,m.now,now)){this.lastReceive=now;this.update();return}
    if(m.type==='ready'&&typeof m.ready==='boolean'&&this.mode==='lobby'){
      this.lastReceive=now;this.remoteReady=m.ready;this.panel();return
    }
    if(m.type==='start'&&this.guest&&this.mode==='lobby'&&this.localReady&&this.remoteReady&&number(m.at)){
      const local=this.clock.local(m.at)
      if(!Number.isFinite(this.clock.rtt)||local-now<800||local-now>10000){this.abort(t('计时同步不足，重新连接','Clock sync insufficient · reconnect'),true);return}
      this.started=local;this.mode='countdown';this.immersion.showImmersive();this.lastReceive=now;this.send({type:'ack'});this.panel();return
    }
    if(m.type==='ack'&&!this.guest&&this.mode==='countdown'){this.lastReceive=now;this.ack=true;return}
    if(m.type==='bye'){if(this.mode==='finished'&&this.remote?.finish!=null)this.disconnect();else this.abort(t('对手离开了房间','Opponent left the room'));return}
    if(m.type==='snapshot'&&['countdown','race','finished'].includes(this.mode)){
      const v=snapshot(m.data,this.course.lap,this.laps)
      if(!v||v.seq<=(this.remote?.seq??-1))return
      const before=this.remote
      if(before&&(v.time<before.time||v.penalty<before.penalty||before.finish!==null&&v.finish!==before.finish))return
      this.lastReceive=now
      this.from=before?interpolate(this.from??before,before,(now-this.received)/100):v
      this.remote=v;this.received=now
      if(this.guest&&this.field)this.field.receive(m.field,now)
    }
  }
  private entries(){
    return classify([{...this.player,label:'YOU',progress:this.progress,finish:this.finish,penalty:this.penalty},{...this.opponent,label:'RIVAL',progress:this.remote?.progress??0,finish:this.remote?.finish??null,penalty:this.remote?.penalty??0},...(this.field?.states.map((d,i)=>({...identity(this.field!.solver.drivers[i].id,this.field!.solver.drivers[i].number),label:'AI',progress:d.progress,finish:d.finish,penalty:0,compound:d.compound,wear:d.wear,pit:d.pit,stops:d.stops}))??[])])
  }
  private status(){
    if(this.mode==='finished'){
      if(this.ai){const list=this.entries();const rank=list.findIndex(r=>r.label==='YOU')+1;return list.every(r=>r.finish!==null)?t('最终排名','Final position')+' P'+rank:t('已完赛 · 临时排名','Finished · provisional')+' P'+rank}
      if(this.finish===null||this.remote?.finish===null||this.remote?.finish===undefined)return t('等待对手完赛','Waiting for opponent')
      const outcome=result(this.finish,this.penalty,this.remote.finish,this.remote.penalty)
      return outcome==='tie'?t('平局','Dead heat'):outcome==='win'?t('胜利','Victory'):t('第二名','P2 · Runner-up')
    }
    if(this.mode==='aborted')return t('比赛已终止','Race aborted')
    if(this.mode==='countdown')return t('发车倒计时','Start lights')
    if(this.mode==='race')return t('比赛进行中','Live race')
    return this.verifiedLink?t('两位车手已连接','Two drivers connected'):this.wire?.state==='waiting'?t('等待对手','Waiting for opponent'):this.wire?.state==='opening'?t('正在连接','Connecting'):t('创建或加入房间','Create or join a room')
  }
  render(){
    const {hud,deck}=this.ui
    hud.innerHTML=`<div class="online-hud" aria-label="Race instruments">
      <div class="online-top">
        <section class="online-position"><small>POSITION / ${String(this.ai+2).padStart(2,'0')}</small><b data-online="rank">P–</b><span data-online="status"></span><small class="online-link" data-online="connection">OFFLINE</small></section>
        <section class="online-time" aria-label="${t('实测圈速和分段计时','Measured lap and sector timing')}">
          <header><small data-online="lap">LAP 1 / 1</small><small data-online="sector">S1</small></header>
          <div class="online-clock"><small data-online="clock-label">${t('当前圈','CURRENT LAP')}</small><b data-online="time">0:00.000</b></div>
          <div class="online-sector-grid">${[1,2,3].map(i=>`<div data-online-split="${i}" data-state="pending"><small>S${i}</small><output>—</output><i><em></em></i></div>`).join('')}</div>
          <div class="online-history"><span>${t('上一圈','LAST')} <b data-online="last">—</b></span><span>${t('最佳','BEST')} <b data-online="best">—</b></span></div>
          <footer><small data-online="validity">${t('有效圈','VALID')}</small><span>${t('比赛','RACE')} <b data-online="race-time">0:00.000</b></span></footer>
        </section>
      </div>
      <div class="online-count" hidden><div class="online-lights">${Array(5).fill('<i></i>').join('')}</div><b></b></div>
      <div class="online-dash">
        <svg class="online-dial" viewBox="0 0 240 220" aria-hidden="true">
          <defs><radialGradient id="race-dial-fade"><stop offset="0" stop-color="#080d14" stop-opacity=".86"/><stop offset=".76" stop-color="#080d14" stop-opacity=".72"/><stop offset="1" stop-color="#080d14" stop-opacity="0"/></radialGradient></defs>
          <ellipse cx="120" cy="109" rx="113" ry="107" fill="url(#race-dial-fade)"/>
          <circle cx="120" cy="108" r="97" fill="none" stroke="#dce4ef" stroke-opacity=".12" stroke-width=".8" />
          <g class="online-revs">${Array.from({length:24},(_,i)=>{const a=(140+i*10.8)*Math.PI/180,b=(140+i*10.8+7.3)*Math.PI/180,xy=(v:number)=>[120+91*Math.cos(v),108+91*Math.sin(v)].map(n=>n.toFixed(2)).join(' ');return `<path class="rev-segment ${i>=21?'red':i>=17?'amber':'green'}" d="M ${xy(a)} A 91 91 0 0 1 ${xy(b)}"/>`}).join('')}</g>
          <path class="online-ers-track" d="M 62 170 A 87 87 0 0 0 178 170" pathLength="100"/>
          <path class="online-ers-arc" d="M 62 170 A 87 87 0 0 0 178 170" pathLength="100"/>
        </svg>
        <div class="online-rev-head"><small>RPM</small><output data-online="rpm">3,500</output><small data-online="drive-mode">AUTO</small></div>
        <div class="online-speed"><b data-online="gear">1</b><small>GEAR</small><strong data-online="speed">0</strong><span>KM/H</span></div>
        <div class="online-ers"><b>ERS</b><span data-online="energy">100%</span><output data-online="power">0 kW</output></div>
        <div class="online-inputs"><span>THR <i><em></em></i></span><span>BRK <i><em></em></i></span></div>
      </div>
    </div>`
    this.applyRaceNumbers();this.practice.attach(hud,()=>{})
    const map=hud.querySelector<HTMLButtonElement>('.course-map')!
    map.onclick=null;map.tabIndex=-1;map.setAttribute('aria-disabled','true');map.title=t('联机固定赛道','Fixed multiplayer circuit')
    deck.innerHTML=challengeDeck()+action('camera',t('视角 C','Camera C'))+action('boost',t('翼片 X','Wing X'))+action('aero-mode',t('自动翼','Auto wing'))
    this.syncAero()
    this.panel();this.update()
  }
  private panel(){
    if(this.disposed)return
    const {panel,stage}=this.ui
    stage.dataset.onlineState=this.mode
    stage.dataset.onlineVerified=String(this.verifiedLink??false)
    const connected=this.verifiedLink,wire=this.wire,active=wire?.state==='opening'||wire?.state==='waiting'
    const locked=this.locked
    const carSelect=stage.querySelector<HTMLSelectElement>('#lab-team');if(carSelect)carSelect.disabled=locked
    panel.innerHTML=heading('09 / MULTIPLAYER',t('联机赛车对决',this.ai?'Online mixed race':'Online head to head'),t('两位车手，同一条赛道，实时联机竞速。','Two drivers. One circuit. Real-time head to head.'))+
      '<div class="online-status" role="status"><i></i><div><b>'+this.status()+'</b><small data-online="info"></small></div></div>'+
      '<div class="online-match"><div><small>YOU #'+this.player.number+' '+driverLap(this.ui.s.car.team,this.player.number).abbr+'</small><strong>'+this.ui.s.car.team.car+'</strong></div><span>VS</span><div><small>RIVAL #'+this.opponent.number+' '+driverLap(this.rival.team,this.opponent.number).abbr+'</small><strong>'+this.rival.team.car+'</strong></div></div>'+
      '<div class="online-track"><small data-online="track-name"></small><b>'+this.laps+(this.laps===1?' LAP':' LAPS')+' · '+(this.course.lap/1000).toFixed(2)+' KM</b></div>'
    if(this.player.id===this.opponent.id)panel.insertAdjacentHTML('beforeend','<p class="race-team-note">'+t('同队双车 · 独立成绩','Teammates · separate classifications')+'</p>')
    if(this.mode==='lobby'&&!locked){
      const select=(id:string,values:[string,string][],current:string)=>'<select data-dial="'+id+'">'+values.map(([v,label])=>'<option value="'+v+'" '+(v===current?'selected':'')+'>'+label+'</option>').join('')+'</select>'
      const drivers=(who:Identity)=>seasonNumbers[who.id].map(n=>[String(n),'#'+n+' · '+driverLap(teamById(who.id),n).abbr] as [string,string])
      const labels=(id:string,title:string,values:[string,string][],current:string)=>'<label class="online-select">'+title+select(id,values,current)+'</label>'
      panel.insertAdjacentHTML('beforeend',labels('ai',t('赛事阵容','Race field'),[['0',t('仅真人（2人）','Humans only (2)')],['6',t('真人 + 6 AI（8车）','Humans + 6 AI (8 cars)')],['20',t('真人 + 20 AI（22车）','Humans + 20 AI (22 cars)')]],String(this.ai))+ (this.ai?labels('aiLevel',t('AI 难度','AI skill'),levels.map(l=>[l,l.toUpperCase()]),this.aiLevel):'')+labels('performance',t('赛车性能','Performance'),[['equal',t('均衡性能','Equalized')],['reference',t('排位参考','Qualifying-based')]],this.performance)+labels('playerNumber',t('你的车手','Your driver'),drivers(this.player),String(this.player.number))+labels('opponentNumber',t('对手车手','Rival driver'),drivers(this.opponent).filter(([n])=>this.opponent.id!==this.player.id||+n!==this.player.number),String(this.opponent.number)))
      panel.insertAdjacentHTML('beforeend','<label class="online-select">'+t('比赛天气','Race weather')+'<select data-dial="weather">'+weatherModes.map(m=>'<option value="'+m+'" '+(m===this.weather?'selected':'')+'>'+t(({dry:'晴天',light:'小雨',dynamic:'动态',rain:'大雨',snow:'降雪（扩展）',random:'随机'})[m],({dry:'DRY',light:'LIGHT RAIN',dynamic:'DYNAMIC',rain:'HEAVY RAIN',snow:'SNOW (EXTENDED)',random:'RANDOM'})[m])+'</option>').join('')+'</select></label><label class="online-select">'+t('比赛时间','Race time')+'<select data-dial="time"><option value="random" '+(this.startTime==='random'?'selected':'')+'>'+t('随机时间','Random time')+'</option>'+Array.from({length:24},(_,i)=>'<option value="'+i+'" '+(this.startTime===i?'selected':'')+'>'+String(i).padStart(2,'0')+':00</option>').join('')+'</select></label>')
      panel.insertAdjacentHTML('beforeend',(['rain','snow'] as const).map(kind=>{const v=this[kind==='rain'?'rainStrength':'snowStrength'];return '<label class="online-select">'+t(kind==='rain'?'降雨强度':'降雪强度',kind==='rain'?'Rain intensity':'Snow intensity')+' <output data-climate-strength="'+kind+'">'+Math.round(v*100)+'%</output><input type="range" min="0" max="1" step=".01" data-dial="'+kind+'Strength" value="'+v+'"></label>'}).join(''))
      panel.insertAdjacentHTML('beforeend','<label class="online-select">'+t('双方起步胎','Starting tyres (both)')+'<select data-dial="startTyre"><option value="auto" '+(this.startTyre==='auto'?'selected':'')+'>'+t('自动推荐','Auto recommendation')+'</option>'+tyreOptions.map(c=>'<option value="'+c+'" '+(c===this.startTyre?'selected':'')+'>'+t(compoundNames[c],({soft:'Soft',medium:'Medium',hard:'Hard',intermediate:'Intermediate',wet:'Full wet',snow:'Studded snow'})[c])+'</option>').join('')+'</select></label>')
      panel.insertAdjacentHTML('beforeend','<label class="online-select">'+t('对手赛车','Rival car / team')+'<select data-dial="rival">'+teams.map(x=>'<option value="'+x.id+'" '+(x===this.rival.team?'selected':'')+'>'+x.car+'</option>').join('')+'</select></label><label class="online-select">'+t('赛道编号','Circuit ID')+'<input type="number" data-dial="seed" min="10000" max="99999" step="1" value="'+this.seed+'"></label><label class="online-select">'+t('比赛圈数','Race laps')+'<select data-dial="laps">'+Array.from({length:10},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===this.laps?'selected':'')+'>'+(i+1)+'</option>').join('')+'</select></label><div class="online-actions">'+action('shuffle',t('随机赛道','Shuffle circuit'))+action('track',t('自建赛道','Custom track'))+'</div><button data-act="create" class="lab-primary">'+t('创建房间','Create room')+'</button>'+(relayURL()?action('relay',t('通过网站转发创建','Create via site relay')):''))
    }else if(this.mode==='lobby'&&this.guest&&!wire){
      panel.insertAdjacentHTML('beforeend','<button data-act="'+(this.via==='relay'&&relayURL()?'relay':'connect')+'" class="lab-primary">'+(this.via==='relay'&&relayURL()?t('通过网站转发加入','Join via site relay'):t('加入朋友的比赛','Join friend’s race'))+'</button>')
    }
    if(this.mode==='lobby'&&locked&&!this.guest){
      panel.insertAdjacentHTML('beforeend','<label class="online-select">'+t('邀请链接','Private invitation')+'<input id="race-invite" readonly aria-label="Invitation link"></label><div class="online-actions">'+action('copy',t('复制邀请','Copy invite'),'Copy')+action('stop',t('关闭房间','Close room'))+'</div>')
      panel.querySelector<HTMLInputElement>('#race-invite')!.value=this.invite()
    }
    if(this.mode==='lobby'&&!connected&&(wire||this.guest)){
      panel.insertAdjacentHTML('beforeend','<div class="online-actions">'+action('connect',active?t('重新连接','Retry connection'):t('直连','Direct connect'))+action('manual',t('手动连接','Manual signaling'),undefined,this.manual)+(relayURL()?action('relay',t('网站转发','Site relay')):'')+'</div>')
      if(this.manual){
        panel.insertAdjacentHTML('beforeend','<div class="online-manual"><b>'+t('直连信令备选','Manual signaling fallback')+'</b><p>'+(!this.guest?t('生成邀请码并发给对手，将对手的应答码粘贴回来。','Generate an offer, send it to the invited driver, then paste their answer.'):t('粘贴房主生成的邀请码，将生成的应答码发给房主。','Paste the host’s offer, then send your generated answer back.'))+'</p><label>'+t('输入信令码','Incoming code')+'<textarea data-dial="signal" aria-label="Incoming signaling code"></textarea></label><div class="online-actions">'+action(this.guest?'answer':'offer',this.guest?t('生成应答','Generate answer'):t('生成邀请码','Generate offer'))+(!this.guest?action('accept',t('接收应答','Accept answer')):'')+'</div><label>'+t('输出信令码','Outgoing code')+'<textarea id="race-signal-out" readonly aria-label="Outgoing signaling code"></textarea></label>'+action('copy-signal',t('复制输出','Copy code'))+'</div>')
        panel.querySelector<HTMLTextAreaElement>('[data-dial=signal]')!.value=this.signalIn
        panel.querySelector<HTMLTextAreaElement>('#race-signal-out')!.value=this.signalOut
      }
    }
    if(connected&&this.mode==='lobby'){
      panel.insertAdjacentHTML('beforeend','<div class="online-ready"><span data-ready="you">'+(this.localReady?'✓ ':'○ ')+t('你已准备','You ready')+'</span><span data-ready="rival">'+(this.remoteReady?'✓ ':'○ ')+t('对手准备','Rival ready')+'</span></div><button data-act="ready" class="lab-primary" aria-pressed="'+this.localReady+'">'+(this.localReady?t('取消准备','Not ready'):t('准备比赛','Ready to race'))+'</button>'+
        (!this.guest?'<button data-act="start" '+(!this.localReady||!this.remoteReady||!Number.isFinite(this.clock.rtt)?'disabled':'')+'>'+t('同步发车','Start both cars')+'</button>':''))
    }
    if(['countdown','race','finished'].includes(this.mode)){
      if(this.ai)panel.insertAdjacentHTML('beforeend','<ol class="online-field-list race-classification" aria-label="Race standings"></ol>')
      panel.insertAdjacentHTML('beforeend','<section class="race-team-points" data-online-team-points hidden></section>')
      panel.insertAdjacentHTML('beforeend','<div class="online-standings"><div><span>YOU</span><strong data-online="you-time">—</strong><small data-online="you-penalty"></small></div><div><span>RIVAL</span><strong data-online="rival-time">—</strong><small data-online="rival-penalty"></small></div></div><div class="online-progress"><label>YOU<i><em></em></i></label><label>RIVAL<i><em></em></i></label></div>')
    }
    // The deck Exit is hidden in portrait, so every invited driver also
    // needs an explicit way to leave the room while waiting or ready.
    if(this.mode==='lobby'&&this.guest)panel.insertAdjacentHTML('beforeend',action('stop',t('退出房间','Leave room')))
    if(this.mode!=='lobby')panel.insertAdjacentHTML('beforeend',action('stop',t('退出比赛','Leave race')))
    if(this.performance==='reference')panel.insertAdjacentHTML('beforeend',note('参考性能基于 20 轮公开排位圈速中位数；不是实际车队动力或正赛数据。','Reference mode uses median normalized qualifying pace across 20 bundled rounds. It is not measured team power or race pace.'))
    panel.insertAdjacentHTML('beforeend',note('朋友房间 · P2P 可能暴露双方 IP，部分网络无法直连，可选择网站转发。远程赛车为非接触式对决，避免延迟导致虚假碰撞；赛道轮胎与护栏物理保留。私人朋友对决，不提供服务器反作弊。','Private rooms · P2P can expose IP addresses and may fail on restricted networks; use the site relay if available. Non-contact rivals avoid false collisions from latency; track, tyre and barrier physics remain active. Trusted casual racing, not server-side anti-cheat.')+note('W / A / S / D · X 能量模式 · C 视角。切出页面会终止比赛。','W / A / S / D · X energy mode · C camera. Leaving the tab aborts the race.'))
    this.update()
  }
  private update(){
    const {hud,panel,stage}=this.ui,b=this.b
    const put=(id:string,value:string)=>{for(const root of [hud,panel])textAt(root.querySelector('[data-online="'+id+'"]'),value)}
    const rival=this.remote,at=Math.max(0,this.progress)
    const rtt=this.clock.rtt
    const rank=this.ai?'P'+(this.entries().findIndex(r=>r.label==='YOU')+1):this.finish!==null&&rival?.finish!==null&&rival?.finish!==undefined?(result(this.finish,this.penalty,rival.finish,rival.penalty)==='win'?'P1':result(this.finish,this.penalty,rival.finish,rival.penalty)==='tie'?'TIE':'P2'):rival&&this.mode==='race'?(at>=rival.progress?'P1':'P2'):'P–'
    const completed=this.finish!==null,timer=this.timer,splits=timer.splits
    const valid=completed?splits.lastValid:timer.valid
    const current=completed?splits.last: splits.current
    const delta=completed?splits.lastDeltas:splits.deltas
    const list=panel.querySelector('.online-field-list')
    if(list)list.innerHTML=this.entries().map((r,i)=>`<li class="${r.label==='YOU'?'you':''}"><span>${i+1} #${r.number} ${r.id.toUpperCase()}</span><b title="${r.compound??r.label}${r.wear!==undefined?` · ${Math.round(r.wear*100)}% wear · ${r.stops??0} stops`:''}">${entryBadge(r)}</b><small>${r.finish!==null?fmt(r.finish+r.penalty):'L'+Math.min(this.laps,Math.max(1,1+Math.floor(r.progress/this.course.lap)))}</small></li>`).join('')
    const points=teamPoints(this.entries()),teamList=panel.querySelector<HTMLElement>('[data-online-team-points]')
    if(teamList){teamList.hidden=!points;if(points)teamList.innerHTML='<header>'+t('车队积分 · 模拟赛','TEAM POINTS · SIMULATED RACE')+'</header>'+points.map((r,i)=>`<div><span>${i+1} ${teamById(r.id).name}</span><b>${Number(r.points.toFixed(2))}</b></div>`).join('')}
    put('status',this.status());put('rank',rank);put('time',completed?lapClock(timer.last||null):lapClock(timer.elapsed))
    put('race-time',lapClock(this.finish??this.elapsed));put('clock-label',completed?t('最后一圈','FINAL LAP'):t('当前圈','CURRENT LAP'))
    put('sector','S'+(completed?3:timer.sector));put('lap','LAP '+Math.min(this.laps,timer.number)+' / '+this.laps);put('track-name',this.trackName)
    put('last',timer.number>1?(timer.last?lapClock(timer.last):t('无效','INVALID')):'—')
    put('best',timer.best?lapClock(timer.best):'—');put('validity',valid?t('有效圈','VALID'):t('无效圈','INVALID'))
    const timing=hud.querySelector<HTMLElement>('.online-time')
    if(timing){
      timing.dataset.valid=String(valid)
      for(let i=0;i<3;i++){
        const cell=timing.querySelector<HTMLElement>('[data-online-split="'+(i+1)+'"]')!
        const v=current[i],d=delta[i]
        const progress=completed?1:Math.max(0,Math.min(1,timer.progress*3/timer.length-i))
        cell.dataset.state=!valid?'invalid':v!==null?(d===null?'first':d<-.0005?'best':d>.0005?'slower':'equal'):i+1===timer.sector?'running':'pending'
        textAt(cell.querySelector('output'),v===null?'—':v.toFixed(3))
        const bar=cell.querySelector<HTMLElement>('em')!
        bar.style.transform='scaleX('+progress+')'
      }
    }
    put('connection',this.verifiedLink?(this.wire?.kind??'P2P')+' / '+(Number.isFinite(rtt)?Math.round(rtt)+' ms':'SYNC'):'OFFLINE')
    put('info',this.info)
    put('gear',String(b.gear));put('speed',String(Math.round(b.speed)));put('energy',Math.round(b.energy/4*100)+'%')
    put('rpm',Math.round(b.rpm).toLocaleString('en-US'));put('power',(b.electricKW>0?'+':'')+Math.round(b.electricKW)+' kW')
    put('drive-mode',b.boost?t('释放','BOOST'):b.straight?t('直线','STRAIGHT'):b.auto?'AUTO':'MAN')
    const dash=hud.querySelector<HTMLElement>('.online-dash')
    if(dash){dash.dataset.power=b.electricKW>0?'deploy':b.electricKW<0?'recover':'idle';dash.dataset.boost=String(b.boost||b.straight)}
    put('you-time',fmt(this.finish??this.elapsed));put('rival-time',fmt(rival?.finish??rival?.time??null))
    put('you-penalty','+'+this.penalty+'s');put('rival-penalty','+'+(rival?.penalty??0)+'s')
    const width=(root:HTMLElement,sel:string,v:number)=>{const el=root.querySelector<HTMLElement>(sel);if(el)el.style.transform='scaleX('+Math.max(0,Math.min(1,v))+')'}
    const revCount=Math.round(24*Math.max(0,Math.min(1,b.rpm/12000)));if(dash&&dash.dataset.revs!==String(revCount)){dash.dataset.revs=String(revCount);dash.querySelectorAll('.rev-segment').forEach((el,i)=>el.classList.toggle('lit',i<revCount))};const ers=dash?.querySelector<SVGPathElement>('.online-ers-arc');if(ers)ers.style.strokeDasharray=Math.max(0,Math.min(100,b.energy/4*100))+' 100'
    width(hud,'.online-inputs span:first-child em',b.throttle);width(hud,'.online-inputs span:last-child em',b.brake)
    width(panel,'.online-progress label:first-child em',this.finish===null?at/this.distance:1)
    width(panel,'.online-progress label:last-child em',rival?.finish===null||rival?.finish===undefined?(rival?.progress??0)/this.distance:1)
    const count=hud.querySelector<HTMLElement>('.online-count')
    if(count){
      count.hidden=this.mode!=='countdown'
      const left=Math.max(0,(this.started-performance.now())/1000)
      textAt(count.querySelector('b'),left.toFixed(1))
      const lit=Math.min(5,Math.max(0,Math.ceil(5-left)))
      for(const [i,el] of Array.from(count.querySelectorAll('i')).entries())el.classList.toggle('lit',i<lit)
    }
    stage.dataset.onlineSpeed=String(Math.round(b.speed));stage.dataset.onlineRivalSpeed=String(Math.round(rival?.speed??0));stage.dataset.onlineRivalProgress=String(rival?.progress??0)
    stage.dataset.onlineState=this.mode;stage.dataset.onlineAi=String(this.ai);stage.dataset.onlineAiCars=String(this.field?.ready?this.ai:0);stage.dataset.onlineAiProgress=String(this.field?.states[0]?.progress??0)
    this.strategy.visible(this.mode==='race')
    const ready=panel.querySelector<HTMLButtonElement>('[data-act=ready]');if(ready)ready.disabled=!Number.isFinite(rtt)||rtt>1200||!!this.field&&!this.field.ready
    const start=panel.querySelector<HTMLButtonElement>('[data-act=start]')
    if(start)start.disabled=!this.localReady||!this.remoteReady||!Number.isFinite(rtt)||rtt>1200||!!this.field&&!this.field.ready
  }
  input(id:string,value:string,commit:boolean){
    if(commit&&!this.locked&&['ai','aiLevel','performance','playerNumber','opponentNumber'].includes(id)){
      if(id==='ai')this.ai=aiCount(value)
      if(id==='aiLevel'&&levels.includes(value as Level))this.aiLevel=value as Level
      if(id==='performance')this.performance=performanceMode(value)
      if(id==='playerNumber')this.player=identity(this.player.id,+value)
      if(id==='opponentNumber')this.opponent=identity(this.opponent.id,+value)
      if(sameDriver(this.player,this.opponent))this.opponent=identity(this.opponent.id,seasonNumbers[this.opponent.id].find(n=>n!==this.player.number))
      this.configure();return
    }
    if(id==='time'&&commit&&!this.locked){this.startTime=raceTime(value);this.configure();return}
    if((id==='rainStrength'||id==='snowStrength')&&!this.locked){const v=weatherIntensity(value);if(commit){this[id]=v;this.configure()}else{const out=document.querySelector<HTMLOutputElement>('[data-climate-strength='+id.replace('Strength','')+']');if(out)out.textContent=Math.round(v*100)+'%'}return}
    if(id==='startTyre'&&commit&&!this.locked){this.startTyre=isCompound(value)?value:'auto';this.configure();return}
    if(id==='weather'&&commit&&!this.locked){this.weather=weatherMode(value,'dynamic');this.configure();return}
    if(id==='signal'){this.signalIn=value;return}
    if(id==='seed'&&commit&&!this.locked&&/^\d{5}$/.test(value)&&Number(value)>=10000){this.design=undefined;this.configure(this.rival.team.id,Number(value));return}
    if(id==='laps'&&commit&&!this.locked&&Number(value)>=1&&Number(value)<=10){this.configure(this.opponent.id,this.seed,+value,this.design);return}
    if(id==='rival'&&commit&&!this.locked&&teams.some(t=>t.id===value)){
      this.opponent=identity(teamById(value).id);if(sameDriver(this.player,this.opponent))this.opponent=identity(this.opponent.id,seasonNumbers[this.opponent.id].find(n=>n!==this.player.number));this.configure(this.opponent.id)
    }
  }
  private copy(selector:string){
    const field=this.ui.panel.querySelector<HTMLInputElement|HTMLTextAreaElement>(selector)
    if(!field||!field.value)return
    const fallback=()=>{field.focus();field.select();toast(t('请复制选中的内容','Copy the selected text'))}
    if(navigator.clipboard)void navigator.clipboard.writeText(field.value).then(()=>toast(t('已复制','Copied')),fallback)
    else fallback()
  }
  private syncAero(){
    const b=this.b,{stage,deck}=this.ui
    stage.dataset.aeroMode=b.aeroAuto?'auto':'manual';stage.dataset.aeroPosition=b.straight?'straight':'corner'
    const button=deck.querySelector<HTMLButtonElement>('[data-act=aero-mode]')??deck.querySelector<HTMLButtonElement>('[data-action=aero-mode]')
    if(button){button.textContent=b.aeroAuto?t('自动翼','Auto wing'):t('手动翼','Manual wing');button.setAttribute('aria-pressed',String(b.aeroAuto));button.title=t('Shift+X 切换自动翼','Shift+X toggles automatic wing')}
  }
  act(id:string){
    if(id==='shuffle'&&!this.locked){this.design=undefined;this.configure(this.rival.team.id,10000+Math.floor(Math.random()*90000));return}
    if(id==='track'&&!this.locked){if(this.editor?.open)return;this.editor=trackEditor(this.design,d=>{this.configure(this.rival.team.id,trackSeed(d),this.laps,d)});textAt(this.editor.querySelector('.track-help'),t('自建赛道经过验证后将连同邀请链接同步给对手。','Validated custom tracks are synchronized in the race invitation.'));textAt(this.editor.querySelector('[data-track-run]'),t('使用此赛道','Use this track'));return}
    if(id==='create'||id==='connect'||id==='relay'){
      if(this.mode!=='lobby'||this.verifiedLink)return
      this.manual=false;this.signalOut=this.signalIn='';this.info=''
      const w=this.createWire();if(id==='relay')w.relay();else w.start();this.panel();return
    }
    if(id==='manual'){this.manual=!this.manual;this.panel();return}
    if(id==='copy'){this.copy('#race-invite');return}
    if(id==='copy-signal'){this.copy('#race-signal-out');return}
    if(id==='offer'||id==='answer'||id==='accept'){
      if(this.mode!=='lobby'||!this.manual||this.verifiedLink)return
      const input=this.signalIn
      const w=id==='accept'?this.wire:this.createWire()
      if(!w)return
      this.info=t('等待 ICE 候选地址','Gathering ICE candidates…');this.panel()
      void (id==='offer'?w.offer():id==='answer'?w.answer(input):w.accept(input)).then(code=>{
        if(this.wire!==w||this.disposed)return
        if(typeof code==='string'){this.signalOut=code;this.info=t('将生成的码发送给对手','Send the generated code to the other driver')}
        else if(code===true)this.info=t('等待数据通道','Waiting for data channel')
        else this.info=t('信令码无效或连接失败','Invalid code or connection failed')
        this.panel()
      })
      return
    }
    if(id==='ready'&&this.verifiedLink&&Number.isFinite(this.clock.rtt)&&this.clock.rtt<=1200&&(!this.field||this.field.ready)&&this.mode==='lobby'){
      this.localReady=!this.localReady;if(this.guest){if(this.localReady)this.immersion.enter(false);else this.immersion.leave()}this.send({type:'ready',ready:this.localReady});this.panel();return
    }
    if(id==='start'&&!this.guest&&this.verifiedLink&&this.mode==='lobby'&&this.localReady&&this.remoteReady&&Number.isFinite(this.clock.rtt)&&this.clock.rtt<=1200&&(!this.field||this.field.ready)){
      this.immersion.enter();this.started=performance.now()+5000;this.mode='countdown';this.ack=false;this.send({type:'start',at:this.started});this.panel();return
    }
    if(id==='camera'){this.view=this.view==='tcam'?'cockpit':this.view==='cockpit'?'follow':'tcam';this.camera();return}
    if(id==='aero-mode'&&this.mode==='race'){this.b.setAeroAuto(!this.b.aeroAuto);this.syncAero();return}
    if(id==='boost'&&this.mode==='race'){this.b.toggleAero();this.b.boost=this.b.straight;this.syncAero();return}
    if(id==='stop'||id==='quit'){this.disconnect();this.mode='lobby';this.guest=false;this.room=raceRoom();this.keyCode=secret();this.info='';this.manual=false;this.signalIn=this.signalOut='';this.grid();this.panel();return}
  }
  key(e:KeyboardEvent){
    if(e.key==='Escape'&&['countdown','race','finished'].includes(this.mode)){if(this.immersion.active)this.immersion.leave(true);return true}
    if((e.target as Element)?.matches('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return false
    if(e.code==='KeyP'&&!e.repeat&&this.mode==='race'){this.strategy.toggle();return true}
    if(e.code==='KeyC'&&!e.repeat){this.act('camera');return true}
    if(e.code==='KeyX'&&!e.repeat){this.act(e.shiftKey?'aero-mode':'boost');return true}
    return this.controls.key(e)
  }
  private disconnect(){
    this.immersion.leave();const w=this.wire;this.wire=undefined
    if(w){w.send({type:'bye'});w.close()}
    this.verified=this.localReady=this.remoteReady=false
    this.controls.clear();sound.stopEngine()
  }
  private abort(message:string,send=false){
    if(this.disposed)return
    this.immersion.leave();this.info=message;this.mode='aborted'
    if(send)this.disconnect()
    else{const w=this.wire;this.wire=undefined;w?.close();this.verified=false;this.controls.clear();sound.stopEngine()}
    this.panel()
  }
  private sendSnapshot(){
    const p=this.practice.path,b=this.b
    this.send({type:'snapshot',data:{seq:++this.seq,time:this.elapsed,x:p.x,z:p.z,heading:p.heading,speed:b.speed,steer:b.steer,travel:this.wheelTravel,wing:b.dynamics.wing,progress:this.progress,penalty:this.penalty,finish:this.finish,compound:b.dynamics.compound,wear:Math.max(...b.dynamics.tyres.map(w=>w.wear)),stops:this.strategy.stops} satisfies RaceSnapshot,...!this.guest&&this.field?{field:this.field.states}:{}},true)
  }
  private place(now:number){
    const {s}=this.ui,p=this.practice.path
    const r=this.remote&&interpolate(this.from??this.remote,this.remote,(now-this.received)/100)
    if(!r)return
    const car=this.rival
    if(isCompound(r.compound)&&r.compound!==car.compound)car.fit(r.compound)
    car.root.position.set(r.x-p.x,0,r.z-p.z);car.root.rotation.y=r.heading
    car.root.visible=this.shadow.visible=Math.hypot(r.x-p.x,r.z-p.z)<410
    car.steer(r.steer);car.pose(0,r.wing)
    for(const wheel of car.wheels)wheel.spin.rotation.z=r.travel/wheel.radius
    this.shadow.position.set(r.x-p.x,-.005,r.z-p.z);this.shadow.rotation.z=r.heading
    s.changed=true
  }
  tick(dt:number){
    if(this.disposed)return false
    const {s}=this.ui,now=performance.now(),b=this.b
    if(this.wire?.state==='connected'){
      if(now-this.lastReceive>6500){if(this.mode==='finished'&&this.remote?.finish!=null){this.disconnect();this.panel()}else this.abort(t('网络心跳超时，比赛无结果','Network timeout · no result'),true);return true}
      if(now-this.lastPing>1450){this.lastPing=now;this.send({type:'ping',sent:this.clock.ping(now)})}
    }
    this.controls.sample()
    if(this.mode==='countdown'){
      if(!this.guest&&!this.ack&&now>this.started-650){this.abort(t('未收到对手发车确认','Rival did not confirm start'),true);return true}
      if(now>=this.started){
        // The render frame may straddle the synchronized start. Never
        // integrate any movement for the fraction before lights out.
        dt=Math.min(dt,Math.max(0,(now-this.started)/1000))
        this.mode='race';sound.start();this.panel()
      }
    }
    if(this.mode==='race'){
      const c=this.controls,old=b.speed
      this.elapsed=Math.max(0,(now-this.started)/1000)
      if(this.finish===null){
        if(c.deploy)this.act('boost')
        if(c.shift)b.shift(c.shift)
        const servicing=this.strategy.prepare(dt,this.elapsed)
        const gas=servicing?0:c.gas,brake=servicing?1:this.strategy.brake(c.brake),rack=servicing?0:c.rigSteering??b.assisted(c.steer)
        if(b.updateAero(gas,brake,rack,servicing))this.syncAero()
        b.drive(dt,gas,brake,rack,c.analog)
        this.strategy.tick(dt)
        this.wheelTravel+=b.dynamics.frontDistance
        this.practice.step(b,dt);this.practice.show(true)
        this.chassis.step(dt,old,b.speed,b.steer,b.straight,b.dynamics.ay)
        s.car.steer(b.steer);if(s.targetAero!==b.dynamics.wing)s.setWing(b.dynamics.wing,true)
        const p=this.practice.path,h=this.course.locate(p.x,p.z)
        if(this.timing.step(h.at,h.distance,dt,this.elapsed)){
          this.sendSnapshot()
          this.info=t('已完赛，等待对手','Finished · waiting for rival')
          this.mode='finished';this.controls.clear();sound.stopEngine();this.panel()
        }else if(this.elapsed>420*this.laps){this.abort(t('比赛超时','Race time limit reached'),true);return true}
        this.driver?.set(dt,b.speed,b.dynamics.ax,b.dynamics.ay)
        sound.engine(b.rpm,b.throttle,b.gear,this.view==='cockpit',b.dynamics)
      }
    }
    if(this.mode==='finished')this.strategy.syncWeather(dt,Math.max(0,(now-this.started)/1000))
    if(this.field&&!this.guest&&(this.mode==='race'||this.mode==='finished')){
      this.elapsed=Math.max(0,(now-this.started)/1000)
      const p=this.practice.path,h=this.course.locate(p.x,p.z),lane=(p.x-h.x)*Math.sin(h.heading)+(p.z-h.z)*Math.cos(h.heading),r=this.remote
      const rh=r?this.course.locate(r.x,r.z):null
      const traffic=[{at:this.progress,lane,speed:this.finish===null?b.speed/3.6:0}]
      if(r&&rh)traffic.push({at:r.progress,lane:(r.x-rh.x)*Math.sin(rh.heading)+(r.z-rh.z)*Math.cos(rh.heading),speed:r.finish===null?r.speed/3.6:0})
      if(this.field.states.some(d=>d.finish===null))this.field.step(dt,this.elapsed,traffic,b.dynamics.water,b.dynamics.snow,b.dynamics.snowfall)
    }
    if(this.field)this.field.place(this.practice.path.x,this.practice.path.z,now,this.guest)
    if((this.mode==='race'||this.mode==='countdown'||this.mode==='finished')&&now-this.sent>=50){
      this.sent=now;this.sendSnapshot()
    }
    if(this.remote)this.place(now)
    this.driver?.look.step(dt,0,0)
    if(now-this.lastHUD>65){this.lastHUD=now;this.update()}
    return this.mode==='race'||this.mode==='countdown'||!!this.remote
  }
  dispose(){
    this.disposed=true;this.events.abort();this.disconnect();this.immersion.dispose();if(this.editor?.open)this.editor.close()
    const {s,stage}=this.ui
    this.field?.dispose();this.strategy.dispose();this.controls.dispose();this.driver?.dispose();this.practice.dispose();this.chassis.dispose()
    this.rival.clearRacer();this.rival.root.removeFromParent();this.shadow.removeFromParent();this.rival.root.position.set(0,0,0);this.rival.root.rotation.y=0;this.rival.root.visible=true
    this.rival.steer(0);this.rival.roll(0)
    s.practice=false;s.fixedCamera=s.onLook=s.onDial=undefined
    stage.classList.remove('online-stage');delete stage.dataset.aeroMode;delete stage.dataset.aeroPosition
    for(const k of ['onlineState','onlineVerified','onlineSpeed','onlineRivalSpeed','onlineRivalProgress','onlineAi','onlineAiCars','onlineAiProgress'])delete stage.dataset[k]
  }
}

