import * as T from 'three'
import type {Studio} from './studio'
import {t,icon,logo} from './ui'
import {sampleLap} from './telemetry'
import {sound} from './sound'
import {Bench} from './bench'
import {LaunchLights} from './launch-lights'
import {duration,Flyby} from './flyby'

export class Opening {
  private root=document.createElement('section')
  private wall=document.createElement('div')
  private events=new AbortController()
  private motion=new Flyby()
  private finalAim=new T.Vector3()
  private lights:LaunchLights
  private bench:Bench
  private readout:HTMLElement
  private gear:HTMLElement
  private age=0
  private running=false
  private holding=false
  private pace=1
  private late=0
  private controls=document.querySelectorAll<HTMLElement>('#bar,#dock,#overlay')
  constructor(private s:Studio,private end:()=>void){
    const team=s.car.team,lap=sampleLap(team)
    this.bench=new Bench(team.id)
    this.lights=new LaunchLights(s.scene,team.accent)
    this.wall.className='team-wall'
    this.wall.textContent=team.name.toUpperCase()
    this.wall.style.setProperty('--size',Math.min(23,156/team.name.length)+'vw')
    document.querySelector('#horizon')!.append(this.wall)
    this.root.id='opening'
    this.root.dataset.state='waiting'
    this.root.innerHTML=`<div class="brand">${logo}</div>
      <button type="button" data-skip>${t('直接进入展厅','Skip to showroom')} ${icon('ChevronRight',16)}</button>
      <div class="launch-title"><small>${team.car}　/　${lap.number}</small><strong>${lap.driver}</strong></div>
      <div class="launch-meter"><b>000</b><span>KM/H<em>N</em></span></div>
      <button type="button" data-launch><span>${icon('ChevronRight',17)}${icon('ChevronRight',17)}</span>
        ${t('长按加速','Hold to launch')} <kbd>${t('空格','SPACE')}</kbd></button>
      <div class="launch-line" aria-hidden="true"><i></i></div>`
    this.readout=this.root.querySelector('.launch-meter b')!
    this.gear=this.root.querySelector('em')!
    document.body.classList.add('launching')
    document.querySelector('#stage')!.append(this.root)
    this.controls.forEach(el=>el.inert=true)
    const {signal}=this.events
    window.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.stop()}
      else if(e.code==='Space'||e.key===' '||e.key==='Enter'&&e.target!==skip){
        e.preventDefault();e.stopImmediatePropagation()
        if(!e.repeat){this.holding=e.key!=='Enter';this.launch()}
      }
    },{capture:true,signal})
    window.addEventListener('keyup',e=>{if(e.code==='Space'||e.key===' ')this.holding=false},{signal})
    window.addEventListener('blur',()=>this.holding=false,{signal})
    window.addEventListener('hashchange',this.stop,{signal})
    const skip=this.root.querySelector<HTMLButtonElement>('[data-skip]')!
    skip.onclick=this.stop
    const button=this.root.querySelector<HTMLButtonElement>('[data-launch]')!
    button.onclick=this.launch
    button.oncontextmenu=e=>e.preventDefault()
    button.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      button.setPointerCapture(e.pointerId)
      this.holding=true
      this.launch()
    }
    button.onlostpointercapture=()=>this.holding=false
    s.rotating=false
    s.beforeRender=this.draw
    s.changed=true
  }
  private launch=()=>{
    if(this.running)return
    this.running=true
    this.root.dataset.state='running'
    sound.driving()
    sound.start()
  }
  tick(dt:number){
    if(!this.running||document.hidden)return false
    // Reduce the drawing buffer once on slower devices, leaving the static
    // car, instruments and subsequent showroom at full resolution.
    if(this.age<2.3&&dt>.032&&++this.late===8){
      const {canvas}=this.s
      this.s.openingPixelLimit=Math.max(410000,canvas.width*canvas.height*.55)
      this.s.resize()
    }
    this.pace+=((1.18+(this.holding?.48:0)*(1-T.MathUtils.smoothstep(this.age/duration,.46,.8)))-this.pace)*(1-Math.exp(-dt*7))
    const step=dt*this.pace
    this.age+=step*(1-.31*T.MathUtils.smoothstep(this.age/duration,.51,.87))
    if(this.age>=duration){this.stop();return true}
    const t=this.age/duration,b=this.bench
    // Use the driving model for speed, gear changes, wheel rotation and
    // lamp travel. A short brake phase brings the car onto the display floor.
    b.step(step*2.04,1-T.MathUtils.smoothstep(t,.46,.53),.52*T.MathUtils.smoothstep(t,.53,.62),0)
    this.root.classList.toggle('pressed',this.holding)
    this.s.car.roll(b.travel)
    this.lights.update(b.travel*1.43,b.speed*1.43,1-T.MathUtils.smootherstep(t,.67,.92))
    if(t<.65||b.speed>2)sound.engine(b.rpm,b.throttle,b.gear,false,b.dynamics)
    else sound.stopEngine()
    const speed=String(Math.round(b.speed)).padStart(3,'0'),gear=b.speed<1?'N':String(b.gear)
    if(speed!==this.readout.textContent)this.readout.textContent=speed
    if(gear!==this.gear.textContent)this.gear.textContent=gear
    return true
  }
  stop=()=>{
    if(this.events.signal.aborted)return
    this.events.abort()
    this.lights.dispose()
    if(this.age<duration)this.s.car.roll(0)
    if(this.running)sound.stopEngine()
    this.wall.remove()
    this.root.remove()
    this.controls.forEach(el=>el.inert=false)
    document.body.classList.remove('launching')
    document.body.style.removeProperty('--return')
    if(this.s.beforeRender===this.draw)this.s.beforeRender=undefined
    if(Number.isFinite(this.s.openingPixelLimit)){
      this.s.openingPixelLimit=Infinity
      this.s.resize()
    }
    this.s.changed=true
    this.end()
  }
  private draw=()=>{
    const cam=this.s.camera,t=this.age/duration
    const {eye,target,fov,bank,blend}=this.motion.sample(t,cam.aspect)
    this.root.style.setProperty('--progress',String(t))
    this.root.style.setProperty('--cut',String(1-T.MathUtils.smoothstep(t,.69,.79)))
    this.wall.style.opacity=String(1-T.MathUtils.smootherstep(t,0,.22))
    if(t>.79)document.body.style.setProperty('--return',String(T.MathUtils.smootherstep(t,.79,1)))
    // Studio has already framed its final shot. Interpolate into that actual
    // projection so a resize or a different aspect ratio never causes a cut.
    // Interpolate direction and radius separately. A straight camera chord
    // would dive into the body when turning around the rear axle.
    const radius=eye.distanceTo(target)
    cam.getWorldDirection(this.finalAim)
    const finalRadius=-this.finalAim.dot(cam.position)
    this.finalAim.multiplyScalar(finalRadius).add(cam.position)
    eye.sub(target).normalize()
    cam.position.sub(this.finalAim).normalize().lerp(eye,1-blend).normalize()
    target.lerp(this.finalAim,blend)
    cam.position.multiplyScalar(T.MathUtils.lerp(radius,finalRadius,blend)).add(target)
    cam.lookAt(target)
    cam.rotateZ(bank)
    const offset=cam.projectionMatrix.elements[9]
    cam.near=.018
    cam.fov=fov+(cam.fov-fov)*blend
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[9]=offset*blend
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
  }
}
