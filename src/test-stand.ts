import {Instruments} from './instruments'
import {DrivingHUD,energyMarkup} from './driving-hud'
import {WheelGuide} from './wheel-guide'
import {DrivingPad} from './gamepad'
import {MobileDrive} from './mobile-drive'
import * as T from 'three'
import type {Studio} from './studio'
import {Bench,StartLights,limit,lock,gearLabel,type Input} from './bench'
import {icon,t} from './ui'
import {sound} from './sound'
import {DriverView,Chassis} from './chassis'
import {TCamera} from './t-camera'
import {Pit} from './pit'
import {DuelView} from './duel-view'
import type {Level} from './race-line'
import {type PerformanceMode} from './race-roster'
import {Practice} from './practice'
import {RaceStrategy} from './race-strategy'
import {params} from './lab-view'
import {RacePause,type PauseAction} from './race-pause'
import {RaceFullscreen} from './race-fullscreen'
import {CheckpointHistory,raceState,restoreRace,flatState,restoreFlat} from './race-checkpoint'

const pedals:Record<string,Input>={
  KeyW:'gas',ArrowUp:'gas',KeyS:'brake',Space:'brake',ArrowDown:'brake',
  KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'
}

export class TestStand{
  private state:Bench
  private root=document.createElement('section')
  private controller=new AbortController()
  private held=new Map<number|string,Input>()
  private screen?:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  private pulses=new Map<Input,number>()
  private dial?:number
  private lights?:StartLights
  private result?:number
  private best?:number
  private angle?:number
  private clock=0
  private last=''
  private pad=new DrivingPad()
  private mobile:MobileDrive
  private instruments=new Instruments()
  private hud:DrivingHUD
  private oldWing:number
  private car
  wheel=false
  guide?:WheelGuide
  driver?:DriverView|TCamera
  private clean=false
  private barrierUntil=0
  private slowSince=0
  private pointerDriving=false
  pit?:Pit
  private chassis:Chassis
  private practice:Practice
  private strategy:RaceStrategy
  private duel?:DuelView
  private raceMenu?:RacePause
  private fullscreen?:RaceFullscreen
  private pauseAt?:number
  private history=new CheckpointHistory<ReturnType<TestStand['checkpoint']>>(8,.25)
  get level(){return this.duel?.game.level}
  private get stage(){return document.getElementById('stage')!}
  get mode(){return this.pit?'pit':this.driver instanceof TCamera?'tcam':this.driver?'driver':this.guide?'guide':this.wheel?'wheel':'car'}
  constructor(private studio:Studio,private refresh:()=>void,level?:Level,public grid=false,public slot=12,public raceLaps=1,public performance:PerformanceMode='equal',private quitRace:()=>void=()=>{}){
    const {signal}=this.controller
    sound.driving()
    this.car=studio.car
    this.chassis=new Chassis(this.car)
    this.practice=new Practice(this.car)
    this.practice.show(true)
    studio.practice=true;studio.rotating=false
    this.oldWing=studio.targetAero
    this.state=new Bench(this.car.team.id,this.practice.path)
    this.strategy=new RaceStrategy(this.state,this.practice,this.car,this.chassis,'dry',12345,false,14,1,1,()=>{studio.changed=true})
    studio.setWing(0,true)
    const stage=document.getElementById('stage')!
    this.root.id='stand'
    stage.dataset.driveView='car'
    stage.classList.add('testing')
    stage.append(this.root)
    this.strategy.attach(stage)
    this.hud=new DrivingHUD(stage)
    this.mobile=new MobileDrive(this.root,()=>{this.last='';this.studio.changed=true})
    this.attachLCD()
    this.render()
    if(level){this.fullscreen=new RaceFullscreen(()=>studio.resize(),()=>{if(!this.raceMenu?.open)this.pauseRace()});this.raceMenu=new RacePause(stage,this.pauseAction);this.startDuel(level)}
    studio.resize()
    this.root.onpointerdown=e=>{
      const button=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-hold]')
      if(!button||e.button!==0)return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      this.press(e.pointerId,button.dataset.hold as Input)
    }
    const release=(e:PointerEvent)=>this.release(e.pointerId)
    this.root.onpointerup=release
    this.root.onpointercancel=release
    this.root.onlostpointercapture=release
    this.root.oncontextmenu=e=>e.preventDefault()
    this.root.onclick=e=>{
      const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button')
      if(!button)return
      if(button.dataset.step)this.shift(+button.dataset.step)
      if(button.dataset.rig==='launch')this.launch()
      if(button.dataset.rig==='auto'){this.state.auto=!this.state.auto;this.sync()}
      if(button.dataset.rig==='wing')this.wing()
      if(button.dataset.rig==='aero-auto')this.aeroMode()
      if(button.dataset.rig==='seat')this.cycleCamera()
      if(button.dataset.rig==='pit')this.requestPit()
      if(button.dataset.rig==='wheel')this.view(!this.wheel)
      if(button.dataset.rig==='guide')this.teach()
    }
    window.addEventListener('blur',()=>this.releaseAll(),{signal})
    document.addEventListener('visibilitychange',()=>{this.releaseAll();if(document.hidden&&this.duel?.game.started&&!this.raceMenu?.open)this.pauseRace()},{signal})
    document.addEventListener('keyup',e=>this.release(e.code),{signal})
  }
  private startDuel=(level:Level,slot=this.slot,laps=this.raceLaps,performance=this.performance)=>{
    this.slot=slot;this.raceLaps=laps;this.performance=performance
    this.raceMenu?.hide();this.pauseAt=undefined;this.history.clear();this.stage.dataset.raceSimTime='0';delete this.stage.dataset.raceRewind
    this.strategy.reset()
    sound.stopEngine()
    this.duel?.dispose()
    this.duel=undefined
    if(this.practice.path.course?.lap&&this.studio.rivals[0]){
      this.releaseAll()
      this.state.grid()
      this.practice.reset()
      this.state.straight=false;this.studio.setWing(0,true)
      this.car.steer(0);this.car.roll(0)
      this.pad.guard()
      this.duel=new DuelView(this.studio,this.practice,this.state,level,this.startDuel,this.grid,this.slot,this.raceLaps,this.performance,()=>this.fullscreen?.enter())
    }
    this.sync()
  }
  private checkpoint(){
    return {race:raceState(this.duel!.game),strategy:this.strategy.checkpoint(),chassis:flatState(this.chassis),practice:this.practice.checkpoint(),view:this.duel!.checkpoint()}
  }
  private recordCheckpoint(){const g=this.duel?.game;if(g?.started){this.history.record(g.time,()=>this.checkpoint());this.stage.dataset.raceSimTime=g.time.toFixed(3)}}
  private resumeRace(){
    if(this.pauseAt!==undefined)this.duel?.postponeStart(performance.now()-this.pauseAt)
    this.pauseAt=undefined;this.raceMenu?.hide();this.releaseAll();this.pad.guard();this.studio.changed=true
  }
  pauseRace(){
    if(!this.duel||!this.raceMenu)return false
    if(this.raceMenu.open){this.resumeRace();return true}
    this.pauseAt=performance.now();this.releaseAll();this.pad.guard();sound.stopEngine()
    this.raceMenu.show(this.history.target(this.duel.game.time)?.seconds??0,!!this.fullscreen?.active)
    this.studio.changed=true;return true
  }
  pauseKey(e:KeyboardEvent){if(!this.raceMenu)return false;if(this.raceMenu.key(e))return true;if(e.key==='Escape'){e.preventDefault();if(!e.repeat)this.pauseRace();return true}return false}
  private pauseAction=(action:PauseAction)=>{
    if(!this.duel||!this.raceMenu)return
    if(action==='resume'){this.pauseRace();return}
    if(action==='quit'){this.fullscreen?.leave(true);this.quitRace();return}
    if(action==='restart'){const level=this.duel.game.level;this.resumeRace();this.startDuel(level);return}
    if(action==='fullscreen'){if(this.fullscreen?.active)this.fullscreen.leave(true);else this.fullscreen?.enter();this.raceMenu.refresh(this.history.target(this.duel.game.time)?.seconds??0,!!this.fullscreen?.active);return}
    const frame=this.history.rewind(this.duel.game.time)
    if(!frame)return
    this.releaseAll();this.pad.guard();sound.stopEngine()
    restoreRace(this.duel.game,frame.state.race);restoreFlat(this.chassis,frame.state.chassis)
    this.practice.restoreCheckpoint(frame.state.practice);this.strategy.restoreCheckpoint(frame.state.strategy);this.duel.restoreCheckpoint(frame.state.view)
    this.car.steer(this.state.steer);this.studio.setWing(this.state.dynamics.wing,true)
    this.barrierUntil=0;this.instruments.update(this.state,true);this.last='';this.update();this.updateHUD();this.studio.changed=true
    this.stage.dataset.raceSimTime=this.duel.game.time.toFixed(3);this.stage.dataset.raceRewind=frame.seconds.toFixed(3)
    this.raceMenu.refresh(this.history.target(this.duel.game.time)?.seconds??0,!!this.fullscreen?.active)
    this.raceMenu.note(t('已恢复赛车、AI、轮胎和计时至 ','Restored car, rivals, tyres and timing by ')+frame.seconds.toFixed(1)+' s')
  }
  private pausedPad(){
    this.pad.poll(true)
    if(this.pad.pressed(9)||this.pad.pressed(1)){this.resumeRace();return}
    if(this.pad.pressed(12))this.raceMenu?.move(-1)
    if(this.pad.pressed(13))this.raceMenu?.move(1)
    if(this.pad.pressed(0))this.raceMenu?.confirm()
  }
  private attachLCD(){
    const dash=this.car.assemblies.dash
    if(!dash)return
    const canvas=document.createElement('canvas')
    canvas.width=384;canvas.height=216
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.generateMipmaps=false;map.minFilter=T.LinearFilter
    const {frame,bounds}=dash,size=bounds.getSize(new T.Vector3())
    const geometry=new T.PlaneGeometry(size.z*.98,size.y*.96)
    const screen=this.screen=new T.Mesh(geometry,new T.MeshBasicMaterial({map,toneMapped:false}))
    bounds.getCenter(screen.position)
    screen.position.x=bounds.max.x+.0012
    screen.rotation.y=Math.PI/2
    frame.add(screen)
  }
  private paint(speed:number,rpm:number){
    const map=this.screen?.material.map
    if(!map)return
    const g=(map.image as HTMLCanvasElement).getContext('2d')!
    const b=this.state
    g.fillStyle='#060a10';g.fillRect(0,0,384,216)
    for(let i=0;i<16;i++){
      g.fillStyle=i<rpm/limit*16?(i<8?'#42ed98':i<13?'#ff4554':'#599fff'):'#25303e'
      g.fillRect(4+i*23.6,4,20,14)
    }
    g.textAlign='center';g.fillStyle='#fff'
    g.font='bold 162px Arial';g.fillText(gearLabel(b.gear),192,167)
    const alternate=b.displayPage%3
    const figures=alternate===1?[Math.round(b.energy/4*100),Math.round(b.electricKW)]:alternate===2?[Math.round(b.dynamics.brakeBias*1000)/10,Math.round(b.brake*100)]:[speed,rpm]
    g.font='bold 43px Arial';g.fillText(String(figures[0]),65,115)
    g.font='bold 36px Arial';g.fillText(String(figures[1]),317,115)
    g.fillStyle=this.car.team.accent;g.font='bold 22px Arial'
    g.fillText(alternate===1?'ERS %':alternate===2?'BIAS %':'KM/H',65,62);g.fillText(alternate===1?'kW':alternate===2?'BRK %':'RPM',317,62)
    g.fillStyle='#a6b4c6';g.font='bold 20px Arial'
    g.fillText(b.auto?'AUTO':'MAN',65,164);g.fillText(b.pitLimiter?'PIT':b.boost?'BOOST':b.straight?'STR':'COR',317,164)
    g.fillStyle='#27313c';g.fillRect(6,192,179,13);g.fillRect(199,192,179,13)
    g.fillStyle='#fa4151';g.fillRect(185,192,-179*b.brake,13)
    g.fillStyle='#29e394';g.fillRect(199,192,179*b.throttle,13)
    map.needsUpdate=true
  }
  freeze(){
    this.releaseAll()
    const {speed,gear,rpm,steer,travel}=this.state
    const {heave,pitch,roll}=this.chassis
    return {name:'freeze',values:params({capture:1,kmh:speed,gear,rpm,steer,opening:this.studio.aero,
      travel,heave,pitch,roll,ms:0,paused:1})}
  }
  render(){
    this.releaseAll()
    const hold=(id:Input,key:string,text:string)=>`<button data-hold="${id}" aria-pressed="false"><kbd>${key}</kbd>${text}</button>`
    this.angle=undefined
    this.root.innerHTML=`<button data-rig="guide">${icon('Markers',16)} ${t('方向盘导览','Wheel guide')}</button><div class="bench-mode">
      <button data-rig="wheel">${icon('Focus',17)}<span></span><kbd>C</kbd></button>
      <button data-rig="seat">${icon('Eye',17)}<span></span><kbd>V</kbd></button>
      <button data-rig="pit">${t('换胎','Pit')}<kbd>P</kbd></button>
      <button data-rig="wing">${icon('Wind',16)}${t('直道翼','Straight')}<kbd>X</kbd></button>
      <button data-rig="launch" title="${t('起步挑战 · 熄灯后踩油门','Launch test · Press throttle on lights out')}">${icon('Flag',16)}<span></span><kbd>R</kbd></button>
      <button data-do="freeze" title="${t('时间冻结 · F','Freeze time · F')}" aria-label="${t('时间冻结','Freeze time')}">${icon('Timer',17)}</button>
      <button data-do="end-test" title="${t('退出试车','Exit test')}" aria-label="${t('退出试车','Exit test')}">${icon('X',17)}</button></div>
      <div class="bench-controls">
        <div class="steer-pad">${hold('left','A',icon('ArrowLeft',19))}${hold('right','D',icon('ArrowRight',19))}</div>
        <div class="gear-pad"><button data-step="-1" aria-label="${t('降挡','Downshift')}">−<kbd>Q</kbd></button>
        <button data-rig="auto" aria-label="${t('自动换挡','Automatic shifting')}"></button>
        <button data-step="1" aria-label="${t('升挡','Upshift')}">+<kbd>E</kbd></button></div>
        <div class="pedals">${hold('brake','␣ / S','<span class="brake-full">'+t('刹车 / 倒车','Brake / Reverse')+'</span><span class="brake-short">'+t('刹车 / R','Brake / R')+'</span>')}${hold('gas','W',t('油门','Throttle'))}</div>
      </div>
      <div class="bench-meter">
        <div><b data-speed></b><small>KM/H</small></div>
        <strong data-gear></strong>
        <div><b data-rpm></b><small>RPM</small></div>
        <div class="rev-strip"><i></i></div> ${energyMarkup()}
        <div class="start-lights" role="status"><span><i></i><i></i><i></i><i></i><i></i></span><small></small></div>
      </div>
      <div class="bench-note"><b data-angle></b><span></span><em data-load hidden></em><output data-heading></output></div>`
    this.practice.attach(this.root,()=>{
      this.releaseAll()
      this.lights=this.result=undefined
      this.state.grid()
      this.strategy.reset()
      this.car.steer(0);this.car.roll(0)
      this.pad.guard()
      this.last=''
      this.studio.changed=true
    },recovered=>{
      if(!this.duel)return
      if(recovered)this.duel.recover()
      else this.startDuel(this.duel.game.level)
    })
    this.instruments.mount(this.root,this.state)
    this.hud.mount(this.root)
    this.mobile.mount()
    this.guide?.render()
    this.root.insertAdjacentHTML('beforeend','<output class="gamepad-guide" hidden></output><output class="barrier-impact" role="status" hidden>'+t('护栏接触','BARRIER CONTACT')+'</output>')
    this.pit?.render()
    this.root.querySelector('[data-hold=left]')!.setAttribute('aria-label',t('向左转','Steer left'))
    this.root.querySelector('[data-hold=right]')!.setAttribute('aria-label',t('向右转','Steer right'))
    this.root.querySelector<HTMLElement>('[data-hold=brake]')!.title=t('S/↓ 或持续按住踏板：停稳后倒车。空格仅制动。','S/↓ or hold pedal: reverse after stopping. Space only brakes.')
    this.sync()
  }
  private leaveSeat(){
    this.driver?.dispose()
    this.driver=undefined
    this.studio.fixedCamera=undefined
    this.studio.onLook=undefined
    this.stage.classList.remove('driving')
    this.stage.dataset.driveView='car'
  }
  seat(tcam=false){
    if(this.pit)return
    this.view(false)
    this.driver=tcam?new TCamera(this.car):new DriverView(this.car,this.studio,()=>{this.studio.changed=true})
    this.studio.fixedCamera=this.driver.camera
    this.studio.onLook=this.driver.look.drag
    this.studio.onDial=this.turnDial
    this.stage.classList.add('driving')
    this.stage.dataset.driveView=tcam?'tcam':'cockpit'
    this.sync()
  }
  cycleCamera(){
    if(this.driver instanceof TCamera)this.view(false)
    else this.seat(!!this.driver)
  }
  private updateHUD(){
    this.hud.update(this.state,this.practice.lapTiming,!this.pit&&!this.wheel&&!this.guide,!this.duel||this.duel.game.started,this.studio.aero,!!this.duel,!!this.duel&&(!!this.fullscreen?.active||this.duel.game.started))
  }
  private drivingUI(){
    const active=!this.pit&&!this.wheel&&!this.lights&&(!this.duel||this.duel.game.started&&!this.duel.game.result)&&!this.practice.choosing
    this.strategy.visible(!this.pit&&!this.wheel&&!this.guide&&!this.lights&&!this.practice.choosing&&!this.duel?.game.result)
    this.mobile.setAvailable(!this.pit&&!this.wheel&&!this.guide&&!this.lights&&!this.practice.choosing&&!this.duel?.game.result)
    const speed=this.state.speed
    if(!active){this.clean=false;this.slowSince=0}
    else if(speed>=5){this.clean=true;this.slowSince=0}
    else if(speed<2.5&&this.clean){
      const now=performance.now()
      this.slowSince||=now
      if(now-this.slowSince>=650)this.clean=false
    }else this.slowSince=0
    const hidden=this.clean
    this.stage.classList.toggle('drive-clean',hidden)
    this.stage.classList.toggle('drive-keyboard',hidden&&!this.pointerDriving&&this.mobile.mode==='desktop')
    const dock=document.getElementById('dock')!
    dock.inert=hidden
  }
  private requestPit(){
    if(this.practice.path.course?.lap){this.strategy.toggle();return}
    this.enterPit()
  }
  enterPit(){
    if(this.pit||this.duel)return
    this.releaseAll()
    this.view(false)
    this.result=undefined
    this.stage.classList.add('servicing')
    void sound.radio()
    this.practice.show(false)
    this.studio.practice=false
    this.pit=new Pit(this.studio,()=>this.leavePit(true),this.car.compound)
    this.studio.changed=true
  }
  private leavePit(resume:boolean){
    if(!this.pit)return
    const fitted=resume&&this.pit.service.phase==='done'
    if(fitted){
      this.car.fit(this.pit.service.compound);this.state.dynamics.compound=this.pit.service.compound
    }
    this.pit.dispose()
    this.pit=undefined
    this.chassis.lift=0
    this.stage.classList.remove('servicing')
    this.state.grid(fitted)
    this.practice.reset()
    this.studio.practice=true
    if(resume){this.view(false);this.studio.resize()}
  }
  private turnDial=(delta?:number)=>{
    if(delta===undefined){this.dial=undefined;return}
    const start=this.dial??this.state.steer
    this.dial=Math.max(-1,Math.min(1,start+delta/lock))
  }
  teach(onExit?:()=>void){
    if(this.duel||this.pit||this.guide)return
    if(!this.wheel)this.view(true)
    this.releaseAll()
    this.result=undefined
    this.guide=new WheelGuide(this.studio,this.state,action=>{
      if(action==='exit'){if(onExit)onExit();else this.closeGuide();return}
      if(action==='up'||action==='down')this.shift(action==='up'?1:-1)
      if(action==='auto'){this.state.auto=!this.state.auto;this.sync()}
      if(action==='wing')this.wing()
      if(action==='assist')this.root.querySelector<HTMLInputElement>('[data-ease]')!.click()
      if(action==='forward'||action==='back'||action==='reset')
        this.instruments.adjustBias(action==='reset'?undefined:action==='forward'?.5:-.5)
    },!!onExit)
    this.sync()
  }
  closeGuide(){
    if(!this.guide)return
    this.guide.dispose()
    this.guide=undefined
    this.studio.testView(this.wheel)
    this.studio.changed=true
    this.root.querySelector<HTMLButtonElement>('[data-rig=guide]')?.focus({preventScroll:true})
  }
  view(wheel:boolean){
    if(wheel&&this.duel)return
    this.closeGuide()
    this.leaveSeat()
    this.wheel=wheel
    this.stage.dataset.driveView=wheel?'wheel':'car'
    this.practice.show(!wheel)
    this.dial=undefined
    this.studio.onDial=wheel?this.turnDial:undefined
    this.studio.testView(wheel)
    this.refresh()
    this.sync()
  }
  private syncWing(){
    const b=this.state,button=this.root.querySelector<HTMLElement>('[data-rig=wing]')
    button?.setAttribute('aria-pressed',String(b.straight))
    button?.setAttribute('title',t('直道翼手动覆盖 · X；Shift+X 恢复自动','Manual wing override · X; Shift+X toggles automatic'))
    this.stage.dataset.aeroMode=b.aeroAuto?'auto':'manual';this.stage.dataset.aeroPosition=b.straight?'straight':'corner'
  }
  wing(){
    this.state.toggleAero()
    this.studio.setWing(this.state.straight?1:0)
    this.sync()
  }
  private aeroMode(){
    this.state.setAeroAuto(!this.state.aeroAuto)
    this.studio.setWing(this.state.straight?1:0)
    this.sync()
  }
  private launch(){
    this.closeGuide()
    if(this.duel){this.startDuel(this.duel.game.level);return}
    if(this.lights){this.lights=undefined;this.sync();return}
    this.releaseAll()
    sound.stopEngine()
    this.state.grid()
    this.practice.reset()
    this.strategy.reset()
    this.result=undefined
    this.lights=new StartLights(performance.now())
    this.sync()
    this.signal()
  }
  private signal(){
    const lights=this.lights!
    const prev=lights.count,count=lights.frame(performance.now())
    if(prev===count)return
    const tree=this.root.querySelector<HTMLElement>('.start-lights')!
    tree.querySelectorAll('i').forEach((el,i)=>el.classList.toggle('lit',i<count))
    tree.querySelector('small')!.textContent=count?t('熄灯后踩油门','Throttle on lights out'):t('起步！','GO!')
    if(count)sound.click('switch')
    else this.root.querySelector('.bench-note span')!.textContent=t('踩油门！','Throttle!')
  }
  private shift(step:number){
    if(this.lights)return
    if(this.state.shift(step)){sound.click('gear');this.sync()}
  }
  key(e:KeyboardEvent){
    if(this.pit)return this.pit.key(e)
    const code=e.code
    const pedal=pedals[code]??(code==='Enter'?(e.target as HTMLElement).dataset.hold:undefined)
    if(!pedal&&!['KeyQ','KeyE','KeyX','KeyC','KeyR','KeyV','KeyP'].includes(code))return false
    e.preventDefault()
    if(e.repeat)return true
    this.mobile.noteInput('desktop')
    if(pedal)this.press(code,pedal)
    else if(code==='KeyR')this.launch()
    else if(code==='KeyV')this.cycleCamera()
    else if(code==='KeyP')this.requestPit()
    else if(code==='KeyX')e.shiftKey?this.aeroMode():this.wing()
    else if(code==='KeyC')this.duel?this.cycleCamera():this.view(!this.wheel)
    else this.shift(code==='KeyE'?1:-1)
    return true
  }
  private heldInput(key:Input){
    for(const input of this.held.values())if(input===key)return true
    return this.pulses.has(key)
  }
  private press(id:string|number,input:Input){
    this.pointerDriving=typeof id==='number'
    if(input==='gas'&&this.duel&&!this.grid&&!this.duel.game.started&&!this.fullscreen?.active)this.fullscreen?.enter()
    if(input==='gas'&&this.lights){
      this.result=this.lights.reaction(performance.now())
      this.lights=undefined
      if(this.result>=0)this.best=Math.min(this.best??Infinity,this.result)
      this.sync()
      if(this.result<0){sound.click('lock');return}
    }
    this.held.set(id,input)
    // Preserve a short tap even if both events arrive between frames.
    this.pulses.set(input,input==='brake'?.064:.13)
    const opposite=({gas:'brake',brake:'gas',left:'right',right:'left'} as const)[input]
    if(this.pulses.delete(opposite)&&!this.heldInput(opposite))
      this.root.querySelector('[data-hold='+opposite+']')!.setAttribute('aria-pressed','false')
    this.root.querySelector('[data-hold='+input+']')!.setAttribute('aria-pressed','true')
    this.last=''
  }
  private release(id:string|number){
    const input=this.held.get(id)
    if(!input)return
    this.held.delete(id)
    if(!this.heldInput(input))this.root.querySelector('[data-hold='+input+']')!.setAttribute('aria-pressed','false')
    this.last=''
  }
  releaseAll(){
    this.pad.guard()
    this.instruments.clear()
    if(this.lights){this.lights=undefined;this.sync()}
    this.dial=undefined
    this.pulses.clear()
    for(const id of this.held.keys())this.release(id)
    this.root.querySelectorAll('[data-hold]').forEach(el=>el.setAttribute('aria-pressed','false'))
    this.last=''
  }
  private sync(){
    this.strategy.visible(!this.pit&&!this.wheel&&!this.guide&&!this.lights&&!this.practice.choosing&&!this.duel?.game.result)
    this.mobile.setAvailable(!this.pit&&!this.wheel&&!this.guide&&!this.lights&&!this.practice.choosing&&!this.duel?.game.result)
    const b=this.state
    const query=(s:string)=>this.root.querySelector<HTMLElement>(s)!
    query('[data-rig=auto]').textContent=b.auto?t('自动','AUTO'):t('手动','MAN')
    query('[data-rig=auto]').setAttribute('aria-pressed',String(b.auto))
    this.syncWing()
    this.root.classList.toggle('starting',!!this.lights)
    const action=query('[data-rig=launch]')
    action.title=this.duel?t('重新发车 · R','Restart · R'):t('起步挑战 · 熄灯后踩油门','Launch test · Press throttle on lights out')
    action.classList.toggle('early',this.result===-1)
    action.querySelector('span')!.textContent=this.duel?t('重新发车','Restart'):this.lights?t('取消','Cancel'):this.result===undefined?t('起步挑战','Launch'):
      this.result<0?t('抢跑','Early'):this.result+' ms'
    query('.bench-note span').textContent=this.lights?t('等五盏红灯全部熄灭','Wait until all five lights go out'):this.result!==undefined?
      (this.result<0?t('抢跑了 · 点「抢跑」重试','False start · Tap Early to retry'):t('本次最佳 ','Best ')+this.best+t(' ms · 点成绩重试',' ms · Tap time to retry')):
      this.wheel?
      t('拖动方向盘转向 · 松手回正 · 模拟仪表','Drag the wheel to steer · Release to centre · Simulated dash'):
      t('W 加速 · A/D 转向 · 停稳后长按 S 倒车','W throttle · A/D steer · Hold S at rest to reverse')
    query('[data-rig=seat] span').textContent=this.driver instanceof TCamera?t('整车','Car'):this.driver?'T-Cam':t('驾驶','Driver')
    query('[data-rig=seat]').title=t('切换座舱、T-Cam、整车视角 · V','Cycle cockpit, T-Cam, full car · V')
    query('[data-rig=seat]').setAttribute('aria-pressed',String(!!this.driver))
    query('[data-rig=wheel] span').textContent=this.wheel?t('整车','Full car'):t('方向盘','Wheel')
    this.last=''
    this.update()
    this.studio.changed=true
  }
  private update(){
    const b=this.state,speed=Math.round(b.speed),rpm=Math.round(b.rpm)
    const angle=Math.round(b.steer*lock*180/Math.PI)
    if(this.angle!==angle){
      this.angle=angle
      this.root.querySelector('[data-angle]')!.textContent=(angle<0?'← ':angle>0?'→ ':'')+Math.abs(angle)+'°'
    }
    const {heave,pitch,roll}=this.chassis
    const active=!this.pit&&!this.wheel&&!this.lights&&this.result===undefined&&this.chassis.moving
    const course=this.practice.heading
    const id=[speed,rpm,b.gear,b.pitLimiter,b.boost,b.displayPage,b.displayPage===1?Math.round(b.electricKW):b.displayPage===2?b.dynamics.brakeBias:0,course,Math.round(100*b.throttle),Math.round(100*b.brake),active?Math.round(10000*(pitch+roll+heave)):''].join('/')
    if(this.last===id)return false
    this.last=id
    this.root.querySelector<HTMLOutputElement>('[data-heading]')!.hidden=this.wheel
    this.root.querySelector('[data-heading]')!.textContent=t('航向 ','HDG ')+String(course).padStart(3,'0')+'°'
    const readout=this.root.querySelector<HTMLElement>('[data-load]')!
    readout.hidden=!active
    this.root.querySelector<HTMLElement>('.bench-note span')!.hidden=active
    if(active){
      const values=[heave+pitch+roll,heave+pitch-roll,heave-pitch+roll,heave-pitch-roll]
      const labels=t('左前 右前 左后 右后','FL FR RL RR').split(' ')
      readout.textContent=t('模拟压缩 mm  ','Travel mm  ')+values.map((v,i)=>labels[i]+' '+Math.round(v*1000)).join('  ')
    }
    this.root.querySelector('[data-speed]')!.textContent=String(speed)
    this.root.querySelector('[data-gear]')!.textContent=gearLabel(b.gear)
    this.root.querySelector('[data-rpm]')!.textContent=String(rpm)
    this.root.style.setProperty('--rev',String(rpm/limit))
    this.root.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled=!!this.lights||b.gear<=1||b.rates[b.gear-2]*b.speed>limit
    this.root.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled=!!this.lights||b.gear<0||b.gear===8
    this.paint(speed,rpm)
    return true
  }
  private gamepad(dt:number){
    const pad=this.pad,connected=pad.connected
    pad.poll(!!this.pit)
    if(connected!==pad.connected)this.last=''
    if(this.driver?.look.step(dt,pad.lookX,pad.lookY))this.studio.changed=true
    if(!pad.connected)return
    if(!this.driver&&!this.guide)pad.orbit(this.studio,dt,this.pit?.15:.035)
    if(this.pit){this.pit.gamepad(pad);return}
    if(pad.pressed(1)){this.requestPit();return}
    if(pad.pressed(3))this.cycleCamera()
    if(pad.gas||pad.brake||pad.steer){this.pointerDriving=false;this.mobile.noteInput('desktop')}
    if(pad.pressed(0))this.wing()
    if(pad.pressed(4))this.shift(-1)
    if(pad.pressed(5))this.shift(1)
    if(pad.pressed(9)){if(this.duel){this.pauseRace();return}this.state.auto=!this.state.auto;this.sync()}
    if(pad.pressed(2)){this.launch();pad.guard()}
    if(this.lights&&pad.gas){
      this.press('trigger','gas');this.release('trigger')
      if(this.result===-1)pad.guard()
    }
  }
  tick(dt:number){
    if(this.raceMenu?.open){this.pausedPad();return false}
    if(this.practice.choosing){this.drivingUI();this.releaseAll();this.pad.guard();sound.stopEngine();return false}
    this.gamepad(dt)
    if(this.raceMenu?.open)return false
    if(this.duel?.game.result){this.drivingUI();return false}
    if(this.lights)this.signal()
    const b=this.state,last=b.gear,prev=b.steer,speed=b.speed
    const pedal=this.heldInput('gas')?1:Math.max(this.pad.gas,this.lights||this.pit?0:this.instruments.gas)
    const stop=this.pit||this.heldInput('brake')?1:Math.max(this.pad.brake,this.instruments.brake)
    if(this.duel&&!this.duel.ready(pedal)){this.drivingUI();this.updateHUD();return false}
    if(this.duel&&!this.grid&&pedal>0&&!this.duel.game.started&&!this.fullscreen?.active)this.fullscreen?.enter()
    this.recordCheckpoint()
    b.dynamics.compound=this.car.compound??'soft'
    const analog=!this.pit&&!this.heldInput('brake')&&!this.heldInput('gas')&&
      !!(this.pad.gas||this.pad.brake||this.instruments.gas||this.instruments.brake)
    // Space stays a pure brake; S, down-arrow, held touch pedal and full
    // analogue brake can deliberately request reverse after stopping.
    const reverseInput=!this.pit&&!this.lights&&!this.guide&&(!this.duel||this.duel.game.started)&&
      !this.held.has('Space')&&([ ...this.held ].some(([id,input])=>input==='brake'&&(typeof id==='number'||id==='KeyS'||id==='ArrowDown'))||(this.pad.brake>.9)||this.instruments.brake>.9)
    const left=this.heldInput('left'),right=this.heldInput('right'),manualSteer=left||right
    const keyboardSteer=Number(right)-Number(left),tiltSteer=this.mobile.sample(dt)
    const steering=this.pad.rig&&!manualSteer?this.pad.steer:b.assisted(manualSteer?keyboardSteer:this.pad.steer||tiltSteer)
    const servicing=!this.pit&&this.strategy.prepare(dt)
    const gas=servicing?0:+pedal,brake=servicing?1:this.strategy.brake(+stop),rack=servicing||this.pit?0:this.dial??steering
    if(b.updateAero(gas,brake,rack,!!(servicing||this.pit||this.wheel||this.guide||this.lights))){
      this.studio.setWing(b.straight?1:0);this.syncWing()
    }
    b.drive(dt,gas,brake,rack,analog,reverseInput&&!servicing)
    if(!this.pit)this.strategy.tick(dt)
    this.duel?.step(dt)
    const now=performance.now(),impact=b.dynamics.barrierImpact
    if(impact>0){
      if(now>=this.barrierUntil&&impact>1.2)sound.click('lock')
      this.barrierUntil=now+1000
    }
    this.root.querySelector<HTMLOutputElement>('.barrier-impact')!.hidden=now>=this.barrierUntil
    this.drivingUI()
    this.instruments.update(b,!this.pit&&!this.lights)
    if(!this.pit)this.practice.step(b,dt)
    this.practice.show(!this.pit&&!this.wheel)
    this.updateHUD()
    const settling=this.chassis.moving
    this.chassis.step(dt,last<0?-speed:speed,b.gear<0?-b.speed:b.speed,b.steer,b.straight,b.dynamics.ay)
    const pitActive=this.pit&& !['ready','done'].includes(this.pit.service.phase)
    if(this.pit&&pitActive)this.chassis.lift=this.pit.tick(dt,b.speed)
    this.driver?.set(dt,b.speed,b.dynamics.ax,b.dynamics.ay)
    if(!this.duel?.game.result)sound.engine(this.pit&&!b.speed?0:b.rpm,b.throttle,b.gear,!!this.driver,b.dynamics)
    for(const [input,left] of this.pulses){
      if(left>dt){this.pulses.set(input,left-dt);continue}
      this.pulses.delete(input)
      if(!this.heldInput(input)){
        this.root.querySelector('[data-hold='+input+']')!.setAttribute('aria-pressed','false')
        this.last=''
      }
    }
    if(last!==b.gear)sound.click('gear')
    if(prev!==b.steer)this.car.steer(b.steer)
    if(!this.last||this.clock+dt>.04){
      const guide=this.root.querySelector<HTMLOutputElement>('.gamepad-guide')!
      guide.hidden=(!this.pad.connected&&!this.pad.rig)||!!this.pit
      if(!guide.hidden){
        const text=this.pad.rig?this.pad.armed?
          t('模拟器','SIM RIG')+' · '+t('油门 ','THR ')+Math.round(this.pad.gas*100)+'%  '+t('制动 ','BRK ')+Math.round(this.pad.brake*100)+'%':
          t('模拟器待命 · 连接设备并回中、松开踏板','SIM RIG STANDBY · Connect, center, release pedals'):
          'RT '+Math.round(this.pad.gas*100)+'%  LT '+Math.round(this.pad.brake*100)+'%  ·  '+t('LB/RB 换挡　Y 视角　右摇杆环顾','LB/RB Shift　Y View　RS Look')
        if(guide.value!==text)guide.value=text
      }
    }
    this.clock+=dt
    let dirty=false
    if(this.clock>.04||last!==b.gear||!this.last){this.clock=0;dirty=this.update();this.guide?.update()}
    this.recordCheckpoint()
    return !!(this.duel?.game.started||dirty||pitActive||this.practice.fading||settling||this.chassis.moving||prev!==b.steer||speed||b.speed||this.strategy.active||this.strategy.hasWeather)
  }
  dispose(){
    this.raceMenu?.dispose();this.fullscreen?.dispose();this.history.clear();delete this.stage.dataset.raceSimTime;delete this.stage.dataset.raceRewind
    this.guide?.dispose()
    this.guide=undefined
    this.duel?.dispose()
    this.leavePit(false)
    this.leaveSeat()
    this.strategy.dispose()
    this.chassis.dispose()
    this.practice.dispose()
    this.studio.practice=false
    sound.stopEngine()
    this.studio.onDial=undefined
    this.controller.abort()
    this.mobile.dispose()
    this.hud.dispose()
    delete this.stage.dataset.aeroMode;delete this.stage.dataset.aeroPosition
    this.root.remove()
    this.stage.classList.remove('testing','drive-clean','drive-keyboard')
    delete this.stage.dataset.driveView
    document.getElementById('dock')!.inert=false
    if(this.screen){
      this.screen.removeFromParent()
      this.screen.material.map?.dispose()
      this.screen.material.dispose()
      this.screen.geometry.dispose()
    }
    this.car.roll(0);this.car.steer(0)
    this.studio.setWing(this.oldWing,true)
    if(this.wheel)this.studio.testView(false)
    this.studio.resize()
    this.studio.changed=true
  }
}
