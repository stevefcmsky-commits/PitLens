import {TiltFilter,autoInputMode,type InputMode,type InputPreference} from './tilt-input.ts'
import {t} from './ui'
type TiltState='off'|'permission'|'waiting'|'active'|'flat'|'stale'|'denied'|'unavailable'|'paused'
type OrientationProvider=typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<PermissionState>}
function screenAngle(){
  const modern=window.screen.orientation?.angle,legacy=(window as Window&{orientation?:number}).orientation
  const a=typeof modern==='number'&&Number.isFinite(modern)?modern:typeof legacy==='number'?legacy:0
  return ((Math.round(a/90)*90)%360+360)%360
}
const liveStates=new Set<TiltState>(['permission','waiting','active','flat','stale'])
const modePrefs:InputPreference[]=['auto','touch','desktop']
/** Shared direct/racing controls. No sensor is subscribed before a user gesture. */
export class MobileDrive{
  private abort=new AbortController()
  private sensorAbort?:AbortController
  private interval?:number
  private requestEpoch=0
  private since=0
  private latest=0
  private orientation=screenAngle()
  private filter=new TiltFilter()
  private state:TiltState='off'
  private panel=document.createElement('div')
  private available=true
  private preference:InputPreference='auto'
  private recentTouch=false
  private observer:MutationObserver
  private coarse=matchMedia('(pointer:coarse)')
  private fine=matchMedia('(pointer:fine)')
  private hover=matchMedia('(hover:hover)')
  private readonly modeButton:HTMLButtonElement
  private readonly gyroButton:HTMLButtonElement
  private readonly centerButton:HTMLButtonElement
  private readonly status:HTMLOutputElement
  private lastKey=''
  mode:InputMode='desktop'
  constructor(private root:HTMLElement,private changed:()=>void=()=>{}){
    const signal=this.abort.signal
    this.panel.className='drive-input-panel'
    this.panel.innerHTML=`<button type="button" data-input-mode></button><button type="button" data-gyro aria-pressed="false"></button>
      <button type="button" data-gyro-center hidden>↺ <span>${t('回中','Center')}</span></button><output class="drive-input-status" aria-live="polite" role="status"></output>`
    this.modeButton=this.panel.querySelector('[data-input-mode]')!
    this.gyroButton=this.panel.querySelector('[data-gyro]')!
    this.centerButton=this.panel.querySelector('[data-gyro-center]')!
    this.status=this.panel.querySelector('output')!
    this.modeButton.addEventListener('click',()=>{
      this.preference=modePrefs[(modePrefs.indexOf(this.preference)+1)%modePrefs.length]
      this.detect();this.paint()
    },{signal})
    this.gyroButton.addEventListener('click',()=>{if(this.enabled)this.disable();else void this.enable()},{signal})
    this.centerButton.addEventListener('click',()=>this.recenter(),{signal})
    this.panel.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter')e.stopPropagation()},{signal})
    this.root.addEventListener('pointerdown',e=>{
      // An explicit setting tap should not override the chosen input mode.
      if((e.target as Element).closest('.drive-input-panel'))return
      if(e.pointerType==='touch'||e.pointerType==='pen')this.noteInput('touch')
      else if(e.pointerType==='mouse')this.noteInput('desktop')
    },{signal,capture:true,passive:true})
    const detect=()=>{this.detect();this.orientationChange()}
    for(const m of [this.coarse,this.fine,this.hover])m.addEventListener('change',detect,{signal})
    window.addEventListener('resize',detect,{signal,passive:true})
    window.addEventListener('orientationchange',detect,{signal})
    window.screen.orientation?.addEventListener('change',detect,{signal})
    window.addEventListener('blur',()=>{if(this.state!=='permission')this.pause()},{signal})
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause()},{signal})
    // The lab challenge deck replaces its HTML on retry or finish. Do
    // not leave a hidden gyroscope subscribed after the controls disappear.
    this.observer=new MutationObserver(()=>this.mount())
    this.observer.observe(this.root,{childList:true})
    this.detect()
    this.mount()
  }
  get enabled(){return liveStates.has(this.state)}
  private detect(){
    const auto=autoInputMode({
      coarse:this.coarse.matches,fine:this.fine.matches,hover:this.hover.matches,
      touchPoints:navigator.maxTouchPoints??0,shortSide:Math.min(window.innerWidth,window.innerHeight)
    },this.recentTouch)
    const next=this.preference==='auto'?auto:this.preference
    if(next!==this.mode){this.mode=next;if(next==='desktop'&&this.enabled)this.pause();this.changed()}
    this.root.dataset.driveInputMode=this.mode
    this.root.dataset.driveInputPreference=this.preference
    this.paint()
  }
  noteInput(mode:InputMode){
    const next=mode==='touch'
    if(next===this.recentTouch)return
    this.recentTouch=next;this.detect()
  }
  mount(){
    const controls=!!this.root.querySelector('[data-hold=left]')&&!!this.root.querySelector('[data-hold=right]')
    if(!controls){if(this.enabled)this.disable();this.panel.remove();return}
    if(this.panel.parentNode!==this.root)this.root.append(this.panel)
    this.paint()
  }
  setAvailable(available:boolean){
    if(available===this.available)return
    this.available=available
    if(!available&&this.enabled)this.pause()
    this.paint()
  }
  private paint(){
    const label=this.preference==='auto'?(this.mode==='touch'?t('自动 · 触屏','Auto · Touch'):t('自动 · 电脑','Auto · PC')):
      this.mode==='touch'?t('触屏','Touch'):t('电脑','PC')
    const status:Record<TiltState,string>={off:t('触控方向键','Touch steering'),permission:t('请求传感器权限','Requesting sensors'),
      waiting:t('保持手机自然姿势','Hold phone naturally'),active:t('倾斜转向 · 已校准','Tilt · calibrated'),
      flat:t('请将屏幕向自己倾起','Tilt phone toward you'),stale:t('移动手机以重新校准','Move phone to recenter'),
      denied:t('权限未授予 · 使用触控','Permission denied · use touch'),
      unavailable:t('传感器不可用 · 使用触控','Sensor unavailable · use touch'),paused:t('已安全关闭 · 使用触控','Paused · use touch')}
    const text=this.state==='off'&&this.mode==='desktop'?t('键盘 / 手柄','Keyboard / controller'):status[this.state]
    const key=[label,text,this.mode,this.state,this.available].join('|')
    if(key===this.lastKey)return
    this.lastKey=key
    this.panel.hidden=!this.available
    this.panel.dataset.mode=this.mode
    this.panel.dataset.gyroState=this.state
    this.modeButton.textContent=label
    this.modeButton.title=t('切换：自动识别 / 触屏 / 电脑','Cycle: Auto detect / Touch / PC')
    this.modeButton.setAttribute('aria-label',this.modeButton.title+': '+label)
    this.gyroButton.hidden=this.mode!=='touch'
    this.gyroButton.textContent=this.enabled?t('陀螺仪 开','Gyro ON'):t('陀螺仪 关','Gyro OFF')
    this.gyroButton.setAttribute('aria-pressed',String(this.enabled))
    this.gyroButton.title=t('可选手机倾斜转向；关闭时方向键保持可用','Optional phone tilt steering; touch arrows remain available')
    this.centerButton.hidden=!this.enabled||this.state==='permission'
    this.centerButton.title=t('保持自然握持姿势，重新校准直行方向','Hold the phone naturally and calibrate straight ahead')
    this.centerButton.setAttribute('aria-label',this.centerButton.title)
    this.status.textContent=text;this.status.title=text
  }
  private setState(state:TiltState){
    if(this.state===state)return
    this.state=state;this.paint();this.changed()
  }
  async enable(){
    if(!this.available||this.enabled||this.mode!=='touch')return
    this.filter.reset();const epoch=++this.requestEpoch
    if(!window.isSecureContext||!window.DeviceOrientationEvent){this.setState('unavailable');return}
    const provider=window.DeviceOrientationEvent as OrientationProvider
    this.setState('permission')
    try{
      // iOS requires this very call during button-click activation.
      if(typeof provider.requestPermission==='function'){
        const permission=await provider.requestPermission()
        if(epoch!==this.requestEpoch)return
        if(permission!=='granted'){this.setState('denied');return}
      }
    }catch{if(epoch===this.requestEpoch)this.setState('denied');return}
    if(epoch!==this.requestEpoch)return
    if(document.hidden||!this.available||this.mode!=='touch'){this.pause();return}
    const c=this.sensorAbort=new AbortController()
    this.orientation=screenAngle();this.since=performance.now();this.latest=0
    window.addEventListener('deviceorientation',e=>this.receive(e),{signal:c.signal,passive:true})
    this.interval=window.setInterval(()=>this.check(),250)
    this.setState('waiting')
  }
  private receive(e:DeviceOrientationEvent){
    if(!this.enabled||document.hidden)return
    this.latest=performance.now()
    if(e.beta==null||e.gamma==null||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma)){
      // Null-only events are not sensor data; expire the initial wait.
      if(this.state!=='waiting'){this.filter.reset();this.setState('waiting');this.since=this.latest}
      return
    }
    this.orientation=screenAngle()
    const before=this.filter.demanded
    if(!this.filter.read(e.beta,e.gamma,this.orientation)){
      this.setState('flat');this.changed();return
    }
    this.setState('active');if(Math.abs(this.filter.demanded-before)>.001)this.changed()
  }
  private check(){
    if(!this.enabled||this.state==='permission')return
    const now=performance.now()
    if(this.state==='waiting'&&now-this.since>3000){this.disable('unavailable');return}
    // A browser may emit only significant changes. Keep an intentional
    // held turn for a reasonable interval, but never command an indefinitely
    // frozen sensor reading (recenter on the next valid event).
    if((this.state==='active'||this.state==='flat')&&now-this.latest>4000){
      this.filter.reset();this.setState('stale')
    }
  }
  private orientationChange(){
    const angle=screenAngle()
    if(angle===this.orientation)return
    this.orientation=angle
    if(this.enabled&&this.state!=='permission')this.recenter()
  }
  recenter(){
    if(!this.enabled||this.state==='permission')return
    this.filter.reset();this.since=performance.now();this.setState('waiting');this.changed()
  }
  sample(dt:number){
    this.check()
    return this.state==='active'?this.filter.step(dt):0
  }
  pause(){if(this.enabled)this.disable('paused')}
  disable(state:TiltState='off'){
    ++this.requestEpoch
    this.sensorAbort?.abort();this.sensorAbort=undefined
    if(this.interval!==undefined){window.clearInterval(this.interval);this.interval=undefined}
    this.filter.reset();this.latest=0;this.setState(state);this.changed()
  }
  dispose(){
    this.disable();this.abort.abort();this.observer.disconnect();this.panel.remove()
    delete this.root.dataset.driveInputMode;delete this.root.dataset.driveInputPreference
  }
}
