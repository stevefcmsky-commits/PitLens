import {Controls,challengeDeck,startButton,record} from './challenge'
import {Vector3} from 'three'
import {Rescue,tasks,type Task} from './rescue'
import {sound} from './sound'
import {Chassis} from './chassis'
import {MovingGround} from './lab-air'
import {Recovery,faults,environments,type Environment,incident,atTime,faultTime,sampleMs,type Fault,type PathSample} from './handling'
import {IncidentEffects} from './incident-effects'
import {action,buttons,choice,dial,field,heading,note,numeric,stat,textAt,setPressed,type Experiment,type LabShell} from './lab-view'
import {t} from './ui'

const speeds=['1','.5','.25','.1'] as const
export class Incident implements Experiment{
  private trial?:Rescue
  private task:Task
  private environment:Environment
  private target=0
  private tolerance=0
  private faultName(id:Fault){
    return ({
      wing:t('右前翼脱落','Front wing tip'),
      'rear-wing':t('尾翼整体脱落','Rear wing loss'),
      tyre:t('右前爆胎','RF puncture'),
      floor:t('底板刮碰','Floor strike'),
      brake:t('后制动失压','Rear brake leak'),
      suspension:t('右前悬挂塌陷','RF suspension'),
      drivetrain:t('传动系统卡死','Drivetrain jam')
    })[id]
  }
  private faultMechanism(){
    return ({
      wing:t('失去右前翼片 → 前轴下压力下降、产生非对称气动阻力。观察碳纤维碎片的初速度、翻滚和地面撞击。','Right front tip separates: front load falls and asymmetric drag generates yaw. Track its inherited release speed, tumble and ground contacts.'),
      'rear-wing':t('尾翼整体失效 → 后轴下压力骤降，气动平衡前移。失去后部抓地，高速制动可能失稳。','Rear assembly detaches: rear load collapses and aero balance shifts forward. Reduced rear grip compromises high-speed braking stability.'),
      tyre:t('轮胎快速失压 → 有效半径及抓地力降低；右前轮承受较大阻滞力与滑移。','Rapid pressure loss reduces radius and grip; drag and slip on the failed right-front contact create a yaw imbalance.'),
      floor:t('底板触地 → 车身振动、局部下压力下降。制动时可用的轮胎法向载荷减少。','Floor strike perturbs heave and reduces ground-effect load, leaving less tyre grip during braking.'),
      brake:t('后制动回路压力持续衰减 → 前轴承担主要制动；同样的踏板输入产生更长制动距离。','Rear hydraulic pressure bleeds down: more braking is carried by the front axle, raising stopping distance for the same input.'),
      suspension:t('右前轮支撑失效 → 法向载荷转移、轮端高度下降并产生前束偏差，转向会受到干扰。','Right-front support failure redistributes vertical load, drops the corner and induces toe error, disturbing lateral control.'),
      drivetrain:t('传动系统卡死 → 后轮在没有制动踏板输入时也承受反扭矩；观察持续的后轮滑移。','Drivetrain jam applies resisting torque at the rear axle independently of pedal input. Observe rear-wheel slip even with the pedal released.')
    })[this.fault]
  }
  private failureStats(){
    const wing=this.fault==='wing'||this.fault==='rear-wing'
    if(wing)return field(t('脱落部件 · 刚体','Detached rigid body'),
      '<div class="lab-readout">'+stat('debris-speed',t('对地速度','Ground speed'),'km/h')+
      stat('debris-spin',t('翻滚角速度','Tumble'),'rpm')+stat('debris-distance',t('与车距离','Separation'),'m')+
      stat('debris-hits',t('总碰撞次数','Contacts'),'')+stat('debris-impact',t('最大接触速度','Peak impact'),'m/s')+
      stat('debris-car',t('再碰车身','Car contacts'),'')+'</div>'+
      note('碎片按固定步长积分：实际模型凸支撑点、近似转动惯量、重力、二次气动阻力和接触摩擦。车身碰撞代理只影响碎片，不反向施力给赛车。质量和阻力系数为教学近似。','Fixed-step rigid-body integration uses sampled mesh support points, approximate inertia, gravity, quadratic drag and contact friction. The moving-car collision proxy affects debris only, not the vehicle. Mass and drag coefficients are illustrative.'))
    const extra=this.fault==='suspension'?stat('support',t('右前支撑系数','RF support'),'%')+stat('toe',t('前束偏差','Toe error'),'°'):
      this.fault==='drivetrain'?stat('jam',t('后轴等效阻力','Axle resistance'),'N')+stat('rear-lock',t('最大后轮滑移','Rear slip'),'%'):
      this.fault==='brake'?stat('rear-pressure',t('后回路压力','Rear pressure'),'%')+stat('rear-lock',t('最大后轮滑移','Rear slip'),'%'):
      this.fault==='tyre'?stat('radius',t('有效滚动半径','Rolling radius'),'%')+stat('front-slip',t('右前滑移','RF slip'),'%'):
      stat('loss',t('故障发展','Damage progression'),'%')+stat('balance',t('气动前轴占比','Aero front share'),'%')
    return field(t('故障状态','Failure state'),'<div class="lab-readout">'+extra+'</div>')
  }
  private paintFailure(f:PathSample){
    const panel=this.ui.panel
    const value=(id:string,v:number,d=0)=>textAt(panel.querySelector('[data-stat='+id+']'),v.toFixed(d))
    value('support',f.frontSupport*100);value('toe',f.toe*180/Math.PI,1)
    value('jam',f.drivetrainDrag);value('rear-lock',Math.max(0,f.markRR,f.markRL)*100)
    value('rear-pressure',f.rearPressure*100)
    value('radius',(1-.2*f.loss)*100);value('front-slip',Math.max(0,f.slip)*100)
    value('loss',f.loss*100);value('balance',f.balance,1)
    const body=this.effects.debris
    for(const [id,num,d] of [['speed',body?.speed,0],['spin',body?.spin,0],['distance',body?.separation,2],['hits',body?.hits,0],['impact',body?.impact,2],['car',body?.carHits,0]] as const){
      textAt(panel.querySelector('[data-stat=debris-'+id+']'),num===undefined?'–':num.toFixed(d))
    }
  }
  private envName(id:Environment){
    return id==='dry'?t('干地','Dry'):id==='wet'?t('湿地','Wet'):id==='patch'?t('右侧积水','Puddle'):t('阵风','Gust')
  }
  private trialName(id:Task){
    return id==='box'?t('定点停车','Stop zone'):id==='release'?t('防抱死','Threshold'):t('稳住赛车','Recovery')
  }
  private controls?:Controls
  private review=false
  private follow=false
  private speed:number
  private fault:Fault
  private reaction:number
  private pace:string
  private repeat:boolean
  private free:boolean
  private playing:boolean
  private ms:number
  private frame!:PathSample
  private path!:PathSample[]
  private end=0
  private cooldown=0
  private travel=0
  private chassis:Chassis
  private effects!:IncidentEffects
  private road:MovingGround
  private last=''
  constructor(private ui:LabShell,p:URLSearchParams){
    const {s}=ui
    this.speed=numeric(p,'kmh',250,80,350)
    this.fault=choice(p,'fault',faults,'wing')
    this.environment=choice(p,'weather',environments,'dry')
    this.task=choice(p,'task',tasks,'save')
    this.follow=p.get('follow')==='1'&&(this.fault==='wing'||this.fault==='rear-wing')
    this.reaction=numeric(p,'delay',520,180,1100)
    this.pace=choice(p,'rate',speeds,'.25')
    this.repeat=p.get('loop')!=='0'
    this.free=p.get('free')==='1'
    this.playing=p.get('stop')!=='1'
    this.chassis=new Chassis(s.car)
    this.road=new MovingGround(s.scene)
    this.rebuild()
    this.ms=this.free?0:numeric(p,'ms',0,0,this.end)
    this.travel=numeric(p,'run',0,-50,1e9)
    this.reset()
    s.beforeRender=()=>this.pose()
  }
  private rebuild(){
    const car=this.ui.s.car
    const front=car.specimen('front-wheels')!.center
    const rear=car.specimen('rear-wheels')!.center
    this.path=incident(this.speed,this.fault,this.reaction/1000,rear.x-front.x,2*Math.abs(front.z),2*Math.abs(rear.z),rear.x,this.environment)
    this.end=sampleMs*(this.path.length-1)
    this.target=this.tolerance=0
    this.effects?.dispose()
    this.effects=new IncidentEffects(this.ui.s,this.fault,this.path)
  }
  settings(){return {weather:this.environment,task:this.task,kmh:this.speed,fault:this.fault,delay:this.reaction,rate:this.pace,loop:+this.repeat,ms:Math.round(this.ms),stop:+!this.playing,free:+this.free,follow:+this.follow,run:+this.travel.toFixed(4)}}
  reset(){
    const s=this.ui.s
    s.setView('hero')
    // The failed tyre and endplate are on the driver's right (-Z).
    Object.assign(s.desired,{yaw:-2.38,elevation:.35,zoom:.93})
    Object.assign(s.rig,s.desired)
    this.setFollow(this.follow)
  }
  private setFollow(active:boolean){
    const s=this.ui.s
    this.follow=active&&(this.fault==='wing'||this.fault==='rear-wing')
    if(this.follow){
      s.fixedCamera=(camera,aspect)=>{
        const at=this.frame&&this.effects.debrisPosition(this.frame)
        if(!at)return
        const scale=this.fault==='rear-wing'?1.45:.76
        camera.near=.018;camera.far=120
        camera.fov=aspect<1?48:39
        camera.position.copy(at).add(new Vector3(2.25,1.18,-2.65).multiplyScalar(scale))
        camera.lookAt(at.x,Math.max(.10,at.y),at.z)
      }
    }else{
      s.fixedCamera=undefined
      this.road.follow(0)
    }
    this.ui.panel.querySelector('[data-act=debris-camera]')?.setAttribute('aria-pressed',String(this.follow))
    s.changed=true
  }
  private startTrial(){
    this.controls?.dispose()
    this.setFollow(false)
    const {s,deck}=this.ui
    const front=s.car.specimen('front-wheels')!.center,rear=s.car.specimen('rear-wheels')!.center
    const run=new Recovery(this.speed,this.fault,rear.x-front.x,2*Math.abs(front.z),2*Math.abs(rear.z),rear.x,this.environment)
    // Set a reachable mark using the same car, damage and road. Reaction
    // delay for the benchmark stays fixed regardless of the replay slider.
    if(this.task==='box'){
      const ref=incident(this.speed,this.fault,.54,rear.x-front.x,2*Math.abs(front.z),2*Math.abs(rear.z),rear.x,this.environment)
      this.target=Math.round(ref.at(-1)!.x-ref[faultTime/sampleMs].x)
    }
    this.trial=new Rescue(run,undefined,this.task,this.target)
    this.tolerance=this.task==='box'?this.trial.tolerance:0
    this.controls=new Controls(deck)
    this.path=run.frames
    this.effects.dispose()
    this.effects=new IncidentEffects(s,this.fault,this.path)
    this.end=this.ms=faultTime
    this.travel=-run.last.travel
    this.playing=this.free=this.review=false
    this.controls.clear()
    s.setView('rear')
    Object.assign(s.desired,{yaw:Math.PI/2,elevation:.57,zoom:.78,y:.36})
    Object.assign(s.rig,s.desired)
    sound.start()
    this.render()
  }
  private renderTrial(){
    const {panel,hud,deck}=this.ui
    const r=this.trial!
    const fault=this.faultName(this.fault)+' · '+this.envName(this.environment)
    const goal=this.task==='box'?t('停在绿框内 ','Stop in the green zone ')+this.target+' ± '+this.tolerance+' m':
      this.task==='release'?t('让完好的车轮累计抱死不超过 0.45 秒。点刹恢复抓地力。','Keep intact wheels locked for less than 0.45 s. Modulate braking.'):
      t('警报亮起后刹车，用小幅转向让车停在白线内。','Brake on the alarm. Use small corrections to stay inside the lines.')
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state">RECOVERY　/　${this.speed}</span><b>${fault}</b></div>
      <div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div>
      <div class="trial-call" role="status"></div>`
    panel.innerHTML=heading('05   /   RECOVERY',this.trialName(this.task),goal)+
      `<div class="lab-readout">${stat('reaction',t('反应','Reaction'),'ms')}${stat('run',t('行程','Travel'),'m')}
       ${stat('offset',t('横向偏移','Deviation'),'m')}${stat('yaw',t('偏航','Yaw'),'°')}
       ${stat('pedal',t('制动','Brake'),'%')}${stat('g',t('减速度','Deceleration'),'g')}
       ${stat('lock',t('抱死时长','Lock-up'),'s')}${stat('temp',t('右前胎温','RF tread'),'°C')}</div>
       <div class="trial-bar"><i></i></div><div class="trial-detail"></div>`+
      this.failureStats()+note('A / D 或方向键转向，S 或空格制动。手柄使用左摇杆和左扳机。评分考虑反应、偏移、制动距离和抱死。','A/D or arrows to steer, S or Space to brake. Gamepad uses left stick and LT. Score includes reaction, deviation, distance and lock-ups.')
    deck.innerHTML=challengeDeck(false)
    panel.scrollTop=0
    if(r.result)this.finish()
    this.paintTrial()
  }
  private paintTrial(){
    const {hud,panel,s}=this.ui
    const r=this.trial!,f=this.frame=r.run.last
    this.ms=this.end=r.time
    this.setPose(f)
    this.paintFailure(f)
    const value=(id:string,n:string)=>textAt(panel.querySelector('[data-stat='+id+']'),n)
    value('reaction',r.reaction<0?'–':String(r.reaction))
    value('run',r.distance.toFixed(1));value('offset',f.z.toFixed(2));value('yaw',(f.yaw*180/Math.PI).toFixed(1))
    value('pedal',String(Math.round(f.braking*100)));value('g',(f.decel/9.81).toFixed(2))
    value('lock',r.lock.toFixed(2));value('temp',String(Math.round(f.temp)))
    panel.querySelector<HTMLElement>('.trial-bar i')!.style.transform='scaleX('+Math.min(1,r.peak/1.32)+')'
    textAt(hud.querySelector('#garage-kmh'),(f.v*3.6).toFixed(1))
    if(r.result)return
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    const offset=f.z+f.yaw*Math.max(2,f.v*.34)+.24*f.side
    call.dataset.tone=r.waiting?'':r.reaction<0||Math.abs(offset)>.85?'warn':''
    textAt(call,r.waiting?t('等待警报 · 暂勿制动','Stand by · Do not brake'):r.reaction<0?t('故障！立即制动','FAILURE · BRAKE'):
      offset>.28?t('向右轻修　→','Correct right →'):offset<-.28?t('←　向左轻修','← Correct left'):t('保持直线','Hold your line'))
    textAt(panel.querySelector('.trial-detail'),r.waiting?t('故障时机随机，提前制动会判抢刹。','Onset varies each run. Braking early ends the attempt.'):
      this.task==='box'?t('距离目标 ','To target ')+(this.target-r.distance).toFixed(1)+' m　± '+this.tolerance+' m':
      this.task==='release'&&f.lock>.8?t('松开刹车 · 恢复滚动','Ease off · Unlock the wheels'):
      r.peak>1.32?t('已越过白线，继续尝试停稳。','Outside the lane. Try to stop safely.'):
      f.lock>.8?t('车轮抱死，稍松刹车恢复转向。','Wheel locked. Ease the brake to regain steering.'):t('制动时留出横向抓地力。','Leave lateral grip for steering.'))
    s.changed=true
  }
  private finish(){
    const {panel,hud,deck}=this.ui,r=this.trial!
    const won=r.result==='stopped'
    const label=won?t('成功停稳','Under control'):r.result==='miss'?t('错过停车区','Missed the zone'):r.result==='locked'?t('抱死超时','Locked too long'):r.result==='early'?t('抢刹','Too early'):r.result==='outside'?t('越过白线','Outside lane'):r.result==='spin'?t('失控','Spin'):t('未及时停车','Too late')
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    call.dataset.tone=won?'win':'warn'
    textAt(call,label)
    const best=won?record('rescue-'+this.task+'-'+this.environment+'-'+this.fault+'-'+this.speed,r.score):0
    textAt(panel.querySelector('.trial-detail'),won?
      t('历史最佳 ','Personal best ')+best+' / 100　·　'+t('最大偏移 ','Max shift ')+r.peak.toFixed(2)+' m':
      r.result==='miss'?(r.distance>this.target?t('超过目标 ','Long by '):t('距离目标还差 ','Short by '))+Math.abs(r.distance-this.target).toFixed(1)+' m':
      r.result==='locked'?t('抱死 ','Locked for ')+r.lock.toFixed(2)+t(' 秒，尝试短按并提前松刹车。',' s. Use shorter inputs and release sooner.'):
      r.result==='early'?t('等警报亮起再按制动。','Wait for the red alert.'):
      r.result==='late'?t('停车时限 ','Stop limit ')+((r.limit-faultTime)*.001).toFixed(1)+' s':
      t('峰值偏移 ','Peak deviation ')+r.peak.toFixed(2)+t(' m。缩短修正动作，避免持续打满方向。',' m. Use shorter steering corrections.'))
    deck.innerHTML=`<div class="trial-result"><strong>${r.score} / 100</strong>
      ${r.result==='early'?'':action('review',t('回看','Replay'))}
      ${action('quit',t('退出','Exit'))}${startButton(t('重试','Retry'))}</div>`
    sound.stopEngine()
    sound.click(won?'lock':'mode')
  }
  private runTrial(dt:number){
    const r=this.trial!
    if(r.result||!this.controls?.sample())return false
    const waiting=r.waiting
    if(waiting)this.travel+=r.run.last.v*dt
    r.advance(dt*1000,this.controls.brake,this.controls.steer)
    if(waiting&&!r.waiting)sound.fitting(this.fault==='wing'?'latch':'engage',.72)
    this.paintTrial()
    if(r.result)this.finish()
    else sound.engine(Math.min(11300,2800+r.run.last.v*101),waiting?.58:0,1,false,r.run.car)
    return true
  }
  render(){
    if(this.trial){this.renderTrial();return}
    const {panel,hud,deck}=this.ui
    hud.innerHTML=`<div class="lab-stamp"><div class="lab-state"></div><b id="garage-status"></b></div><div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div><div class="lab-hint" id="brake-status"></div>`
    panel.innerHTML=heading('05   /   INCIDENT',t('事故模拟','Incident study'),t('选择故障和反应时间。自动演示会跑到停车，试跑时由你选择触发时机。','Watch the complete stop or start a free run and choose when the failure happens.'))+
      field(t('故障类型','Failure'),buttons('fault',faults.map(f=>[f,this.faultName(f)]),this.fault))+
      '<p class="lab-note">'+this.faultMechanism()+'</p>'+((this.fault==='wing'||this.fault==='rear-wing')?action('debris-camera',t('跟拍碎片','Follow debris'),'Camera',this.follow):'')+
      field(t('赛道条件','Track'),buttons('weather',environments.map(e=>[e,this.envName(e)]),this.environment))+
      field(t('救车目标','Challenge'),buttons('task',tasks.map(a=>[a,this.trialName(a)]),this.task))+
      startButton(t('挑战救车','Try a recovery'))+
      dial('speed',t('初速度','Entry speed'),80,350,this.speed,' km/h',5)+
      dial('reaction',t('制动反应时间','Brake reaction'),180,1100,this.reaction,' ms',10)+
      buttons('rate',speeds.map((v,i)=>[v,['1×','1/2','1/4','1/10'][i]]),this.pace)+
      `<div class="lab-readout">${stat('down',t('下压力','Downforce'),'N')}${stat('drag',t('总阻力','Resistance'),'N')}
      ${stat('a',t('横向偏移','Lateral shift'),'m')}${stat('b',t('偏航角','Yaw'),'°')}
      ${stat('distance',t('故障后行程','Since impact'),'m')}${stat('decel',t('减速度','Deceleration'),'g')}</div>`+
      `<div class="lab-options">${action('loop',t('循环演示','Auto repeat'),undefined,this.repeat)}${action('reset',t('重演','Restart'),'RotateCcw')}</div>`+
      this.failureStats()+
      note('按模型轴距与轮距推演，质量假设为 806 kg。制动、抓地力与损伤参数为演示设定，非真实事故重建。','Estimated from model dimensions, assumed 806 kg mass and illustrative grip and damage. Not a reconstruction of an actual crash.')
    deck.innerHTML=`<button data-act="play"></button>
      <label class="lab-timeline"><div><output></output><span></span></div><input aria-label="ms" type="range" data-dial="ms" min="0" max="${this.end}"></label><button data-act="free"></button>`
    if(this.review){
      panel.querySelector('.lab-intro p')!.textContent=t('正在回看本次救车。拖动时间轴复盘制动和修正，记录仅保留在本次页面。','Replay your own inputs using the timeline. This attempt is local to the page.')
      panel.querySelectorAll('.range,.lab-field').forEach(e=>e.remove())
      deck.querySelector('[data-act=free]')!.setAttribute('data-act','quit')
      textAt(deck.querySelector('[data-act=quit]'),t('退出回看','End replay'))
    }
    this.last=''
    this.update()
  }
  private update(){
    const {panel,deck,hud}=this.ui
    const f=this.frame=atTime(this.path,this.ms)
    const set=(k:string,v:number,d=0)=>textAt(panel.querySelector('[data-stat='+k+']'),v.toFixed(d))
    set('down',f.down);set('drag',f.drag);set('a',f.z,2);set('b',f.yaw*180/Math.PI,2)
    set('distance',Math.max(0,f.travel-this.path[faultTime/sampleMs].travel),1)
    set('decel',f.decel/9.81,2)
    textAt(hud.querySelector('#garage-kmh'),(f.v*3.6).toFixed(1))
    const name=this.faultName(this.fault)+' · '+this.envName(this.environment)+
      (this.fault==='brake'?t(' · 后压 ',' · Rear ')+Math.round(f.rearPressure*100)+'%':'')+
      (this.environment==='gust'?' · '+f.crosswind.toFixed(1)+' m/s':'')
    textAt(hud.querySelector('#garage-status'),this.free?t('自由试跑','Free run'):!f.v?t('已停稳','Stopped'):f.braking?t('制动修正','Correcting'):f.a?name:t('接近故障点','Approach'))
    textAt(hud.querySelector('#brake-status'),this.free?t('按空格暂停，点「触发事故」开始','Press Space to pause, Trigger to start'):f.a?name+'  ·  '+Math.round(f.braking*100)+t('% 制动','% brake'):'')
    const clock=deck.querySelector('input')!
    if(!this.playing){
      clock.max=String(this.end);clock.value=String(this.ms)
      clock.style.setProperty('--play',this.ms/this.end*100+'%')
    }
    textAt(deck.querySelector('output'),this.free?'∞':(this.ms/1000).toFixed(3)+' s')
    const mode=[this.playing,this.free,this.pace,this.repeat,this.end].join()
    if(mode!==this.last){
      this.last=mode
      clock.hidden=this.playing||this.free
      deck.querySelector('.lab-timeline')!.classList.toggle('running',clock.hidden)
      textAt(deck.querySelector('.lab-timeline span'),this.free?t('不限时','Open run'):this.playing?this.repeat?t('循环演示','Repeat'):t('单次演示','Single run'):(this.end/1000).toFixed(3)+' s')
      textAt(deck.querySelector('[data-act=play]'),this.playing?t('暂停','Pause'):t('播放','Play'))
      const trigger=deck.querySelector<HTMLButtonElement>('[data-act=free]')!
      trigger?.setAttribute('aria-pressed',String(this.free))
      textAt(trigger,this.free?t('触发事故','Trigger'):t('自由试跑','Free run'))
      textAt(hud.querySelector('.lab-state'),'INCIDENT   /   '+(+this.pace)+'×')
      panel.querySelector('[data-act=loop]')!.setAttribute('aria-pressed',String(this.repeat))
    }
    this.setPose(f)
  }
  private setPose(f:PathSample){
    const {s}=this.ui
    const flat=this.fault==='tyre'?f.loss:0
    const collapse=this.fault==='suspension'?f.loss:0
    this.chassis.frontRightDrop=flat*.081+collapse*.132
    this.chassis.heave=f.compression*.00078+flat*.009-f.vertical*.42
    this.chassis.roll=-.017*flat-.029*collapse+f.vertical*.46+Math.max(-.022,Math.min(.022,f.rate*f.v*.00071))
    this.chassis.pitch=Math.min(.014,f.decel*.00031)+flat*.007
    s.car.steer(-f.steer/.3)
    if(collapse)for(const w of s.car.wheels)if(w.pivot.position.x<0&&w.pivot.position.z<0){
      w.pivot.rotation.y+=f.toe;if(w.brake)w.brake.rotation.y=w.pivot.rotation.y
    }
    s.changed=true
  }
  private pose(){
    const {s}=this.ui,f=this.frame
    this.road.update(f.x+this.travel,s.rig.elevation>0)
    this.road.shift(-f.z)
    this.road.follow(this.follow?this.effects.debrisPosition(f)?.x??0:0)
    const at=f.x-this.path[faultTime/sampleMs].x
    this.road.lane(this.free?0:f.x,this.environment==='patch'?2:this.environment==='wet'?1:0,this.target-at,
      this.trial?.waiting||this.free?0:this.tolerance)
    for(const w of s.car.wheels){
      const {x,z}=w.pivot.position
      const travel=x<0?(z<0?f.flatTravel:f.fl):(z<0?f.rr:f.rl)
      w.spin.rotation.z=(travel+this.travel)/w.radius%(Math.PI*2)
    }
    s.car.root.rotation.y=s.shadow.rotation.y=f.yaw
    s.car.root.updateMatrixWorld(true)
    this.effects.update(f,this.ms)
    this.paintFailure(f)
  }
  private restart(){
    this.ms=this.cooldown=this.travel=0
    this.playing=true
  }
  act(id:string,value:string){
    if(id==='challenge'){this.startTrial();return}
    if(id==='quit'||id==='review'||id==='reset'&&this.review){
      this.controls?.dispose();this.controls=undefined
      this.trial=undefined;this.review=id==='review'
      sound.stopEngine()
      if(!this.review)this.rebuild()
      this.reset();this.restart();this.render()
      return
    }
    if(this.trial)return
    if(id==='debris-camera'){this.setFollow(!this.follow);return}
    if(id==='task'){this.task=value as Task;setPressed(this.ui.panel,id,value);return}
    if(id==='weather'){
      this.environment=value as Environment
      this.rebuild();this.restart();this.render();return
    }
    if(id==='free'){
      this.travel+=this.frame.travel
      this.free=!this.free
      this.ms=this.free?0:faultTime
      this.travel-=this.path[this.ms/sampleMs].travel
      this.playing=true;this.cooldown=0
    }
    if(id==='fault'||id==='reset'){
      if(id==='fault'){this.setFollow(false);this.fault=value as Fault;this.rebuild()}
      if(id==='reset')this.free=false
      this.restart();this.render();return
    }
    if(id==='loop')this.repeat=!this.repeat
    if(id==='rate'){this.pace=value;setPressed(this.ui.panel,'rate',value)}
    if(id==='play'){
      if(!this.playing&&this.ms>=this.end)this.restart()
      else this.playing=!this.playing
    }
    this.update()
  }
  key(e:KeyboardEvent){
    if(this.trial){
      if(e.code==='Escape'){this.act('quit','');return true}
      if(this.trial.result&&e.code==='KeyR'){this.startTrial();return true}
      return this.controls?.key(e)??false
    }
    if((e.target as HTMLElement).matches('input,select')||e.code!=='Space')return false
    if(!e.repeat)this.act('play','')
    return true
  }
  input(id:string,value:string,commit:boolean){
    if(id==='ms'){this.ms=+value;this.playing=false;this.free=false;this.cooldown=0}
    if(id==='speed'||id==='reaction'){
      if(!commit)return
      if(id==='speed')this.speed=+value
      else this.reaction=+value
      this.rebuild()
      this.restart()
    }
    this.update()
  }
  tick(dt:number){
    if(this.trial)return this.runTrial(dt)
    if(!this.playing)return false
    if(this.free)this.travel+=dt*(+this.pace)*this.speed/3.6
    else if(this.ms>=this.end){
      this.cooldown+=dt
      if(!this.repeat)this.playing=false
      else if(this.cooldown>1.6)this.restart()
      else return false
    }else this.ms=Math.min(this.end,this.ms+1000*dt*(+this.pace))
    this.update()
    return true
  }
  dispose(){
    const {s}=this.ui
    this.controls?.dispose()
    if(this.trial)sound.stopEngine()
    this.setFollow(false)
    this.effects.dispose();this.road.dispose();this.chassis.dispose()
    s.car.root.rotation.y=s.shadow.rotation.y=0
  }
}
