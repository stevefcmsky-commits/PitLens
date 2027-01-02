import {sceneLink} from './scene-link'
import {currentRoute} from './route-menu'
import {missions,Pursuit,PursuitPath,raceLength,type Mission} from './pursuit'
import {Controls,challengeDeck,startButton,record} from './challenge'
import {Bench,lock} from './bench'
import {sound} from './sound'
import {Tracers,MovingGround} from './lab-air'
import {DriverView} from './chassis'
import {TCamera} from './t-camera'
import {PursuitRoad} from './pursuit-road'
import {PursuitDash} from './pursuit-dash'
import {modelFootprint} from './pursuit-footprint'
import {Vector3} from 'three'
import {choice,textAt,action,buttons,dial,field,heading,note,numeric,params,stat,setPressed,type Experiment,type LabShell} from './lab-view'
import {t,teamName} from './ui'
import {teams} from './teams'
import {tandem} from './tandem'
import type {Point} from './field-sample'
export class Chase implements Experiment{
  private mission:Mission
  private missionLabel(m:Mission){
    return m==='sprint'?t('冲刺','Sprint'):m==='duel'?t('反超战','Duel'):m==='defend'?t('守位','Defend'):t('晚刹车','Outbrake')
  }
  private objective(){
    switch(this.mission){
      case 'defend':return t('你在前车位。对手会借尾流冲刺，观察来车，分配电量，领先冲线。','Start in front of an offset attacker. Time your boost and lead across the line.')
      case 'duel':return t('完成超车后，对手会变线反击。留一段冲刺守住终点。','Pass, then defend against a counterattack. Save boost for the finish.')
      case 'braking':return t('抢在对手前入弯。过线车速不得超过 145 km/h，看提示松油刹车。','Lead at corner entry at 145 km/h or less. Watch the braking cue.')
      default:return t('利用尾流贴近，变线后加速，拉开一个车身。','Draft, pull out and clear the rival by a full car length.')
    }
  }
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
    this.mission=choice(p,'mission',missions,'sprint')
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
  settings(){return {mission:this.mission,lead:this.leader.team.id,gap:this.gap,offset:this.offset,kmh:this.speed,open:this.wing,stop:+!this.play,top:+this.top}}
  reset(){
    if(this.race){this.raceCamera();return}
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
  private race?:Pursuit
  private dial?:number
  private turnDial=(delta?:number)=>{
    if(delta===undefined){this.dial=undefined;return}
    if(!this.race||this.race.result)return
    this.dial=Math.max(-1,Math.min(1,(this.dial??this.race.driver.steer)+delta/lock))
  }
  private raceView:'cockpit'|'tcam'|'follow'|'review'='cockpit'
  private driver?:DriverView|TCamera
  private road?:PursuitRoad
  private dash?:PursuitDash
  private controls?:Controls
  private pressure=1
  private clearRaceCamera(){
    this.driver?.dispose();this.driver=undefined
    this.ui.s.fixedCamera=this.ui.s.onLook=this.ui.s.onDial=undefined;this.dial=undefined
    this.ui.stage.classList.remove('pursuit-driving','pursuit-clean')
    delete this.ui.stage.dataset.pursuitView
  }
  private raceCamera(){
    const {s,stage}=this.ui
    this.clearRaceCamera()
    s.setView('rear')
    Object.assign(s.rig,s.desired)
    stage.classList.add('pursuit-driving')
    stage.dataset.pursuitView=this.raceView
    if(this.raceView==='cockpit'||this.raceView==='tcam'){
      const driver=this.driver=this.raceView==='tcam'?new TCamera(s.car):new DriverView(s.car,s,()=>{s.changed=true})
      s.fixedCamera=(camera,aspect)=>{
        camera.far=600
        driver.camera(camera,aspect)
      }
      s.onLook=driver.look.drag
      if(this.raceView==='cockpit')s.onDial=this.turnDial
    }else if(this.raceView==='review'){
      s.fixedCamera=(camera,aspect)=>{
        const target=new Vector3().addVectors(s.car.root.position,this.leader.root.position).multiplyScalar(.5)
        target.y=.43
        camera.position.copy(target).add(new Vector3(1.8,2.2,Math.max(8,10.8/aspect)))
        camera.lookAt(target);camera.near=.035;camera.far=600;camera.fov=48
      }
    }else{
      // A low chase camera follows the player's car, not the midpoint
      // between competitors. It stays aligned with the straight road.
      const eye=new Vector3(),target=new Vector3()
      s.fixedCamera=(camera,aspect)=>{
        const p=s.car.root.position
        eye.set(p.x+6.3,1.95,p.z)
        target.set(p.x-15,.65,p.z)
        camera.position.copy(eye);camera.lookAt(target)
        camera.near=.035;camera.far=600
        camera.fov=Math.max(48,Math.min(67,46/aspect))
      }
    }
    s.changed=true
  }
  private start(){
    const {s,deck}=this.ui
    this.controls?.dispose();this.clearRaceCamera();this.dash?.dispose()
    s.setWing(0,true)
    s.car.showRacer(true);this.leader.showRacer(true)
    s.car.steer(0);this.leader.steer(0);s.car.roll(0);this.leader.roll(0)
    s.car.root.rotation.y=this.leader.root.rotation.y=0
    s.car.pose(0,0);this.leader.pose(0,0)
    const shapes=[modelFootprint(s.car),modelFootprint(this.leader)] as const
    const bench=(car:typeof s.car)=>{
      const front=car.specimen('front-wheels')!.center,rear=car.specimen('rear-wheels')!.center
      const b=new Bench(car.team.id,new PursuitPath(rear.x-front.x,rear.x,Math.abs(front.z)*2,Math.abs(rear.z)*2))
      b.dynamics.compound=car.compound??'soft'
      return b
    }
    this.race=new Pursuit(this.span,Math.min(10,Math.max(5,this.gap+4)),Math.min(275,Math.max(185,this.speed)),this.mission,shapes,[bench(s.car),bench(this.leader)])
    this.controls=new Controls(deck)
    this.clock=1;this.pressure=1
    this.air.update(0,0,false);this.base.update(0,false)
    this.road??=new PursuitRoad(s.scene)
    this.road.show(true)
    this.dash=new PursuitDash(s.car)
    this.raceView='cockpit'
    this.raceCamera()
    sound.start()
    this.render()
    this.racing(0)
  }
  private renderRace(){
    const {panel,hud,deck,s}=this.ui,r=this.race!
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state">${this.missionLabel(r.mission)}　/　${r.length} M</span><b id="gap-text"></b></div>
      <div class="lab-scope"><strong id="race-kmh"></strong>KM/H</div><div class="trial-call"></div>`
    panel.innerHTML=heading('03   /   ATTACK',this.missionLabel(r.mission),this.objective())+
      buttons('race-camera',[['cockpit',t('车手视角','Cockpit')],['tcam','T-Cam'],['follow',t('低位跟拍','Follow')]],this.raceView)+
      `<div class="lab-readout">${stat('gap',t('纵向净距','Clear gap'),'m')}${stat('time',t('已用','Time'),'s')}
       ${stat('draft',t('减阻估算','Est. drag cut'),'%')}${stat('remaining',t('剩余','Remaining'),'m')}
       ${stat('speed',this.leader.team.car,'km/h')}${stat('kmh',s.car.team.car,'km/h')}
       ${stat('lane',t('横向位置','Lateral position'),'m')}${stat('steering',t('方向盘角度','Steering wheel'),'°')}${stat('heading',t('车身偏航','Heading offset'),'°')}
       ${stat('rivalBoost',t('对手剩余部署','Rival boost left'),'s')}${stat('relative',t('相对速度','Relative speed'),'km/h')}</div>
       <div class="trial-bar"><i></i></div>
       <button class="lab-primary" data-act="boost"></button><div class="trial-detail"></div>`+
      note('W 油门，A / D 转向；换线后反打回正。空格 / S 制动；X 部署，C 切换视角。与试车台共用四轮动力学。加速储备 2.45 秒；碰撞按车身真实模型表面判定。','W throttle, A/D steer and countersteer to straighten, Space/S brake, X deploy, C camera. Same four-wheel dynamics as the test stand. Boost lasts 2.45 s. Contact uses actual exterior surfaces.')
    panel.scrollTop=0
    deck.innerHTML=challengeDeck()
    deck.insertAdjacentHTML('beforeend',action('burst',t('冲刺','Boost')))
    if(r.result)this.endRace()
  }
  private endRace(){
    const {panel,hud,deck}=this.ui,r=this.race!
    this.ui.stage.classList.remove('pursuit-clean')
    const win=r.result==='pass'
    const label=win?(r.mission==='sprint'?t('超车完成','Clean pass'):t('领先冲线','Victory')):r.result==='wide'?t('入弯超速','Too fast'):r.result==='caught'?t('被反超','Overtaken'):r.result==='edge'?t('护栏碰撞','Barrier contact'):
      r.result==='contact'?t('发生接触','Contact'):r.result==='lost'?t('被甩开','Lost the tow'):t('未完成超车','Finish line')
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    call.dataset.tone=win?'win':'warn';textAt(call,label)
    const best=win?record('pass-'+r.mission+'-'+this.ui.s.car.team.id+'-'+this.leader.team.id+'-'+this.speed+'-'+this.gap,r.time,true):0
    textAt(panel.querySelector('.trial-detail'),win?t('最佳用时 ','Best ')+best.toFixed(2)+' s':
      r.result==='wide'?t('过线 ','Entry ')+Math.round(r.speed*3.6)+' km/h · '+t('提前制动','Brake earlier'):
      r.result==='caught'?t('最后一段留电，守住外侧。','Save energy for the final sprint.'):
      r.result==='edge'?t('挑战在护栏实际接触位置结束。','Challenge ended at physical barrier contact.'):
      r.result==='contact'?t('碰撞停在首次车身表面接触的位置。可查看接触视角。','Stopped at the first exterior surface contact. Inspect the touching cars.'):
      t('先利用尾流缩短距离，再打开冲刺。','Close in using the tow first, then deploy.'))
    panel.querySelector<HTMLButtonElement>('[data-act=boost]')!.disabled=true
    deck.innerHTML=`<div class="trial-result"><strong>${r.time.toFixed(2)} s</strong>${action('quit',t('退出','Exit'))}${startButton(t('再来','Retry'))}</div>`
    if(r.result==='contact')deck.querySelector('.trial-result')?.insertAdjacentHTML('beforeend',action('contact-view',t('查看接触','Inspect contact')))
    sound.stopEngine()
    sound.click(win?'lock':'mode')
  }
  private racing(dt:number){
    const {s,hud,panel}=this.ui,r=this.race!,c=this.controls!
    if(r.result)return this.driver?.look.step(dt,0,0)??false
    if(!c.sample())return false
    if(c.deploy)this.act('boost','')
    if(c.shift)r.driver.shift(c.shift)
    // Before throttle, the track and both racers are stationary. Do not
    // continuously redraw the cockpit and its rear-view passes while idle.
    if(dt>0&&!r.time&&!c.gas)return this.driver?.look.step(dt,0,0)??false
    this.clock+=dt
    if(this.clock>.08){
      this.clock=0
      this.pressure=r.separation>this.span-1?tandem(this.leader.grid![0],s.car.grid![0],r.separation,r.offset).pressure:1
    }
    r.advance(dt,c.gas,c.brake,c.steer,this.pressure,c.analog,this.dial??c.rigSteering)
    this.ui.stage.classList.toggle('pursuit-clean',!!r.time&&!r.result&&!c.pointerDriving)
    this.driver?.look.step(dt,0,0)
    this.driver?.set(dt,r.driver.speed,r.driver.dynamics.ax,r.driver.dynamics.ay)
    this.dash?.update(dt,r,c.gas,c.brake)
    if(r.time)sound.engine(r.driver.rpm,r.driver.throttle,r.driver.gear,this.raceView==='cockpit',r.driver.dynamics)
    const d=r.separation
    s.car.root.position.set(d/2,0,r.z)
    s.car.root.rotation.y=r.heading
    s.car.steer(r.driver.steer)
    for(const {pivot,spin,radius} of s.car.wheels)
      spin.rotation.z=(r.wheelTravel[(pivot.position.x<0?0:2)+(pivot.position.z>0?0:1)]/radius)%(2*Math.PI)
    s.shadow.position.set(d/2,-.005,r.z)
    this.leader.root.position.set(-d/2,0,r.rivalZ)
    this.leader.root.rotation.y=r.rivalHeading
    this.shadow.position.set(-d/2,-.005,r.rivalZ)
    this.leader.steer(r.ai.steer)
    this.leader.pose(0,r.ai.dynamics.wing)
    for(const {pivot,spin,radius} of this.leader.wheels)
      spin.rotation.z=(r.rivalWheelTravel[(pivot.position.x<0?0:2)+(pivot.position.z>0?0:1)]/radius)%(2*Math.PI)
    this.shadow.rotation.z=r.rivalHeading
    this.road?.update(r.position+d/2,r.length)
    if(s.targetAero!==r.driver.dynamics.wing)s.setWing(r.driver.dynamics.wing,true)
    const state=(id:string,num:number,decimals=0)=>textAt(panel.querySelector('[data-stat='+id+']'),num.toFixed(decimals))
    state('gap',r.result==='contact'?0:Math.max(0,r.clearGap),2);state('time',r.time,2);state('draft',r.tow*100,1)
    state('remaining',r.toLine);state('speed',r.rival*3.6);state('kmh',r.speed*3.6)
    state('steering',r.driver.steer*180,1);state('heading',r.heading*180/Math.PI,1);state('lane',r.z,2)
    state('rivalBoost',r.rivalEnergy*2.45,2);state('relative',(r.speed-r.rival)*3.6,1)
    textAt(hud.querySelector('#race-kmh'),Math.round(r.speed*3.6)+'')
    textAt(hud.querySelector('#gap-text'),r.result==='contact'?t('车身接触','CONTACT'):r.clearGap<0?t('并排行驶','SIDE BY SIDE'):(d<0?t('领先净距 ','LEAD '):t('首尾净距 ','GAP '))+r.clearGap.toFixed(2)+' m')
    const danger=r.clearGap<Math.max(3.7,(r.speed-r.rival)*Math.sign(d)*1.1+1.35)&&Math.abs(r.offset)<2.1
    const call=hud.querySelector<HTMLElement>('.trial-call')!
    call.dataset.tone=danger||r.braking?'warn':''
    textAt(call,!r.time?t('按住油门开始','Hold gas to start'):r.braking?t('制动 · 145 以下','BRAKE · ≤ 145'):danger?(d<0?t('守住路线','Hold line'):t('立即变线','Pull out now')):
      r.rivalDeploy&&d<0?t('对手部署 · 防守','Rival boost · Defend'):r.counter&&d<0?t('对手冲刺 · 守位','Counterattack · Defend'):d<0?t('保持领先','Protect the lead'):
      d<this.span?t('保持车距 · 全力加速','Hold your lane · Push'):t('跟车吸尾流','Stay in the tow'))
    const boost=panel.querySelector<HTMLButtonElement>('[data-act=boost]')!
    textAt(boost,(r.active?t('停止冲刺','Cancel boost'):t('冲刺','Deploy'))+'　'+(r.energy*2.45).toFixed(2)+' s')
    boost.disabled=!r.energy
    const quick=this.ui.deck.querySelector<HTMLButtonElement>('[data-act=burst]')!
    quick.disabled=!r.energy
    quick.setAttribute('aria-pressed',String(r.active))
    textAt(panel.querySelector('.trial-detail'),t('横向中心距 ','Lateral centres ')+Math.abs(r.offset).toFixed(2)+' m　·　'+t('尾流 ','Tow ')+r.draftTime.toFixed(1)+' s')
    panel.querySelector<HTMLElement>('.trial-bar i')!.style.transform='scaleX('+r.energy+')'
    if(r.result)this.endRace()
    return true
  }
  key(e:KeyboardEvent){
    if(!this.race)return false
    if(e.code==='Escape'){this.act('quit','');return true}
    if(e.code==='KeyX'){if(!e.repeat)this.act('boost','');return true}
    if(e.code==='KeyC'){if(!e.repeat)this.act('race-camera',this.raceView==='cockpit'?'tcam':this.raceView==='tcam'?'follow':'cockpit');return true}
    return this.controls!.key(e)
  }
  render(){
    if(this.race){this.renderRace();return}
    const {hud,panel,deck,s}=this.ui
    hud.innerHTML=`<div class="lab-stamp"><span class="lab-state">01 · ${t('前车','LEAD')}</span><b>${this.leader.team.car}</b></div>
    <div class="lab-scope"><strong>${s.car.team.car}</strong>02 · ${t('后车','CHASE')}</div>
    <div class="lab-hint">${t('来流方向 →　·　烟迹慢放 1/20','Flow →　·　Tracers at 1/20 speed')}</div>`
    panel.innerHTML=heading('03   /   SLIPSTREAM',t('双车追逐','Slipstream'),t('切到俯视，把后车移出前车尾流。观察前翼前方的来流变化。','Switch to plan view and pull out of the wake. Watch the air reaching the following car.'))+
      `<button data-act="grid" class="duel-launch"><span>${t('22 车发车','22-car grid')}<small>${t('车手视角　/　超车与守位','Cockpit　/　Attack & defend')}</small></span>↗</button>`+
      `<button data-act="circuit" class="duel-launch"><span>${t('环道对决','Circuit duel')}<small>${this.leader.team.car}　/　${t('一圈定胜负','One lap')}</small></span>↗</button>`+
      buttons('mission',missions.map(m=>[m,this.missionLabel(m)]),this.mission)+
      '<p class="lab-caption">'+this.objective()+'</p>'+
      startButton(this.missionLabel(this.mission)+' · '+raceLength[this.mission]+' m')+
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
    if(id==='circuit'||id==='grid'){
      const url=sceneLink({team:this.ui.s.car.team.id,mode:'studio',secondary:this.leader.team.id,
        language:document.documentElement.lang,test:'driver',duel:'sport',grid:id==='grid',route:{profile:'circuit',seed:currentRoute().seed,design:currentRoute().design}})
      const hash=new URL(url).hash
      if(location.hash===hash)window.dispatchEvent(new HashChangeEvent('hashchange'))
      else location.hash=hash
      return
    }
    if(id==='mission'&&!this.race&&missions.includes(value as Mission)){this.mission=value as Mission;this.render();return}
    if(id==='challenge'){this.start();return}
    if(this.race){
      if(id==='race-camera'&&(value==='cockpit'||value==='tcam'||value==='follow')){
        this.raceView=value;this.raceCamera();setPressed(this.ui.panel,id,value)
      }
      if(id==='contact-view'&&this.race.result==='contact'){this.raceView='review';this.raceCamera();return}
      if((id==='boost'||id==='burst')&&!this.race.result){
        this.race.deploy=!this.race.deploy
        this.ui.s.changed=true
      }
      if(id==='quit'){
        this.controls?.dispose();this.clearRaceCamera();this.dash?.dispose();this.dash=undefined
        this.road?.show(false)
        sound.stopEngine()
        this.race=undefined;this.leader.root.rotation.y=0
        this.ui.s.setWing(this.wing,true)
        this.ui.s.car.clearRacer();this.leader.clearRacer()
        this.ui.s.car.steer(0);this.ui.s.car.root.rotation.y=0
        this.leader.steer(0);this.shadow.rotation.z=0
        this.base.width(1)
        this.reset();this.render()
      }
      return
    }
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
    if(this.race)return this.racing(dt)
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
    if(this.race)sound.stopEngine()
    this.controls?.dispose();this.clearRaceCamera();this.road?.dispose();this.dash?.dispose()
    s.car.root.rotation.y=0
    this.ui.s.car.clearRacer();this.leader.clearRacer()
    this.air.dispose();this.base.dispose()
    this.shadow.removeFromParent();this.leader.root.removeFromParent()
    this.leader.root.rotation.y=0;this.leader.roll(0);this.leader.steer(0);this.leader.root.position.set(0,0,0)
    s.shadow.position.set(0,-.005,0);s.car.root.position.set(0,0,0)
  }
}
