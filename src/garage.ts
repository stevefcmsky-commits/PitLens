import {Sector,SectorRun} from './sector'
import {Controls,TrialEngine,challengeDeck,record,startButton} from './challenge'
import {Road} from './road'
import {sound} from './sound'
import type {Setup} from './handling'
import {Chassis} from './chassis'
import {MovingGround} from './lab-air'
import {load,neutral,stopDistance} from './handling'
import {action,buttons,dial,heading,note,numeric,stat,textAt,type Experiment,type LabShell} from './lab-view'
import {t} from './ui'

export class Garage implements Experiment{
  private c={...neutral}
  private speed:number
  private road:MovingGround
  private chassis:Chassis
  private travel=0
  private ref=false
  constructor(private ui:LabShell,p:URLSearchParams){
    this.speed=numeric(p,'kmh',250,80,350)
    this.c={front:numeric(p,'front',0,-6,6),wing:numeric(p,'flap',0,0,100)/100,ride:numeric(p,'ride',0,-10,18),stiff:numeric(p,'spring',100,60,150)}
    const {s}=ui
    this.chassis=new Chassis(s.car)
    this.road=new MovingGround(s.scene)
    s.beforeRender=()=>this.pose()
    this.reset()
  }
  private technical=true
  private assisted=false
  private controls?:Controls
  private run?:SectorRun
  private track?:Road
  private base?:Sector
  private saved?:Setup
  private best=0
  private engine=new TrialEngine()
  private benchmark(){
    this.base=new Sector(neutral,this.technical)
  }
  private predict(){
    if(!this.base)return
    const p=new Sector(this.ref?neutral:this.c,this.technical)
    const delta=p.time-this.base.time
    textAt(this.ui.panel.querySelector('#estimate'),t('预计 ','Est. ')+p.time.toFixed(3)+' s　'+(delta>0?'+':'')+delta.toFixed(3)+' s')
  }
  private begin(){
    this.controls?.dispose()
    this.run=new SectorRun(new Sector(this.ref?neutral:this.c,this.technical))
    this.controls=new Controls(this.ui.deck)
    this.track??=new Road(this.ui.s.scene)
    this.base=new Sector(neutral,this.technical)
    this.baseCamera()
    sound.start()
    this.render();this.drive(0)
  }
  private baseCamera(){
    const s=this.ui.s
    s.setView('rear')
    Object.assign(s.desired,{yaw:Math.PI/2,elevation:.44,zoom:.61,y:.46})
    Object.assign(s.rig,s.desired)
  }
  private closeRun(){
    sound.stopEngine()
    this.controls?.dispose();this.run=undefined
    this.track?.dispose();this.track=undefined
    const {s}=this.ui
    s.car.steer(0);s.car.root.rotation.y=0
    this.chassis.roll=this.chassis.pitch=0
  }
  private drawRun(){
    const r=this.run!,{panel,hud,deck}=this.ui
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state">SECTOR　/　${r.plan.distance} M</span><b id="split"></b></div>
      <div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div><div class="trial-call"></div>`
    panel.innerHTML=heading('04   /   TIME ATTACK',this.technical?t('多弯计时','Technical'):t('高速计时','High speed'),
      t('转向由系统接管，你控制加速和制动。弯前压到提示速度，越过白线则本次无效。','The car follows the line. Use the pedals to meet the corner speed before turn-in. Stay within the white lines.'))+
      `<div class="lab-readout">${stat('time',t('当前用时','Time'),'s')}${stat('benchmark',t('基准','Reference'),'s',this.base!.time.toFixed(3))}
        ${stat('limit',t('目标速度','Target'),'km/h')}${stat('left',t('剩余','Remaining'),'m')}
        ${stat('slide',t('偏离路线','Line error'),'m')}${stat('load',t('下压力','Downforce'),'N')}</div>
       <div class="trial-bar"><i></i></div><div class="trial-detail"></div>`+
       note('W 加速，S 制动，或用手柄双扳机。辅助制动会根据本车调校预留弯前余量。成绩分模式记录。','W for throttle, S to brake, or both triggers. Assisted braking uses the selected setup. Records are separate for assisted runs.')
    panel.scrollTop=0
    deck.innerHTML=challengeDeck()
    deck.querySelector('[data-hold=left]')!.remove()
    deck.querySelector('[data-hold=right]')!.remove()
    if(r.result)this.complete()
  }
  private complete(){
    const r=this.run!,{panel,hud,deck}=this.ui
    const win=r.result==='finish'
    if(win)this.best=record('sector-'+this.technical+'-'+this.assisted,r.t,true)
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    call.dataset.tone=win?'win':'warn'
    textAt(call,win?t('有效成绩','Sector complete'):r.result==='wide'?t('超出白线','Track limits'):t('已超时','Time up'))
    textAt(panel.querySelector('.trial-detail'),win?t('个人最佳 ','Best ')+this.best.toFixed(3)+' s　·　'+
      (r.t<this.base!.time?t('快于基准 ','Faster by '):t('慢于基准 ','Behind by '))+Math.abs(r.t-this.base!.time).toFixed(3)+' s':
      t('提前制动，入弯前松刹车。也可以尝试减小翼面开度。','Brake earlier and release before turning. Try closing the wing.'))
    deck.innerHTML=`<div class="trial-result"><strong>${r.t.toFixed(3)} s</strong>${action('quit',t('再调校','Tune'))}${startButton(t('重跑','Retry'))}</div>`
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
    r.course.update(x)
    this.track!.sync(r.course,x,z)
    s.car.root.rotation.y=pose.heading
    s.car.steer(-Math.atan(pose.curve*3.4)/.3)
    this.chassis.heave=(p.compression-r.plan.setup.ride)*.001
    this.chassis.roll=-Math.max(-.023,Math.min(.023,pose.curve*r.v*r.v*.0008))
    this.chassis.pitch+=((c.brake||help?.009:-.002*c.gas)-this.chassis.pitch)*(1-Math.exp(-dt*15))
    s.desired.yaw=s.rig.yaw=Math.PI/2+pose.heading
    const diff=r.t-this.base!.reference[i]
    const delta=(diff>0?'+':'')+diff.toFixed(2)+' s'
    textAt(hud.querySelector('#split'),delta)
    textAt(hud.querySelector('#garage-kmh'),Math.round(v)+'')
    const put=(id:string,value:string)=>textAt(panel.querySelector('[data-stat='+id+']'),value)
    put('time',r.t.toFixed(3));put('limit',Math.floor(r.target*3.6)+'')
    put('left',Math.round(r.plan.distance-r.distance)+'');put('slide',r.slide.toFixed(2));put('load',Math.round(p.down)+'')
    panel.querySelector<HTMLElement>('.trial-bar i')!.style.transform='scaleX('+r.distance/r.plan.distance+')'
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    const slow=r.v>r.target*.945
    call.dataset.tone=slow?'warn':''
    const future=r.plan.speed[Math.min(r.plan.distance,i+Math.round(r.v*.75))]
    textAt(call,!r.t?t('踩油门开始计时','Throttle to start'):slow?(this.assisted?t('辅助制动','Auto brake'):t('制动','BRAKE'))+'　'+Math.floor(r.target*3.6)+' km/h':
      future<r.v?t('准备制动','Prepare to brake'):t('加速','Accelerate'))
    textAt(panel.querySelector('.trial-detail'),(this.assisted?t('辅助制动','Assisted'):t('手动踏板','Manual'))+'　·　'+
      t('调校预计 ','Estimated ')+r.plan.time.toFixed(3)+' s')
    if(r.result)this.complete()
    return true
  }
  key(e:KeyboardEvent){
    if(!this.run)return false
    if(e.code==='Escape'){this.act('quit','');return true}
    return this.controls!.key(e)
  }
  reset(){
    if(this.run){this.baseCamera();return}
    const s=this.ui.s
    s.setView('hero')
    s.desired.yaw=-.39
    s.desired.elevation=.14
    Object.assign(s.rig,s.desired)
  }
  settings(){return {kmh:this.speed,front:this.c.front,flap:this.c.wing*100,ride:this.c.ride,spring:this.c.stiff}}
  render(){
    if(this.run){this.drawRun();return}
    const {hud,deck,panel}=this.ui,c=this.c
    hud.innerHTML=`<div class="lab-stamp"><div class="lab-state">SETUP  /  SIM</div><b id="garage-status"></b></div><div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div>`
    const v=dial('speed',t('车速','Speed'),80,350,this.speed,' km/h',5)
    panel.innerHTML=heading('04   /   SETUP',t('自由调校','Car setup'),t('调整翼面和悬架。切换原厂基准，观察载荷与制动距离的取舍。','Adjust wings and springs. Compare the setup with the reference car.'))+
      buttons('route',[['1',t('多弯','Technical')],['0',t('高速','Fast')]],String(+this.technical))+
      `<div class="trial-detail" id="estimate"></div>`+
      startButton(t('分段计时','Time attack'))+
      buttons('assist',[['0',t('手动踏板','Manual')],['1',t('辅助制动','Auto brake')]],String(+this.assisted))+
      `<div class="lab-options">${action('save',t('保存 A','Save A'))}${this.saved?action('load',t('载入 A','Load A')):''}</div>`+
      v+dial('front',t('前翼角变化','Front trim'),-6,6,c.front,'°',.5)+dial('wing',t('直道翼开度','Wing opening'),0,100,Math.round(c.wing*100),'%',5)+
      dial('ride',t('车高变化','Ride offset'),-10,18,c.ride,' mm')+dial('stiff',t('垂向刚度','Spring rate'),60,150,c.stiff,'%',5)+
      `<div class="lab-readout">${stat('down',t('下压力','Downforce'),'N')}${stat('drag',t('总阻力','Resistance'),'N')}
      ${stat('a',t('前轴占比','Front share'),'%')}
      ${stat('b',t('制停距离','Stopping'),'m')}</div>`+
      note('演示采用统一的 806 kg 假设车和估算系数。结果只供同条件比较，非车队实测或结构损伤鉴定。','Generic 806 kg simulation with illustrative coefficients. For relative comparisons only.')
    deck.innerHTML=buttons('ref',[['0',t('我的调校','Custom')],['1',t('基准','Reference')]],String(+this.ref))+
      `<div class="lab-caption" id="delta"></div>${action('reset',t('复原','Reset'),'RotateCcw')}`
    this.benchmark()
    this.update()
  }
  private update(){
    const {s,panel,deck,hud}=this.ui
    const c=this.ref?neutral:this.c
    this.predict()
    const p=load(this.speed,c)
    const speed=this.speed
    const set=(k:string,v:number,d=0)=>textAt(panel.querySelector('[data-stat='+k+']'),v.toFixed(d))
    set('down',p.down);set('drag',p.drag)
    set('a',p.balance,1)
    textAt(hud.querySelector('#garage-kmh'),speed.toFixed(1))
    const label=hud.querySelector('#garage-status')
    const d=stopDistance(this.speed,c),delta=d-stopDistance(this.speed,neutral)
    set('b',d,1)
    textAt(label,(c.ride-p.compression).toFixed(1)+' mm '+t('垂向位移','ride Δ'))
    textAt(deck.querySelector('#delta'),t('制停 ','Stop ')+(delta>0?'+':'')+delta.toFixed(2)+' m')
    this.chassis.heave=(p.compression-c.ride)*.001
    s.setWing(c.wing,true)
  }
  private pose(){
    const {s}=this.ui
    const car=s.car
    if(!this.ref)for(const flap of car.flaps)if(!flap.rear)flap.pivot.rotation.z+=this.c.front*Math.PI/180
    if(this.run){
      car.roll(this.run.distance)
      this.road.update(0,false)
      return
    }
    const distance=this.travel
    car.roll(distance);this.road.update(distance,s.rig.elevation>0)
  }
  act(id:string,value:string){
    if(id==='challenge'){this.begin();return}
    if(id==='quit'){this.closeRun();this.reset()}
    if(id==='save')this.saved={...(this.ref?neutral:this.c)}
    if(id==='load'&&this.saved){this.c={...this.saved};this.ref=false}
    if(id==='route')this.technical=value==='1'
    if(id==='assist')this.assisted=value==='1'
    if(id==='reset'){this.ref=false;this.c={...neutral}}
    if(id==='ref')this.ref=value==='1'
    this.render()
  }
  input(id:string,value:string){
    if(id==='speed')this.speed=+value
    if(id==='front'||id==='ride'||id==='wing'||id==='stiff'){
      this.c[id]=+value/(id==='wing'?100:1);this.ref=false
      this.ui.deck.querySelectorAll<HTMLButtonElement>('[data-act=ref]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value==='0')))
    }
    this.update()
  }
  tick(dt:number){
    if(this.run)return this.drive(dt)
    this.travel+=dt*this.speed/54
    return true
  }
  dispose(){
    if(this.run)this.closeRun()
    this.road.dispose();this.chassis.dispose()
  }
}
