import {Sector,SectorRun,type SetupTrack} from './sector'
import {Controls,TrialEngine,challengeDeck,record,startButton} from './challenge'
import {Road} from './road'
import {Course} from './course'
import {sound} from './sound'
import type {Setup} from './handling'
import {Chassis} from './chassis'
import {MovingGround} from './lab-air'
import {load,neutral} from './handling'
import {runSetup,atSetup,setupAtSpeed,setupPresets,type SetupResult,type SetupPreset,type SetupFrame} from './setup-analysis'
import {setupHeadline,setupReport,setupTraceChart,chartModes,chartX,trackMap,trackLabel,type SetupChart} from './setup-ui'
import {action,buttons,dial,heading,note,numeric,stat,textAt,type Experiment,type LabShell} from './lab-view'
import {t,level} from './ui'

const routeFor:Record<string,SetupTrack>={'1':'technical','0':'fast','2':'sprint'}
const routeKey=(track:SetupTrack)=>Object.keys(routeFor).find(k=>routeFor[k]===track)!
const readSetup=(p:URLSearchParams,prefix=''):Setup=>({
  front:numeric(p,prefix+'front',0,-6,6),wing:numeric(p,prefix+'flap',0,0,100)/100,
  ride:numeric(p,prefix+'ride',0,-10,18),stiff:numeric(p,prefix+'spring',100,60,150)
})

export class Garage implements Experiment{
  private c:Setup
  private a:Setup
  private speed:number
  private road:MovingGround
  private chassis:Chassis
  private travel=0
  private ref=false
  private route:SetupTrack
  private chart:SetupChart='speed'
  private cursor=0
  private assisted=false
  private controls?:Controls
  private run?:SectorRun
  private track?:Road
  private comparison?:{a:SetupResult,b:SetupResult}
  private replay?:{time:number,playing:boolean,course:Course,uiClock:number}
  private engine=new TrialEngine()
  constructor(private ui:LabShell,p:URLSearchParams){
    this.speed=numeric(p,'kmh',250,80,350)
    this.c=readSetup(p);this.a=readSetup(p,'a-')
    this.route=routeFor[p.get('route')??'1']??'technical'
    this.assisted=p.get('assist')==='1'
    const {s}=ui
    this.chassis=new Chassis(s.car)
    this.road=new MovingGround(s.scene)
    s.beforeRender=()=>this.pose()
    this.reset()
  }
  private get config(){return this.ref?this.a:this.c}
  private get selected(){return this.comparison![this.ref?'a':'b']}
  private benchmark(){this.comparison={a:runSetup(this.a,this.route),b:runSetup(this.c,this.route)}}
  private baseCamera(){
    const s=this.ui.s
    s.setView('rear')
    Object.assign(s.desired,{yaw:Math.PI/2,elevation:.26,zoom:.93,y:.54})
    Object.assign(s.rig,s.desired)
  }
  private clearRoad(){
    this.track?.dispose();this.track=undefined
    const {s}=this.ui
    s.car.steer(0);s.car.root.rotation.y=0
    this.chassis.roll=this.chassis.pitch=0
  }
  private closeRun(){
    sound.stopEngine()
    this.controls?.dispose();this.controls=undefined;this.run=undefined
    this.clearRoad()
  }
  private closeReplay(){
    if(!this.replay)return
    this.replay=undefined
    this.clearRoad()
  }
  private begin(){
    this.closeReplay();this.controls?.dispose()
    this.benchmark()
    this.run=new SectorRun(new Sector(this.config,this.route))
    this.controls=new Controls(this.ui.deck)
    this.track??=new Road(this.ui.s.scene)
    this.baseCamera()
    sound.start()
    this.render();this.drive(0)
  }
  private runReplay(){
    if(this.replay){
      const limit=this.replayDuration()
      if(this.replay.time>=limit)this.replay.time=0
      this.replay.playing=!this.replay.playing
      this.render()
      return
    }
    this.benchmark()
    this.replay={time:0,playing:true,course:new Course(this.selected.plan.route),uiClock:0}
    this.track=new Road(this.ui.s.scene)
    this.cursor=0
    this.baseCamera()
    this.render();this.replayFrame(0)
  }
  private replayDuration(){return Math.max(this.comparison!.a.frames.at(-1)!.time,this.comparison!.b.frames.at(-1)!.time)}
  private replayFrame(dt:number){
    const play=this.replay!
    if(play.playing){
      play.time=Math.min(this.replayDuration(),play.time+dt*2)
      if(play.time>=this.replayDuration())play.playing=false
    }
    const r=this.selected,frame=atSetup(r,play.time,'time')??r.frames.at(-1)!
    this.cursor=frame.distance
    this.applyRoadPose(r.plan,play.course,frame)
    play.uiClock+=dt
    if(play.uiClock>=.07||!dt||!play.playing){
      play.uiClock=0
      this.cursorUI()
      const status=play.time>=this.replayDuration()?t('对照试验完成','A/B COMPLETE'):play.playing?t('两组相同策略 · 2×回放','SAME POLICY · 2× REPLAY'):t('回放暂停','PAUSED')
      textAt(this.ui.hud.querySelector('#setup-run-status'),status)
      textAt(this.ui.deck.querySelector('[data-act=run-ab]'),play.playing?t('暂停','Pause'):play.time>=this.replayDuration()?t('再跑一次','Replay'):t('继续回放','Resume'))
    }
    return true
  }
  private applyRoadPose(plan:Sector,course:Course,sample:SetupFrame){
    const {s}=this.ui
    const pose=plan.sample(sample.distance)
    const x=pose.x+sample.slide*Math.sin(pose.heading),z=pose.z+sample.slide*Math.cos(pose.heading)
    course.update(x);this.track!.sync(course,x,z)
    s.car.root.rotation.y=pose.heading
    s.car.steer(-Math.atan(pose.curve*3.4)/.3)
    const p=load(sample.speed,plan.setup)
    this.chassis.heave=(p.compression-plan.setup.ride)*.001
    this.chassis.roll=-Math.max(-.023,Math.min(.023,pose.curve*(sample.speed/3.6)**2*.0008))
    this.chassis.pitch=sample.brake?.009:-.002
    s.setWing(plan.setup.wing,true)
    s.desired.yaw=s.rig.yaw=Math.PI/2+pose.heading
  }
  private drawRun(){
    const r=this.run!,{panel,hud,deck}=this.ui,a=this.comparison!.a
    this.ui.stage.dataset.setupView='manual'
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state">SECTOR / ${r.plan.distance} M</span><b id="split"></b></div>
      <div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div><div class="trial-call"></div>`
    panel.innerHTML=heading('04 / DRIVER IN THE LOOP',trackLabel(this.route),
      t('转向由系统接管，使用油门与制动。试验 A/B 后亲自驾驶，感受弯速、制动点以及抓地力裕度。','The car follows the line. Use the pedals to test how the setup changes braking, corner speed and grip.'))+
      `<div class="lab-readout">${stat('time',t('当前计时','Time'),'s')}${stat('benchmark',t('A 组对照(辅助)','A assisted'),'s',a.seconds?.toFixed(2)??'—')}
        ${stat('limit',t('目标车速','Target'),'km/h')}${stat('left',t('剩余','Remaining'),'m')}
        ${stat('slide',t('偏离路线','Line error'),'m')}${stat('load',t('下压力','Downforce'),'N')}</div>
       <div class="trial-bar"><i></i></div><div class="trial-detail"></div>`+
       note('W 加速，S 制动，也支持手柄双扳机。辅助制动按选中的调校计算预瞄车速。手动与辅助成绩分别记录。','W for throttle, S to brake, or both triggers. Assisted braking uses the selected setup. Manual and assisted records are separate.')
    panel.scrollTop=0
    deck.innerHTML=challengeDeck()
    deck.querySelector('[data-hold=left]')!.remove()
    deck.querySelector('[data-hold=right]')!.remove()
    if(r.result)this.complete()
  }
  private complete(){
    const r=this.run!,{panel,hud,deck}=this.ui
    const win=r.result==='finish',a=this.comparison!.a.seconds
    const best=win?record('sector-'+(this.route==='sprint'?'sprint':this.route==='technical')+'-'+this.assisted,r.t,true):0
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    call.dataset.tone=win?'win':'warn'
    textAt(call,win?t('有效成绩','Sector complete'):r.result==='wide'?t('超出赛道','Track limits'):t('已超时','Time up'))
    textAt(panel.querySelector('.trial-detail'),win?t('个人最佳 ','Best ')+best.toFixed(2)+' s'+(a===null?'':'  ·  '+
      (r.t<a?t('快于 A 辅助成绩 ','Faster than assisted A by '):t('慢于 A 辅助成绩 ','Behind assisted A by '))+Math.abs(r.t-a).toFixed(2)+' s'):
      t('尝试提早制动，弯前松开制动；也可返回试验页调校。','Brake earlier and release before turning; or return to compare setups.'))
    deck.innerHTML=`<div class="trial-result"><strong>${r.t.toFixed(2)} s</strong>${action('quit',t('回到工程台','Tune'))}${startButton(t('重试','Retry'))}</div>`
    sound.stopEngine()
    sound.click(win?'lock':'mode')
  }
  private drive(dt:number){
    const r=this.run!,c=this.controls!,{panel,hud,s}=this.ui
    if(r.result||!c.sample())return false
    const help=this.assisted&&r.v>r.target*.96
    r.advance(dt,c.gas,c.brake,this.assisted)
    if(r.t)this.engine.update(r.v,help?0:c.gas)
    const v=r.v*3.6,p=load(v,r.plan.setup),i=r.index
    const pose=r.plan.sample(r.distance)
    const x=pose.x+r.slide*Math.sin(pose.heading),z=pose.z+r.slide*Math.cos(pose.heading)
    r.course.update(x);this.track!.sync(r.course,x,z)
    s.car.root.rotation.y=pose.heading
    s.car.steer(-Math.atan(pose.curve*3.4)/.3)
    this.chassis.heave=(p.compression-r.plan.setup.ride)*.001
    this.chassis.roll=-Math.max(-.023,Math.min(.023,pose.curve*r.v*r.v*.0008))
    this.chassis.pitch+=((c.brake||help?.009:-.002*c.gas)-this.chassis.pitch)*(1-Math.exp(-dt*15))
    s.desired.yaw=s.rig.yaw=Math.PI/2+pose.heading
    const a=atSetup(this.comparison!.a,r.distance)
    const diff=a?r.t-a.time:null
    textAt(hud.querySelector('#split'),diff===null?'—':(diff>0?'+':'')+diff.toFixed(2)+' s')
    textAt(hud.querySelector('#garage-kmh'),Math.round(v)+'')
    const put=(id:string,value:string)=>textAt(panel.querySelector('[data-stat='+id+']'),value)
    put('time',r.t.toFixed(2));put('limit',Math.floor(r.target*3.6)+'')
    put('left',Math.round(r.plan.distance-r.distance)+'');put('slide',r.slide.toFixed(2));put('load',Math.round(p.down)+'')
    panel.querySelector<HTMLElement>('.trial-bar i')!.style.transform='scaleX('+r.distance/r.plan.distance+')'
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    const slow=r.v>r.target*.945
    call.dataset.tone=slow?'warn':''
    const future=r.plan.speed[Math.min(r.plan.distance,i+Math.round(r.v*.75))]
    textAt(call,!r.t?t('踩油门开始计时','Throttle to start'):slow?(this.assisted?t('辅助制动','Auto brake'):t('制动','BRAKE'))+' · '+Math.floor(r.target*3.6)+' km/h':
      future<r.v?t('准备制动','Prepare to brake'):t('加速','Accelerate'))
    textAt(panel.querySelector('.trial-detail'),(this.assisted?t('辅助制动','Assisted'):t('手动踏板','Manual'))+'  /  '+
      (this.ref?'A':'B')+'  ·  '+t('理论制动参考 ','Estimated pace ')+r.plan.time.toFixed(2)+' s')
    if(r.result)this.complete()
    return true
  }
  key(e:KeyboardEvent){
    if(this.replay&&e.code==='Escape'){this.act('quit','');return true}
    if(!this.run)return false
    if(e.code==='Escape'){this.act('quit','');return true}
    return this.controls!.key(e)
  }
  reset(){
    if(this.run||this.replay){this.baseCamera();return}
    const s=this.ui.s
    s.setView('hero')
    s.desired.yaw=-.39
    s.desired.elevation=.14
    s.desired.zoom=.86
    Object.assign(s.rig,s.desired)
  }
  settings(){
    const c=this.c,a=this.a
    return {kmh:this.speed,route:routeKey(this.route),assist:+this.assisted,front:c.front,flap:c.wing*100,ride:c.ride,spring:c.stiff,
      'a-front':a.front,'a-flap':a.wing*100,'a-ride':a.ride,'a-spring':a.stiff}
  }
  private configuration(which:'a'|'b'){
    const c=which==='a'?this.a:this.c
    const sign=(n:number)=>n>0?'+'+n:n+''
    return `<span>F ${sign(c.front)}° · W ${Math.round(c.wing*100)}% · H ${sign(c.ride)} mm · K ${c.stiff}%</span>`
  }
  render(){
    if(this.run){this.drawRun();return}
    if(!this.comparison)this.benchmark()
    const {hud,deck,panel,stage}=this.ui,c=this.c,play=this.replay
    const total=this.comparison!.a.plan.distance
    stage.dataset.setupView=play?'replay':'design'
    hud.innerHTML=`<div class="lab-stamp"><div class="lab-state" id="setup-run-status">${play?t('同策略对照回放','A/B REPLAY'):t('模拟 // A/B 工程台','SIM / A/B WORKBENCH')}</div><b id="garage-status"></b></div><div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div>
      <div class="setup-map-card"><header><strong>${trackLabel(this.route)}</strong><span>${total} m</span></header><div id="setup-map">${trackMap(this.selected,this.cursor)}</div><small>${t('合成测试赛段','SYNTHETIC TEST SECTOR')} · <span id="setup-map-place">${Math.round(this.cursor)} m</span></small></div>`
    const fields=play?'':`<div class="setup-adjust">
      <header><h3>${t('调整 B 组','Tune B')}</h3><small>${t('每次只改一项','ONE CHANGE AT A TIME')}</small></header>
      <div class="setup-presets">${[
        ['neutral',t('平衡参考','Neutral')],['straight',t('低阻直线','Low drag')],['corner',t('前翼负载','Front load')],['kerb',t('颠簸路面','Bumpy')]
      ].map(([key,label])=>action('preset',label,undefined,undefined,key)).join('')}</div>
      ${dial('front',t('前翼微调','Front trim'),-6,6,c.front,'°',.5)}<p>${t('提高前轴气动负荷；同时增加空气阻力。','Adds front aerodynamic load, with drag cost.')}</p>
      ${dial('wing',t('主动翼开启量','Active-wing opening'),0,100,Math.round(c.wing*100),'%',5)}<p>${t('静态气动试验：阻力下降，下压力也下降。非实际比赛中的常开许可。','Static aero experiment: less drag and downforce. Not a race-open permission.')}</p>
      ${dial('ride',t('车高偏置','Ride offset'),-10,18,c.ride,' mm')}<p>${t('改变底板载荷与剩余间隙；太低会增加触底风险。','Changes floor load and clearance; too low risks grounding.')}</p>
      ${dial('stiff',t('弹簧刚度比例','Spring rate'),60,150,c.stiff,'%',5)}<p>${t('较硬可减小载荷压缩，颠簸路面则可能损失抓地。','Stiffer springs reduce compression but may lose grip over bumps.')}</p>
      </div><details class="setup-inspection"><summary>${t('静态载荷台 / 指定车速','Static load rig / inspect at speed')}</summary>
      ${dial('speed',t('检视车速','Inspect speed'),80,350,this.speed,' km/h',5)}
      <div class="lab-readout">${stat('down',t('下压力','Downforce'),'N')}${stat('drag',t('空气阻力','Drag'),'N')}
      ${stat('a',t('前轴占比','Front share'),'%')}${stat('b',t('刹停距离','Stopping'),'m')}</div></details>`
    panel.innerHTML=heading('04 / RACE ENGINEERING',t('调校对照试验','Setup workbench'),
      t('相同赛道、相同辅助驾驶策略。固定 A 为参考，改变 B，寻找圈速与机械、气动取舍。','Same sector and same assisted driver. Pin A, tune B, find the physical and sector-time trade-offs.'))+
      (play?'':buttons('route',[['1',t('技术','Technical')],['0',t('高速','Fast')],['2',t('直道','Straight')]],routeKey(this.route)))+
      `<div class="setup-variants"><div><i>A</i><div><strong>${t('基准','Baseline')}</strong><span id="setup-a">${this.configuration('a')}</span></div></div><div><i>B</i><div><strong>${t('试验车','Experiment')}</strong><span id="setup-b">${this.configuration('b')}</span></div></div></div>`+
      (play?'':`<div class="lab-options setup-baseline-actions">${action('save',t('将 B 存为 A','Pin B as A'))}${action('load',t('从 A 恢复 B','Restore B'))}${action('standard',t('默认 A','Reset A'))}</div>`)+
      '<div id="setup-headline">'+setupHeadline(this.comparison!.a,this.comparison!.b)+'</div>'+
      (play?'':'<button class="setup-results-link" data-act="metrics">'+t('详细对照指标 ↓','Full A/B detail ↓')+'</button>')+
      (play?'':fields)+'<div id="setup-results">'+setupReport(this.comparison!.a,this.comparison!.b)+'</div>'+
      (play?'':'<button class="setup-results-link" data-act="edit-top">'+t('返回调整 ↑','Back to tuning ↑')+'</button>')+
      (play?'':'<div class="setup-manual">'+startButton(t('亲自进行赛段试车','Drive the sector'))+
      buttons('assist',[['0',t('手动制动','Manual')],['1',t('辅助制动','Assisted')]],String(+this.assisted))+'</div>')+
      note('通用 806 kg 仿真车与示意气动系数；A/B 使用同一既有车辆模型及固定步长。成绩、间隙和低间隙区均是模拟值，不是真实车队数据；主动翼与悬架仅作相对实验。','Generic 806 kg teaching car with illustrative aero coefficients. Both runs use identical fixed-step model and driver logic. Times, clearance and low-clearance distance are simulated, not manufacturer or track measurements.')
    deck.innerHTML=`<div class="setup-telemetry"><div class="setup-plot-head"><div class="setup-legend"><b>A</b><b>B</b><span>${t('阴影：弯段','SHADE: CORNERS')}</span></div><div class="setup-plot-modes">${chartModes.map(mode=>action('chart',mode==='speed'?t('速度','Speed'):mode==='delta'?t('时间差','Δ time'):t('间隙','Clearance'),undefined,mode===this.chart,mode)).join('')}</div></div>
      <div id="setup-chart">${setupTraceChart(this.comparison!.a,this.comparison!.b,this.chart,this.cursor)}</div>
      <div class="setup-scrub"><input aria-label="${t('赛段距离','Sector distance')}" data-dial="cursor" type="range" min="0" max="${total}" step="1" value="${Math.round(this.cursor)}"><span id="setup-cursor-values"></span></div></div><div class="setup-drive-actions">
      ${buttons('ref',[['1',t('查看 A','View A')],['0',t('查看 B','View B')]],String(+this.ref))}
      <button class="lab-primary" data-act="run-ab">${play?play.playing?t('暂停','Pause'):t('继续回放','Resume'):t('运行 A/B 对照','Run A/B replay')}</button>
      ${play?action('quit',t('回到工程台','Edit setup')):action('reset',t('重置 B','Reset B'),'RotateCcw')}</div>`
    this.updateStatic()
    this.cursorUI()
  }
  private refreshResults(){
    const {panel,deck}=this.ui
    this.benchmark()
    panel.querySelector('#setup-headline')!.innerHTML=setupHeadline(this.comparison!.a,this.comparison!.b)
    panel.querySelector('#setup-results')!.innerHTML=setupReport(this.comparison!.a,this.comparison!.b)
    panel.querySelector('#setup-a')!.innerHTML=this.configuration('a')
    panel.querySelector('#setup-b')!.innerHTML=this.configuration('b')
    deck.querySelector('#setup-chart')!.innerHTML=setupTraceChart(this.comparison!.a,this.comparison!.b,this.chart,this.cursor)
    this.updateStatic();this.cursorUI()
  }
  private updateStatic(){
    const {s,panel,hud}=this.ui,c=this.config,p=setupAtSpeed(c,this.speed)
    const set=(k:string,v:number,d=0)=>textAt(panel.querySelector('[data-stat='+k+']'),v.toFixed(d))
    set('down',p.down);set('drag',p.drag);set('a',p.balance,1);set('b',p.stopping,1)
    if(!this.replay){textAt(hud.querySelector('#garage-kmh'),this.speed.toFixed(0));textAt(hud.querySelector('#garage-status'),(this.ref?'A':'B')+'  /  '+p.clearance.toFixed(1)+' mm')
      this.chassis.heave=(p.compression-c.ride)*.001}
    s.setWing(c.wing,true);s.changed=true
  }
  private cursorUI(){
    const {hud,deck}=this.ui,{a,b}=this.comparison!,x=chartX(this.cursor,a.plan.distance)
    const line=deck.querySelector('#setup-cursor-line')
    line?.setAttribute('x1',String(x));line?.setAttribute('x2',String(x))
    const field=deck.querySelector<HTMLInputElement>('[data-dial=cursor]')
    if(field)field.value=String(Math.round(this.cursor))
    const sa=atSetup(a,this.cursor),sb=atSetup(b,this.cursor)
    const timing=sa&&sb?sb.time-sa.time:null
    const data=(f:SetupFrame|undefined)=>f?(this.chart==='clearance'?f.clearance.toFixed(1)+' mm':Math.round(f.speed)+' km/h'):'—'
    textAt(deck.querySelector('#setup-cursor-values'),Math.round(this.cursor)+' m  ·  '+(this.chart==='delta'?timing===null?'Δ —':'Δ '+(timing>0?'+':'')+timing.toFixed(2)+' s':'A '+data(sa)+'   B '+data(sb)))
    const map=hud.querySelector('#setup-map');if(map)map.innerHTML=trackMap(this.selected,this.cursor)
    textAt(hud.querySelector('#setup-map-place'),Math.round(this.cursor)+' m')
    if(this.replay){
      const frame=this.ref?sa:sb
      textAt(hud.querySelector('#garage-kmh'),Math.round(frame?.speed??0)+'')
      textAt(hud.querySelector('#garage-status'),(this.ref?'A':'B')+'  /  '+(frame?.clearance.toFixed(1)??'—')+' mm')
    }
  }
  private pose(){
    const {s}=this.ui,car=s.car,c=this.run?.plan.setup??this.config
    for(const flap of car.flaps)if(!flap.rear)flap.pivot.rotation.z+=c.front*Math.PI/180
    if(this.run||this.replay){
      car.roll(this.run?.distance??this.cursor)
      this.road.update(0,false);return
    }
    car.roll(this.travel);this.road.update(this.travel,s.rig.elevation>0)
  }
  act(id:string,value:string){
    if(id==='metrics'){this.ui.panel.querySelector('#setup-results')?.scrollIntoView({block:'start'});return}
    if(id==='edit-top'){this.ui.panel.scrollTop=0;return}
    if(id==='challenge'){this.begin();return}
    if(id==='run-ab'){this.runReplay();return}
    if(id==='quit'){if(this.run)this.closeRun();if(this.replay)this.closeReplay();this.reset();this.render();return}
    if(id==='save')this.a={...this.c}
    if(id==='load'){this.c={...this.a};this.ref=false}
    if(id==='standard')this.a={...neutral}
    if(id==='route'&&routeFor[value]){this.route=routeFor[value];this.cursor=0}
    if(id==='preset'&&Object.hasOwn(setupPresets,value)){this.c={...setupPresets[value as SetupPreset]};this.ref=false}
    if(id==='assist')this.assisted=value==='1'
    if(id==='reset'){this.ref=false;this.c={...neutral}}
    if(id==='ref')this.ref=value==='1'
    if(id==='chart'&&(value==='speed'||value==='delta'||value==='clearance'))this.chart=value
    if(id!=='ref'&&id!=='chart'&&id!=='assist')this.benchmark()
    this.render()
    if(this.replay)this.replayFrame(0)
  }
  input(id:string,value:string){
    const n=+value
    if(!Number.isFinite(n))return
    if(id==='cursor'){
      this.cursor=n
      if(this.replay){
        this.replay.playing=false
        this.replay.time=atSetup(this.selected,n)?.time??this.selected.frames.at(-1)!.time
        this.replayFrame(0)
      }else{
        const frame=atSetup(this.selected,n)
        if(frame){
          this.speed=Math.max(80,Math.min(350,Math.round(frame.speed)))
          const slider=this.ui.panel.querySelector<HTMLInputElement>('[data-dial=speed]')
          if(slider){slider.value=String(this.speed);level(slider,' km/h')}
        }
        this.updateStatic();this.cursorUI()
      }
      return
    }
    if(id==='speed'){this.speed=n;this.updateStatic();return}
    if(id==='front'||id==='ride'||id==='wing'||id==='stiff'){
      this.c[id]=n/(id==='wing'?100:1);this.ref=false
      this.ui.deck.querySelectorAll<HTMLButtonElement>('[data-act=ref]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value==='0')))
      this.refreshResults()
    }
  }
  tick(dt:number){
    if(this.run)return this.drive(dt)
    if(this.replay)return this.replay.playing?this.replayFrame(dt):false
    this.travel+=dt*this.speed/54
    return true
  }
  dispose(){
    if(this.run)this.closeRun();if(this.replay)this.closeReplay()
    this.road.dispose();this.chassis.dispose()
    delete this.ui.stage.dataset.setupView
  }
}