import type {Bench} from './bench'
import {t} from './ui'

// Pressure strips show the same pedal state used by the integrator. A press
// at any point requests that pressure until release, including on touchscreens.
export class Instruments {
  private root=document.createElement('div')
  private bars:HTMLInputElement[]=[]
  private values:HTMLOutputElement[]=[]
  private marker?:HTMLElement
  private flow?:HTMLElement
  private load?:HTMLElement
  private power?:HTMLElement
  private active=new Map<number,number>()
  private last=[-1,-1]
  private lastLoad=''
  private lastEnergy=''
  private on=false
  get gas(){return this.active.get(0)??0}
  get brake(){return this.active.get(1)??0}
  clear(){this.active.clear()}
  mount(parent:HTMLElement,interactive:boolean){
    this.clear()
    this.last=[-1,-1];this.lastLoad=this.lastEnergy=''
    this.root.className='instruments'
    const row=(id:string,label:string)=>`<label class="pressure" data-meter="${id}">
      <span>${label}</span><span class="pressure-track"><i></i></span><output>0%</output>
      <input aria-label="${label}" type="range" min="0" max="100" value="0" ${interactive?'':'disabled'}></label>`
    this.root.innerHTML=`<div class="pedal-meters">${row('gas',t('油门','THR'))}${row('brake',t('刹车','BRK'))}</div>
      <div class="force-orbit" aria-hidden="true"><i></i></div>
      <div class="load-line"><span data-g-load></span><span data-energy></span></div>`
    this.root.title=interactive?t('按住条形区控制踏板，松手归零。圆点显示惯性方向，最外圈为 5 g。','Hold a bar to modulate a pedal. Release to lift. Outer ring = 5 g.'):t('主机模拟读数','Simulated inputs')
    this.monitor()
    this.bars.forEach((bar,i)=>{
      const stop=()=>this.active.delete(i)
      bar.onpointerdown=e=>{
        if(e.button!==0)return
        bar.setPointerCapture(e.pointerId)
        e.stopPropagation()
      }
      bar.oninput=()=>this.active.set(i,bar.valueAsNumber/100)
      bar.onpointerup=bar.onpointercancel=bar.onlostpointercapture=bar.onblur=bar.onkeyup=stop
      bar.onkeydown=e=>{
        if(e.key.startsWith('Arrow'))e.stopPropagation()
      }
    })
    parent.append(this.root)
    this.on=interactive
  }
  private monitor(){
    this.bars=Array.from(this.root.querySelectorAll('input'))
    this.values=Array.from(this.root.querySelectorAll('output'))
    this.marker=this.root.querySelector('.force-orbit i')!
    this.load=this.root.querySelector('[data-g-load]')!
    this.power=this.root.querySelector('[data-energy]')!
    this.flow=this.root.querySelector('.load-line')!
  }
  update(b:Bench,allow=true){
    if(!this.marker)return
    if(this.on!==allow){
      this.on=allow
      if(!allow)this.clear()
      for(const bar of this.bars)bar.disabled=!allow
    }
    for(let i=0;i<2;i++){
      const value=Math.round(100*(i?b.brake:b.throttle))
      const bar=this.bars[i]
      if(!this.active.has(i)&&bar.valueAsNumber!==value)bar.valueAsNumber=value
      if(this.last[i]===value)continue
      this.last[i]=value
      this.values[i].textContent=value+'%'
      bar.parentElement!.style.setProperty('--pressure',String(value/100))
    }
    const {ax,ay,runoff}=b.dynamics
    const g=Math.hypot(ax,ay)/9.81
    const scale=28/(9.81*Math.max(5,g))
    const text=(runoff>.6?t('缓冲区 ','OFF '):'')+g.toFixed(2)+' g'
    if(text!==this.lastLoad){this.load!.textContent=text;this.lastLoad=text}
    this.marker.style.transform=`translate(${(ay*scale).toFixed(1)}px,${(ax*scale).toFixed(1)}px)`
    const energy='ERS '+Math.round(b.energy*25)+'%'
    if(energy!==this.lastEnergy){
      this.power!.textContent=energy;this.lastEnergy=energy
    }
    this.flow!.style.setProperty('--charge',String(b.energy*.25))
  }
}
