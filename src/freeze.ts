import {type Part} from './car'
import {Chassis} from './chassis'
import {MovingGround,Tracers} from './lab-air'
import {action,buttons,choice,field,heading,note,numeric,setPressed,stat,textAt,type Experiment,type LabParams,type LabShell} from './lab-view'
import {ContinuousRun,flying,type Capture} from './moment'
import {wheelRPM} from './rolling'
import {icon,t} from './ui'

const details=['car','v6','brakes','front-suspension','gearbox','floor'] as const
type Detail=typeof details[number]
const rates=['1','.1','.01','.002'] as const
const names=()=>[t('整车','Car'),'V6',t('前制动','Brake'),t('前悬架','Suspension'),t('变速箱','Gears'),t('底板 · 底视','Floor · below')]
const paceLabels=['1×','1/10','1/100','1/500']
const stepMs=.1
export class Freeze implements Experiment{
  private moment:ContinuousRun
  private windowStart=0
  private start:Capture
  private captured:boolean
  private time:number
  private playing:boolean
  private pace:string
  private view:Detail
  private xray:boolean
  private flow:boolean
  private air:Tracers
  private ground:MovingGround
  private chassis:Chassis
  private cut=true
  private exposure:number
  private lastKey=''
  constructor(private ui:LabShell,config:URLSearchParams){
    const s=ui.s
    this.exposure=s.renderer.toneMappingExposure
    this.cut=config.get('cut')!=='0'
    s.beforeRender=()=>{
      if(this.view==='v6'&&this.cut)s.car.assemblies.uncover('v6',['covers','case','manifold','heads','intake','cooler','injection'])
      this.ground.update(this.moment.sample(this.time).distance,!s.solo&&s.rig.elevation>0)
    }
    this.captured=config.get('capture')==='1'
    this.start=this.captured?{
      speed:numeric(config,'kmh',300,0,450),gear:config.get('gear')==='-1'?-1:Math.round(numeric(config,'gear',8,1,8)),rpm:numeric(config,'rpm',11000,0,12000),
      steer:numeric(config,'steer',0,-1,1),wing:numeric(config,'opening',0,0,1),travel:numeric(config,'travel',0,-1e8,1e8),
      pitch:numeric(config,'pitch',0,-.025,.025),roll:numeric(config,'roll',0,-.02,.02),heave:numeric(config,'heave',0,-.03,.03)
    }:flying(s.car.team.id)
    this.moment=new ContinuousRun(s.car.team.id,this.captured?this.start:undefined)
    this.time=numeric(config,'ms',110,0,1e12)
    this.windowStart=Math.max(0,Math.round(this.time)-2200)
    this.playing=config.get('paused')!=='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
    this.pace=choice(config,'rate',rates,'.1')
    this.view=choice(config,'focus',details,'car')
    this.xray=config.get('xray')==='1'
    this.flow=config.get('flow')==='1'
    this.chassis=new Chassis(s.car)
    this.air=new Tracers(s.scene)
    this.air.car(s.car.grid!)
    this.ground=new MovingGround(s.scene)
    this.reset()
  }
  settings(){
    const values:LabParams={ms:+this.time.toFixed(1),paused:1,rate:this.pace,focus:this.view,flow:+this.flow,xray:+this.xray,cut:+this.cut}
    if(this.captured){
      const f=this.start
      Object.assign(values,{capture:1,kmh:f.speed,gear:f.gear,rpm:f.rpm,steer:f.steer,opening:f.wing,travel:f.travel,pitch:f.pitch,heave:f.heave,roll:f.roll})
    }
    return values
  }
  reset(){
    const s=this.ui.s
    const key=this.view==='car'?undefined:this.view
    s.solo=!!key
    s.ghost=!key&&this.xray
    s.active=key
    s.only=false;s.layer=''
    s.targetSplit=s.split=0
    s.setView(key==='floor'?'under':'hero')
    if(!key)Object.assign(s.desired,{yaw:-.59,elevation:.26,zoom:.93})
    if(key==='floor')s.desired.zoom*=1.59
    if(key==='front-suspension')s.desired.zoom*=1.18
    if(key==='v6')Object.assign(s.desired,{yaw:-.35,elevation:.25,zoom:s.desired.zoom*1.16})
    s.renderer.toneMappingExposure=key==='floor'?2.55:key==='front-suspension'?1.75:this.exposure
    Object.assign(s.rig,s.desired)
    this.apply()
  }
  render(){
    const {hud,deck,panel}=this.ui
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state"></span><b id="moment-phase"></b></div>
      <div class="lab-scope"><strong id="moment-speed"></strong>KM/H <span id="moment-gear"></span></div>
      <div class="freeze-actions"><button data-act="whole" ${this.view==='car'?'hidden':''}>${icon('RotateCcw',14)}${t('回到整车','Whole car')}</button>
      <button data-act="cut" class="lab-cut" aria-pressed="${this.cut}" ${this.view==='v6'?'':'hidden'}>${icon('Layers',14)}${t('露出活塞','Expose pistons')}</button></div>
      <div class="lab-hint">${t('空格 暂停 / 继续　·　← → 逐帧　·　拖动环视','Space to pause or resume　·　← → Step　·　Drag to orbit')}</div>`
    const explain=this.captured?t('已保留试车瞬间。往后拖动，查看从此状态推演的运动。','Captured on the test rig. Drag forward to simulate from this state.'):
      t('连续行驶，交替入弯和加速。暂停后逐帧查看。仅选择「底板」时切到底视，观察车底结构。','Continuous run with alternating corners. Pause to scrub. Only Floor switches to the underside.')
    panel.innerHTML=heading('01   /   TIME STUDY',t('时间冻结','Freeze time'),explain)+
      field(t('观察位置','Inspect'),`<div class="freeze-parts lab-options">${details.map((v,i)=>action('inspect',names()[i],undefined,this.view===v,v)).join('')}</div>`)+
      field(t('播放速度','Playback speed'),`<div class="freeze-pace">${buttons('rate',rates.map((v,i)=>[v,paceLabels[i]]),this.pace)}</div>`)+
      `<div class="lab-options">${action('air',t('气流','Airflow'),'Wind',this.flow)}${action('xray',t('透视车壳','X-ray'),'Layers',this.xray)}</div>
      <div class="lab-readout">
        ${stat('rpm',t('曲轴','Crankshaft'),'rpm')}${stat('wheel',t('前轮','Front wheel'),'rpm')}
        ${stat('pitch',t('车身俯仰差','Axle travel Δ'),'mm')}${stat('turn',t('曲轴相位','Crank phase'),'°')}
      </div>`+
      (this.captured?action('standard',t('载入高速制动演示','Load high-speed run'),'RotateCcw'):'')+
      note('运动由试车模型推演。烟迹沿该车的预计算流场移动，机构为原理示意。','Simulated dynamics with tracers in this model’s precomputed airflow. Internal mechanisms are illustrative.')
    deck.innerHTML=`<div class="lab-transport">
      <button data-act="prev" aria-label="${t('后退一帧','Previous frame')}">${icon('StepBack',17)}</button>
      <button data-act="play"></button>
      <button data-act="next" aria-label="${t('前进一帧','Next frame')}">${icon('StepForward',17)}</button></div>
      <div class="lab-timeline"><div><output id="moment-time"></output><span id="time-mode"></span></div>
      <input data-dial="ms" type="range" min="0" max="5000" step="${stepMs}" aria-label="${t('模拟时间，毫秒','Time in milliseconds')}"></div>
      <button data-act="restart" aria-label="${t('从头开始','Restart')}">${icon('RotateCcw',15)}<span>${t('重置','Reset')}</span></button>`
    this.lastKey=''
    this.sync()
  }
  private apply(){
    const {s}=this.ui,frame=this.moment.sample(this.time)
    const {car}=s
    car.roll(frame.travel);car.steer(frame.steer)
    car.assemblies.discAngle=frame.travel/car.frontRadius
    Object.assign(this.chassis,{heave:frame.heave,pitch:frame.pitch,roll:frame.roll})
    s.angle=frame.theta
    s.setWing(frame.wing,true)
    this.air.update(frame.distance,frame.wing,!s.solo&&this.flow,!this.xray?.38:.16)
    s.changed=true
  }
  private sync(){
    const {panel,hud,deck,s}=this.ui
    const cover=hud.querySelector<HTMLButtonElement>('.lab-cut')!
    hud.querySelector<HTMLButtonElement>('[data-act=whole]')!.hidden=this.view==='car'
    cover.hidden=this.view!=='v6'
    cover.setAttribute('aria-pressed',String(this.cut))
    const f=this.moment.sample(this.time)
    const set=(id:string,v:string)=>textAt(panel.querySelector('[data-stat="'+id+'"]'),v)
    set('rpm',String(Math.round(f.rpm)))
    set('wheel',String(Math.round(wheelRPM(f.speed,s.car.frontRadius))))
    set('pitch',(f.pitch*2000).toFixed(1))
    set('turn',(f.theta*180/Math.PI%720).toFixed(1))
    textAt(hud.querySelector('#moment-speed'),f.speed.toFixed(1))
    textAt(hud.querySelector('#moment-gear'),' · '+(f.gear<0?'R':'G'+f.gear))
    const clock=deck.querySelector<HTMLInputElement>('[data-dial=ms]')!
    if(!this.playing){
      if(this.time<this.windowStart||this.time>this.windowStart+5000)this.windowStart=Math.max(0,Math.round(this.time)-2200)
      clock.min=String(this.windowStart)
      clock.max=String(this.windowStart+5000)
      clock.value=String(this.time)
      clock.style.setProperty('--play',((this.time-this.windowStart)/50)+'%')
    }
    textAt(deck.querySelector('#moment-time'),this.time.toFixed(1)+' ms')
    const phaseMs=this.moment.phase(this.time)
    const phase=this.view!=='car'?names()[details.indexOf(this.view)]:
      this.start.speed<=100&&this.time===phaseMs?t('加速','Acceleration'):phaseMs<410?t('直道','Straight'):
      phaseMs<950?t('制动','Braking'):phaseMs<1520?t('转向入弯','Turn-in'):t('回到油门','Throttle')
    textAt(hud.querySelector('#moment-phase'),phase)
    const key=[this.playing,this.pace,this.time===0].join()
    if(this.lastKey!==key){
      this.lastKey=key
      const play=deck.querySelector<HTMLButtonElement>('[data-act=play]')!
      const status=hud.querySelector<HTMLElement>('.lab-state')!
      play.innerHTML=icon(this.playing?'Pause':'Play',20)
      play.setAttribute('aria-label',this.playing?t('暂停','Pause'):t('播放','Play'))
      play.setAttribute('aria-pressed',String(this.playing))
      status.classList.toggle('paused',!this.playing)
      textAt(status,(this.playing?'PLAY  ·  ':'HOLD  ·  ')+paceLabels[rates.indexOf(this.pace as typeof rates[number])])
      deck.querySelector<HTMLButtonElement>('[data-act=prev]')!.disabled=this.time===0
      clock.hidden=this.playing
      deck.querySelector('.lab-timeline')!.classList.toggle('running',this.playing)
      textAt(deck.querySelector('#time-mode'),this.playing?t('∞  连续行驶','∞  Continuous'):t('0.1 ms / 帧','0.1 ms / step'))
    }
  }
  private seek(ms:number){
    this.playing=false
    this.time=Math.max(0,Math.round(ms*10)/10)
    this.apply();this.sync()
  }
  act(id:string,value:string){
    const panel=this.ui.panel
    if(id==='cut')this.cut=!this.cut
    if(id==='play'){
      if(this.playing)this.windowStart=Math.max(0,Math.round(this.time)-2200)
      this.playing=!this.playing
    }
    if(id==='restart'){this.time=0;this.windowStart=0}
    if(id==='prev'||id==='next')this.seek(this.time+(id==='prev'?-stepMs:stepMs))
    if(id==='rate'){
      this.pace=value
      setPressed(panel,id,value)
    }
    if(id==='whole'){this.act('inspect','car');return}
    if(id==='inspect'){
      this.view=value as Detail;this.reset()
      setPressed(panel,id,this.view)
    }
    if(id==='air'||id==='xray'){
      if(this.view!=='car'){
        this.view='car'
        if(id==='air')this.flow=true
        else this.xray=true
        setPressed(panel,'inspect',this.view)
        this.reset()
      }else if(id==='air')this.flow=!this.flow
      else this.xray=!this.xray
      this.ui.s.ghost=this.xray
      panel.querySelector('[data-act="'+id+'"]')!.setAttribute('aria-pressed',String(id==='air'?this.flow:this.xray))
    }
    if(id==='standard'){this.ui.show({name:'freeze'});return}
    this.apply();this.sync()
  }
  input(id:string,value:string){if(id==='ms')this.seek(+value)}
  key(e:KeyboardEvent){
    if((e.target as HTMLElement).matches('select,input:not([type=range])'))return false
    if(e.code==='Space'){
      if(!e.repeat)this.act('play','')
      return true
    }
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      this.seek(this.time+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:stepMs))
      return true
    }
    return false
  }
  select(part:Part){
    // The floor extends under almost every opening in the bodywork.
    // Keep its inverted camera exclusive to the explicit floor button.
    if(this.view!=='car'||part==='floor')return
    const target=part==='front-wheels'?'brakes':part==='engine-cover'?'v6':part==='rear-wheels'?'gearbox':part
    if(details.some(k=>k===target))this.act('inspect',target)
  }
  tick(dt:number){
    if(!this.playing)return false
    this.time+=dt*1000*Number(this.pace)
    this.apply();this.sync()
    return true
  }
  dispose(){
    this.ui.s.renderer.toneMappingExposure=this.exposure
    this.ui.s.car.assemblies.discAngle=undefined
    this.air.dispose();this.ground.dispose();this.chassis.dispose()
  }
}
