import {Tracers,MovingGround} from './lab-air'
import {action,buttons,dial,field,heading,note,numeric,params,stat,type Experiment,type LabShell} from './lab-view'
import {t,teamName} from './ui'
import {teams} from './teams'
import {tandem} from './tandem'
import type {Point} from './field-sample'
export class Chase implements Experiment{
  private gap:number
  private offset:number
  private speed:number
  private wing:number
  private top:boolean
  private play:boolean
  private dirty=true
  private clock=0
  private distance=0
  private air:Tracers
  private base:MovingGround
  private leader
  private shadow
  private span:number
  constructor(private ui:LabShell,p:URLSearchParams){
    const {s}=ui
    this.leader=s.rivals[0]
    this.gap=numeric(p,'gap',1.8,.5,14)
    this.offset=numeric(p,'offset',0,-2.4,2.4)
    this.speed=numeric(p,'kmh',265,60,360)
    this.wing=numeric(p,'open',0,0,1)===1?1:0
    this.top=p.get('top')==='1'
    this.play=p.get('stop')!=='1'
    const extent=(car:typeof s.car,dir:number)=>Math.max(...car.pieces.map(p=>p.center.x*dir+p.size.x*.5))
    this.span=extent(this.leader,1)+extent(s.car,-1)
    this.shadow=s.shadow.clone()
    s.scene.add(this.leader.root,this.shadow)
    this.base=new MovingGround(s.scene)
    this.air=new Tracers(s.scene)
    s.setWing(this.wing,true)
    this.reset()
    s.beforeRender=()=>{this.shadow.visible=s.shadow.visible}
  }
  settings(){return {lead:this.leader.team.id,gap:this.gap,offset:this.offset,kmh:this.speed,open:this.wing,stop:+!this.play,top:+this.top}}
  reset(){
    const s=this.ui.s
    s.setView(this.top?'top':'side')
    const d=s.desired
    d.y=this.top?.48:.66
    d.elevation=this.top?1.569:.225
    d.zoom=5.27/(this.span*2+this.gap)
    Object.assign(s.rig,d)
    this.position()
  }
  private position(){
    const {s}=this.ui
    const d=this.gap+this.span
    s.car.root.position.set(d/2,0,this.offset/2)
    this.leader.root.position.set(-d/2,0,-this.offset/2)
    this.shadow.position.copy(this.leader.root.position);this.shadow.position.y=-.005
    s.shadow.position.copy(s.car.root.position);s.shadow.position.y=-.005
    this.leader.pose(0,this.wing)
    this.dirty=true
    s.changed=true
  }
  render(){
    const {hud,panel,deck,s}=this.ui
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state">01 · ${t('前车','LEAD')}</span><b>${this.leader.team.car}</b></div>
    <div class="lab-scope"><strong>${s.car.team.car}</strong>02 · ${t('后车','CHASE')}</div>
    <div class="lab-hint">${t('来流方向 →　·　烟迹慢放 1/20','Flow →　·　Tracers at 1/20 speed')}</div>`
    panel.innerHTML=heading('03   /   SLIPSTREAM',t('双车追逐','Slipstream'),t('切到俯视，把后车移出前车尾流。观察前翼前方的来流变化。','Switch to plan view and pull out of the wake. Watch the air reaching the following car.'))+
      `<label class="lab-select">${t('前车','Leading car')}<select data-dial="lead">${teams.filter(c=>c!==s.car.team).map(c=>`<option value="${c.id}" ${c===this.leader.team?'selected':''}>${teamName(c)} · ${c.car}</option>`).join('')}</select></label>`+
      dial('gap',t('首尾净距','Clear gap'),.5,14,this.gap,' m',.1)+dial('offset',t('横向错位','Lateral offset'),-2.4,2.4,this.offset,' m',.1)+
      dial('speed',t('自由来流','Free stream'),60,360,this.speed,' km/h')+
      field(t('后车前方截面 · 来流速度','Incoming speed · front section'),`<div id="chase-map"></div><div class="scale-caption">0% <i></i> 100%+</div>`)+
      `<div class="lab-readout">${stat('inflow',t('轴向均速','Axial mean'),'km/h')}${stat('pressure',t('动压比','Dynamic q'),'%')}</div>`+
      note('前车尾流按单车网格向后衰减。147 点采样估算轴向动压与自由来流之比，不代表实车下压力。','Single-car flow with estimated wake recovery. The 147-point axial pressure ratio is not a downforce measurement.')
    deck.innerHTML=buttons('top',[['0',t('侧视','Side')],['1',t('俯视','Plan')]],String(+this.top))+
      buttons('wing',[['0',t('弯道','Corner')],['1',t('直道','Straight')]],String(this.wing))+
      action('run',this.play?t('暂停','Pause'):t('继续','Play'),this.play?'Pause':'Play')
    this.dirty=true
  }
  private trace(){
    const {panel,s}=this.ui
    const d=this.span+this.gap
    const {map,velocity,pressure,field}=tandem(this.leader.grid![this.wing],s.car.grid![this.wing],d,this.offset)
    const x=-d/2-4.35
    const seeds:Point[]=[]
    for(let j=0;j<18;j++)for(let i=0;i<6;i++){
      const width=1.32+Math.abs(this.offset)*.5
      seeds.push([x,.11+i*.19+.043*Math.cos(j*19),width*(j/8.5-1)])
    }
    this.air.build(field,field,x,-x,seeds)
    panel.querySelector('#chase-map')!.innerHTML=map.map(v=>`<i style="background:hsl(${210-Math.min(v,1.18)*156} 76% ${28+Math.min(v,1)*40}%)" title="${Math.round(v*100)}%"></i>`).join('')
    panel.querySelector('[data-stat=inflow]')!.textContent=String(Math.round(this.speed*velocity))
    panel.querySelector('[data-stat=pressure]')!.textContent=(pressure*100).toFixed(1)
    this.clock=0;this.dirty=false
  }
  act(id:string,value:string){
    if(id==='run')this.play=!this.play
    if(id==='top'){this.top=value==='1';this.reset()}
    if(id==='wing'){this.wing=+value;this.ui.s.setWing(this.wing,true);this.position()}
    this.render()
  }
  input(id:string,value:string,commit:boolean){
    if(id==='lead'){
      if(commit)this.ui.show({name:'chase',values:params({...this.settings(),lead:value})})
      return
    }
    if(id==='gap'){
      this.ui.s.desired.zoom*=(this.span*2+this.gap)/(this.span*2+ +value)
      this.gap=+value
    }
    if(id==='offset')this.offset=+value
    if(id==='speed')this.speed=+value
    this.position()
    if(commit)this.clock=1
  }
  tick(dt:number){
    this.clock+=dt
    const dirty=this.dirty
    if(dirty&&this.clock>.08)this.trace()
    if(this.play)this.distance+=dt*this.speed/72
    this.ui.s.car.roll(this.distance);this.leader.roll(this.distance)
    this.base.update(this.distance,!this.top&&this.ui.s.rig.elevation>0)
    this.air.update(this.distance,0,true,.42)
    return dirty||this.play
  }
  dispose(){
    const {s}=this.ui
    this.air.dispose();this.base.dispose()
    this.shadow.removeFromParent();this.leader.root.removeFromParent()
    this.leader.roll(0);this.leader.root.position.set(0,0,0)
    s.shadow.position.set(0,-.005,0);s.car.root.position.set(0,0,0)
  }
}
