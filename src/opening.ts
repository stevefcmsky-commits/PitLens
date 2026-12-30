import {Cutaway} from './cutaway'
import * as T from 'three'
import type {Studio} from './studio'
import {t,icon} from './ui'
import {smooth} from './fitting'

const duration=7.65
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

// The camera moves inside the active WebGL scene. Keep the showroom's
// normal projection as the last frame, including its responsive framing.
export class Opening {
  private root=document.createElement('section')
  private cut:Cutaway
  private events=new AbortController()
  private eye=v()
  private look=v()
  private up=v(0,1,0)
  private rotation=new T.Quaternion()
  private matrix=new T.Matrix4()
  private age=0
  private previous=-1
  private dash:T.Vector3
  private engine:T.Vector3
  private axis:T.Vector3
  private result:()=>void
  constructor(private s:Studio,end:()=>void){
    this.cut=new Cutaway(s)
    this.result=end
    this.dash=s.car.assemblies.dash!.bounds.getCenter(v())
    this.engine=s.car.specimen('v6')!.center.clone()
    this.axis=s.car.specimen('front-wheels')!.center.clone()
    this.root.id='opening'
    this.root.innerHTML=`<small>PITLENS　/　${s.car.team.car}</small>
      <button type="button">${t('跳过','Skip')} ${icon('ChevronRight',15)}</button>
      <div><b></b><span></span></div><i></i>`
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
    this.cut.dispose()
    const s=this.s
    if(s.beforeRender===this.draw)s.beforeRender=undefined
    s.changed=true
    this.result()
  }
  private draw=()=>{
    const {s,age,eye,look,dash,engine,axis}=this,cam=s.camera
    const i=age<1.98?0:age<3.79?1:age<5.46?2:3
    const a=[0,1.98,3.79,5.46,duration]
    const time=(age-a[i])/(a[i+1]-a[i])
    const u=.63*time+.37*smooth(time)
    if(i!==this.previous){
      this.previous=i
      this.root.dataset.shot=String(i)
      this.root.querySelector('b')!.textContent='0'+(i+1)+'　/　04'
      this.root.querySelector('span')!.textContent=[t('前翼','FRONT WING'),t('驾驶舱','COCKPIT'),t('动力单元','POWER UNIT'),s.car.team.car][i]
    }
    this.root.style.setProperty('--progress',String(age/duration))
    this.root.style.setProperty('--cut',String(i===3?1-smooth(time/.74):1))
    const tight=Math.max(0,Math.min(1,(1.78-cam.aspect)/1.1))
    let fov=43+15*tight,roll=0
    this.cut.section(i===2?.19:4)
    if(i===0){
      // Start on the outboard cascade and take the front tyre in parallax.
      eye.set(-3.55+u*1.18,.17+.41*u,.26+1.44*u)
      look.set(-2.48+(axis.x+2.41)*u,.17+.18*u,.32+.31*u)
      roll=-.053+.076*u
      fov=48+14*tight
    }else if(i===1){
      // Rise through the clear opening behind the forward Halo pillar.
      eye.copy(dash);eye.x+=.34-.12*u;eye.y+=.13+.86*u**1.75;eye.z=.016+.063*u
      look.copy(dash);look.x-=.034+.32*u*u;look.y+=.055+.08*u
      fov=62+14*tight-12*u
      roll=.035-u*.062
    }else if(i===2){
      // Separate the cowling and dolly between the sidepod and power unit.
      s.car.assemblies.pose(u*19)
      const open=.88+.12*Math.sin(u*Math.PI)
      for(const piece of s.car.pieces){
        const g=piece.group
        if(piece.key==='engine-cover')g.position.y+=1.14*open
        if(piece.key==='sidepods')g.position.z+=1.38*open*(piece.side||1)
        if(['v6','turbo','electric','exhaust','gearbox'].includes(piece.key))g.visible=true
      }
      eye.copy(engine);eye.x+=-.36+u*.91;eye.y+=.21+.33*u;eye.z=.62+.32*u
      look.copy(engine);look.x+=u*.15;look.y+=.055
      fov=49+tight*15
      roll=.09-u*.12
    }else{
      const yaw=1.13-1.86*u,radius=(4.78+1.9*u)*(1+.42*tight)
      eye.set(radius*Math.sin(yaw),1.02+1.8*Math.sin(u*2.25),radius*Math.cos(yaw))
      look.set(.55*(1-u),.47,0)
      fov=39+19*tight
    }
    const mix=i===3?smooth((time-.34)/.66):0
    this.matrix.lookAt(eye,look,this.up)
    this.rotation.setFromRotationMatrix(this.matrix)
    cam.position.lerp(eye,1-mix)
    cam.quaternion.slerp(this.rotation,1-mix)
    cam.rotateZ(roll)
    const offset=cam.projectionMatrix.elements[9]
    cam.near=.013
    cam.fov=fov+(cam.fov-fov)*mix
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[9]=offset*mix
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
  }
}
