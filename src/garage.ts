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
  reset(){
    const s=this.ui.s
    s.setView('hero')
    s.desired.yaw=-.39
    s.desired.elevation=.14
    Object.assign(s.rig,s.desired)
  }
  settings(){return {kmh:this.speed,front:this.c.front,flap:this.c.wing*100,ride:this.c.ride,spring:this.c.stiff}}
  render(){
    const {hud,deck,panel}=this.ui,c=this.c
    hud.innerHTML=`<div class="lab-stamp"><div class="lab-state">SETUP  /  SIM</div><b id="garage-status"></b></div><div class="lab-scope"><strong id="garage-kmh"></strong>KM/H</div>`
    const v=dial('speed',t('车速','Speed'),80,350,this.speed,' km/h',5)
    panel.innerHTML=heading('04   /   SETUP',t('自由调校','Car setup'),t('调整翼面和悬架。切换原厂基准，观察载荷与制动距离的取舍。','Adjust wings and springs. Compare the setup with the reference car.'))+
      v+dial('front',t('前翼角变化','Front trim'),-6,6,c.front,'°',.5)+dial('wing',t('直道翼开度','Wing opening'),0,100,Math.round(c.wing*100),'%',5)+
      dial('ride',t('车高变化','Ride offset'),-10,18,c.ride,' mm')+dial('stiff',t('垂向刚度','Spring rate'),60,150,c.stiff,'%',5)+
      `<div class="lab-readout">${stat('down',t('下压力','Downforce'),'N')}${stat('drag',t('总阻力','Resistance'),'N')}
      ${stat('a',t('前轴占比','Front share'),'%')}
      ${stat('b',t('制停距离','Stopping'),'m')}</div>`+
      note('演示采用统一的 806 kg 假设车和估算系数。结果只供同条件比较，非车队实测或结构损伤鉴定。','Generic 806 kg simulation with illustrative coefficients. For relative comparisons only.')
    deck.innerHTML=buttons('ref',[['0',t('我的调校','Custom')],['1',t('基准','Reference')]],String(+this.ref))+
      `<div class="lab-caption" id="delta"></div>${action('reset',t('复原','Reset'),'RotateCcw')}`
    this.update()
  }
  private update(){
    const {s,panel,deck,hud}=this.ui
    const c=this.ref?neutral:this.c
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
    const distance=this.travel
    car.roll(distance);this.road.update(distance,s.rig.elevation>0)
  }
  act(id:string,value:string){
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
    this.travel+=dt*this.speed/54
    return true
  }
  dispose(){
    this.road.dispose();this.chassis.dispose()
  }
}
