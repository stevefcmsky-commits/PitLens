import * as T from 'three'
import type {Studio} from './studio'
import {t,icon} from './ui'
import {duration,Flyby} from './flyby'

export class Opening {
  private root=document.createElement('section')
  private events=new AbortController()
  private motion=new Flyby()
  private rotation=new T.Quaternion()
  private matrix=new T.Matrix4()
  private age=0
  constructor(private s:Studio,private end:()=>void){
    this.root.id='opening'
    this.root.innerHTML=`<small>PITLENS　/　${s.car.team.car}</small>
      <button type="button">${t('跳过','Skip')} ${icon('ChevronRight',15)}</button>
      <div><b>${s.car.team.full}</b><span>${s.car.team.car}</span></div><i></i>`
    document.querySelector('#stage')!.append(this.root)
    const {signal}=this.events
    window.addEventListener('pointerdown',this.stop,{capture:true,signal})
    window.addEventListener('wheel',this.stop,{capture:true,passive:true,signal})
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'||e.key===' '||e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation()}
      this.stop()
    },{capture:true,signal})
    window.addEventListener('hashchange',this.stop,{signal})
    this.root.querySelector('button')!.onclick=this.stop
    s.rotating=false
    s.beforeRender=this.draw
    s.changed=true
  }
  tick(dt:number){
    if(!document.hidden)this.age+=dt
    if(this.age>=duration)this.stop()
    return true
  }
  stop=()=>{
    if(this.events.signal.aborted)return
    this.events.abort()
    this.root.remove()
    if(this.s.beforeRender===this.draw)this.s.beforeRender=undefined
    this.s.changed=true
    this.end()
  }
  private draw=()=>{
    const cam=this.s.camera,t=this.age/duration
    const {eye,target,fov,bank,blend}=this.motion.sample(t,cam.aspect)
    this.root.style.setProperty('--progress',String(t))
    this.root.style.setProperty('--cut',String(1-blend))
    // Studio has already framed its final shot. Interpolate into that actual
    // projection so a resize or a different aspect ratio never causes a cut.
    this.matrix.lookAt(eye,target,cam.up)
    this.rotation.setFromRotationMatrix(this.matrix)
    cam.position.lerp(eye,1-blend)
    cam.quaternion.slerp(this.rotation,1-blend)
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
