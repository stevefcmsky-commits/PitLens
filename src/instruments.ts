import type {Bench} from './bench'
import {t} from './ui'
import {compounds} from './service'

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
  private tyreCells:HTMLElement[]=[]
  private rubber?:HTMLElement
  private alert?:HTMLElement
  private trim?:HTMLInputElement
  private bias?:HTMLOutputElement
  private condition=''
  private active=new Map<number,number>()
  private last=[-1,-1]
  private lastLoad=''
  private lastEnergy=''
  private on=false
  get gas(){return this.active.get(0)??0}
  get brake(){return this.active.get(1)??0}
  adjustBias(change?:number){
    const bar=this.trim
    if(!bar)return
    bar.valueAsNumber=change==null?60:bar.valueAsNumber+change
    bar.dispatchEvent(new Event('input'))
  }
  clear(){this.active.clear()}
  mount(parent:HTMLElement,rig?:Bench){
    const interactive=!!rig
    this.clear()
    this.last=[-1,-1];this.lastLoad=this.lastEnergy=''
    this.condition=''
    this.root.className='instruments'
    const row=(id:string,label:string)=>`<label class="pressure" data-meter="${id}">
      <span>${label}</span><span class="pressure-track"><i></i></span><output>0%</output>
      <input aria-label="${label}" type="range" min="0" max="100" value="0" ${interactive?'':'disabled'}></label>`
    this.root.innerHTML=`<div class="pedal-meters">${row('gas',t('油门','THR'))}${row('brake',t('刹车','BRK'))}</div>
      <div class="force-orbit" aria-hidden="true"><i></i></div>
      <div class="load-line"><span data-g-load></span><span data-energy></span></div>
      <button type="button" data-details aria-expanded="false">${t('轮胎','Tyres')} ＋</button>
      <div class="tyre-monitor">
        <div class="tyre-caption"><b data-compound-name></b><span data-traction></span>
          ${interactive?`<button type="button" data-balance aria-expanded="false">${t('制动分配','Bias')}</button>`:''}</div>
        <div class="tyre-cells">${t('左前 右前 左后 右后','FL FR RL RR').split(' ').map(label=>`<span>${label} <b>–</b></span>`).join('')}</div>
        ${interactive?`<label class="brake-trim" hidden>${t('前轴基准','Front')}<input type="range" min="52" max="65" value="60" step="0.5" aria-label="${t('基础前轴制动力百分比','Base front brake percentage')}"><output>60%</output></label>
          <label class="brake-help"><input type="checkbox" data-ease>${t('辅助收压','Brake taper')}<span>${t('按车速、转向与轮胎状态减压；非 ABS','Eases pressure with speed, steering and tyre condition; no ABS')}</span></label>`:''}
      </div>`
    this.root.title=interactive?t('按住条形区控制踏板，松手归零。圆点显示惯性方向，最外圈为 5 g。','Hold a bar to modulate a pedal. Release to lift. Outer ring = 5 g.'):t('主机模拟读数','Simulated inputs')
    this.monitor()
    const details=this.root.querySelector<HTMLButtonElement>('[data-details]')!
    details.onclick=()=>{
      const open=details.getAttribute('aria-expanded')==='false'
      details.setAttribute('aria-expanded',String(open))
      details.textContent=t('轮胎','Tyres')+(open?' −':' ＋')
    }
    const setup=this.root.querySelector<HTMLButtonElement>('[data-balance]')
    if(setup&&this.trim&&rig){
      const bar=this.trim
      const help=this.root.querySelector<HTMLInputElement>('[data-ease]')!
      help.checked=rig.brakeAssist
      help.onchange=()=>{rig.brakeAssist=help.checked}
      help.onkeydown=e=>{if(e.code==='Space')e.stopPropagation()}
      bar.valueAsNumber=rig.dynamics.brakeBias*100
      const percentage=()=>{this.bias!.textContent=bar.value+'%'}
      percentage()
      bar.oninput=()=>{rig.dynamics.brakeBias=bar.valueAsNumber/100;percentage()}
      setup.onclick=()=>{
        const label=this.trim!.parentElement!
        label.hidden=!label.hidden
        setup.setAttribute('aria-expanded',String(!label.hidden))
      }
      this.trim.onkeydown=e=>{if(e.key.startsWith('Arrow'))e.stopPropagation()}
      this.trim.onpointerdown=e=>e.stopPropagation()
    }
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
    this.bars=Array.from(this.root.querySelectorAll('.pressure input'))
    this.values=Array.from(this.root.querySelectorAll('.pressure output'))
    this.tyreCells=Array.from(this.root.querySelectorAll('.tyre-cells b'))
    this.rubber=this.root.querySelector('[data-compound-name]')!
    this.alert=this.root.querySelector('[data-traction]')!
    this.bias=this.root.querySelector('.brake-trim output')!
    this.trim=this.root.querySelector('.brake-trim input')!
    this.marker=this.root.querySelector('.force-orbit i')!
    this.load=this.root.querySelector('[data-g-load]')!
    this.power=this.root.querySelector('[data-energy]')!
    this.flow=this.root.querySelector('.load-line')!
  }
  private tyres(b:Bench){
    const d=b.dynamics
    if(this.rubber!.dataset.kind!==d.compound){
      this.rubber!.dataset.kind=d.compound
      this.rubber!.style.setProperty('--rubber',compounds[d.compound])
      this.rubber!.textContent=t(({soft:'软胎',medium:'中性胎',hard:'硬胎',intermediate:'半雨胎',wet:'全雨胎',snow:'带钉雪胎'})[d.compound],d.compound.toUpperCase())+' °C'
    }
    let worn=0,front=false,rear=false,spinning=false,sliding=false
    for(let i=0;i<4;i++){
      const w=d.tyres[i],cell=this.tyreCells[i]
      const heat=Math.round(w.temperature),wear=Math.round(w.wear*100)
      const lock=w.locked,spin=w.spinning
      const slide=w.scrub>.28&&Math.abs(w.angle)>.12
      if(lock){if(w.front)front=true;else rear=true}
      spinning||=spin;sliding||=slide
      worn=Math.max(worn,wear)
      const id=heat+'/'+wear+'/'+lock+'/'+spin+'/'+slide
      if(cell.dataset.sample===id)continue
      cell.dataset.sample=id
      cell.textContent=String(heat)
      cell.parentElement!.style.setProperty('--life',String(1-w.wear))
      cell.parentElement!.dataset.state=lock?'lock':spin?'spin':slide?'slide':heat>115?'hot':heat<78?'cool':'ready'
    }
    const locked=front||rear
    const status=locked?(front&&rear?t('前后抱死','LOCK'):front?t('前轮抱死','FR LOCK'):t('后轮抱死','RR LOCK')):spinning?t('后轮空转','SPIN'):
      sliding?t('侧滑','SLIDE'):
      d.kerb>.6?t('路肩','KERB'):t('磨损 ','Wear ')+worn+'%'
    if(status!==this.condition){
      this.condition=status
      this.alert!.textContent=status
      this.alert!.classList.toggle('warning',locked||spinning||sliding)
    }
  }
  update(b:Bench,allow=true){
    if(!this.marker)return
    this.tyres(b)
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
