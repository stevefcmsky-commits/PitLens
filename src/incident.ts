import {Chassis} from './chassis'
import {MovingGround} from './lab-air'
import {incident,atTime,faultTime,sampleMs,type Fault,type PathSample} from './handling'
import {IncidentEffects} from './incident-effects'
import {action,buttons,choice,dial,field,heading,note,numeric,stat,textAt,setPressed,type Experiment,type LabShell} from './lab-view'
import {t} from './ui'

const speeds=['1','.5','.25','.1'] as const
export class Incident implements Experiment{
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
    this.fault=choice(p,'fault',['wing','floor','tyre'] as const,'wing')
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
    this.path=incident(this.speed,this.fault,this.reaction/1000,rear.x-front.x,2*Math.abs(front.z),2*Math.abs(rear.z),rear.x)
    this.end=sampleMs*(this.path.length-1)
    this.effects?.dispose()
    this.effects=new IncidentEffects(this.ui.s,this.fault,this.path)
  }
  settings(){return {kmh:this.speed,fault:this.fault,delay:this.reaction,rate:this.pace,loop:+this.repeat,ms:Math.round(this.ms),stop:+!this.playing,free:+this.free,run:+this.travel.toFixed(4)}}
  reset(){
    const s=this.ui.s
    s.setView('hero')
    // The failed tyre and endplate are on the driver's right (-Z).
    Object.assign(s.desired,{yaw:-2.38,elevation:.35,zoom:.93})
    Object.assign(s.rig,s.desired)
  }
  render(){
    const {panel,hud,deck}=this.ui
    hud.innerHTML=`<div class="lab-stamp"><div class="lab-state"></div><b id="garage-status"></b></div><div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div><div class="lab-hint" id="brake-status"></div>`
    panel.innerHTML=heading('05   /   INCIDENT',t('事故模拟','Incident study'),t('选择故障和反应时间。自动演示会跑到停车，试跑时由你选择触发时机。','Watch the complete stop or start a free run and choose when the failure happens.'))+
      field(t('故障类型','Failure'),buttons('fault',[['wing',t('前翼脱落','Wing loss')],['tyre',t('右前爆胎','Puncture')],['floor',t('底板受损','Floor')]],this.fault))+
      dial('speed',t('初速度','Entry speed'),80,350,this.speed,' km/h',5)+
      dial('reaction',t('制动反应时间','Brake reaction'),180,1100,this.reaction,' ms',10)+
      buttons('rate',speeds.map((v,i)=>[v,['1×','1/2','1/4','1/10'][i]]),this.pace)+
      `<div class="lab-readout">${stat('down',t('下压力','Downforce'),'N')}${stat('drag',t('总阻力','Resistance'),'N')}
      ${stat('a',t('横向偏移','Lateral shift'),'m')}${stat('b',t('偏航角','Yaw'),'°')}
      ${stat('distance',t('故障后行程','Since impact'),'m')}${stat('decel',t('减速度','Deceleration'),'g')}</div>`+
      `<div class="lab-options">${action('loop',t('循环演示','Auto repeat'),undefined,this.repeat)}${action('reset',t('重演','Restart'),'RotateCcw')}</div>`+
      note('按模型轴距与轮距推演，质量假设为 806 kg。制动、抓地力与损伤参数为演示设定，非真实事故重建。','Estimated from model dimensions, assumed 806 kg mass and illustrative grip and damage. Not a reconstruction of an actual crash.')
    deck.innerHTML=`<button data-act="play"></button>
      <label class="lab-timeline"><div><output></output><span></span></div><input aria-label="ms" type="range" data-dial="ms" min="0" max="${this.end}"></label><button data-act="free"></button>`
    this.last=''
    this.update()
  }
  private update(){
    const {s,panel,deck,hud}=this.ui
    const f=this.frame=atTime(this.path,this.ms)
    const set=(k:string,v:number,d=0)=>textAt(panel.querySelector('[data-stat='+k+']'),v.toFixed(d))
    set('down',f.down);set('drag',f.drag);set('a',f.z,2);set('b',f.yaw*180/Math.PI,2)
    set('distance',Math.max(0,f.travel-this.path[faultTime/sampleMs].travel),1)
    set('decel',f.decel/9.81,2)
    textAt(hud.querySelector('#garage-kmh'),(f.v*3.6).toFixed(1))
    const name=this.fault==='tyre'?t('右前失压','Puncture'):this.fault==='wing'?t('右前翼段脱落','Wing tip lost'):t('底板触地','Floor strike')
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
      trigger.setAttribute('aria-pressed',String(this.free))
      textAt(trigger,this.free?t('触发事故','Trigger'):t('自由试跑','Free run'))
      textAt(hud.querySelector('.lab-state'),'INCIDENT   /   '+(+this.pace)+'×')
      panel.querySelector('[data-act=loop]')!.setAttribute('aria-pressed',String(this.repeat))
    }
    const flat=this.fault==='tyre'?f.loss:0
    this.chassis.frontRightDrop=flat*.081
    this.chassis.heave=f.compression*.00078+flat*.009-f.vertical*.42
    this.chassis.roll=-.017*flat+f.vertical*.46+Math.max(-.022,Math.min(.022,f.rate*f.v*.00071))
    this.chassis.pitch=Math.min(.014,f.decel*.00031)+flat*.007
    s.car.steer(-f.steer/.3)
    s.changed=true
  }
  private pose(){
    const {s}=this.ui,f=this.frame
    this.road.update(f.x+this.travel,s.rig.elevation>0)
    this.road.shift(-f.z)
    for(const w of s.car.wheels){
      const {x,z}=w.pivot.position
      const travel=x<0?(z<0?f.flatTravel:f.fl):(z<0?f.rr:f.rl)
      w.spin.rotation.z=(travel+this.travel)/w.radius%(Math.PI*2)
    }
    s.car.root.rotation.y=s.shadow.rotation.y=f.yaw
    s.car.root.updateMatrixWorld(true)
    this.effects.update(f,this.ms)
  }
  private restart(){
    this.ms=this.cooldown=this.travel=0
    this.playing=true
  }
  act(id:string,value:string){
    if(id==='free'){
      this.travel+=this.frame.travel
      this.free=!this.free
      this.ms=this.free?0:faultTime
      this.travel-=this.path[this.ms/sampleMs].travel
      this.playing=true;this.cooldown=0
    }
    if(id==='fault'||id==='reset'){
      if(id==='fault'){this.fault=value as Fault;this.rebuild()}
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
    this.effects.dispose();this.road.dispose();this.chassis.dispose()
    s.car.root.rotation.y=s.shadow.rotation.y=0
  }
}
