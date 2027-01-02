import * as T from 'three'
import {lock,gearLabel,type Bench} from './bench'
import type {Studio} from './studio'
import {icon,t} from './ui'

// The function map is illustrative. Use each model's own LCD, hub and rim
// positions. A paddle sits behind the grip; the screen is on its own layer.
function stations(){
  return [
    {name:t('换挡灯','Shift lights'),id:'SHIFT LIGHTS',angle:-90,
      text:t('按住油门，灯带随转速逐格亮起。切到手动换挡，在灯带变蓝时升挡，观察转速回落。','Hold the throttle to light the strip. Switch to manual and upshift as the lights turn blue. Watch the revs drop.')},
    {name:t('换挡拨片','Paddles'),id:'PADDLES',angle:-20,
      text:t('右拨片升挡，左拨片降挡。拨动后切换为手动。如果降挡会让发动机超转，变速箱会拒绝这次操作。','Right shifts up, left shifts down. Using a paddle selects manual mode. A downshift that would over-rev the engine is rejected.')},
    {name:t('制动分配','Brake balance'),id:'BRAKE BALANCE',angle:148,
      text:t('把更多制动力分给前轮，重刹时车尾更稳，前轮也更容易抱死。试着后移一点，再用相同速度刹车。','More front bias steadies the rear but makes front lock-up more likely. Shift the balance back a little and brake from the same speed.')},
    {name:t('仪表屏','Display'),id:'DISPLAY',angle:-48,
      text:t('中央是挡位，两侧显示车速和转速。切换翼面，右下角会在直道 STR 和弯道 COR 之间切换。下方红绿条是刹车和油门。','Gear sits between speed and rpm. Switch the wings and watch STR or COR change at the bottom right. The red and green bars show brake and throttle.')},
    {name:t('转向握把','Steering'),id:'STEERING',angle:-163,
      text:t('拖动握把，松手回正。低速时从中位向任一侧可转半圈，左右打满合计一圈。高速会降低键盘和摇杆的转向幅度。','Drag the rim and release to centre. At low speed the simulated wheel turns half a turn each way. Keys and sticks get gentler at speed.')}
  ]
}

type Action='up'|'down'|'auto'|'forward'|'back'|'reset'|'wing'|'assist'|'exit'
export class WheelGuide{
  private root=document.createElement('section')
  private pages=stations()
  private pins:HTMLButtonElement[]=[]
  private lines:SVGLineElement[]=[]
  private targets:HTMLButtonElement[]=[]
  private info:HTMLElement
  private value!:HTMLElement
  private sub!:HTMLElement
  private hint!:HTMLElement
  private index=2
  private msgUntil=0
  private hub=new T.Vector3()
  private point=new T.Vector3()
  private size=0
  private cx=0
  private cy=0
  private compact=false
  private pulse?:Animation
  private reduce=matchMedia('(prefers-reduced-motion:reduce)')
  constructor(private s:Studio,private b:Bench,private act:(a:Action)=>void){
    this.root.className='wheel-guide'
    this.root.innerHTML=`<div class="wg-head"><strong>${s.car.team.car} <small></small></strong>
      <button data-guide="exit"></button></div>
      <svg class="wg-lines" aria-hidden="true">${this.pages.map(()=>'<line/>').join('')}</svg>
      ${this.pages.map((_,i)=>`<button class="wg-pin" data-page="${i}">0${i+1}</button>
        <button class="wg-spot" data-page="${i}" tabindex="-1" aria-hidden="true"></button>`).join('')}
      <div class="wg-info"></div><div class="wg-note"><span></span><small></small></div>`
    this.info=this.root.querySelector('.wg-info')!
    this.pins=Array.from(this.root.querySelectorAll('.wg-pin'))
    this.targets=Array.from(this.root.querySelectorAll('.wg-spot'))
    this.lines=Array.from(this.root.querySelectorAll('.wg-lines line'))
    this.root.onclick=e=>{
      const el=(e.target as Element).closest('button')
      if(!el)return
      const {page,guide}=el.dataset
      if(page!=null){
        this.select(+page)
        if(!el.isConnected)this.info.querySelector<HTMLButtonElement>(el.className.includes('prev')?'.wg-prev':'.wg-next')?.focus({preventScroll:true})
      }
      if(guide){
        const before=this.b.gear
        this.act(guide as Action)
        if((guide==='up'||guide==='down')&&before===this.b.gear){
          this.hint.textContent=guide==='up'?t('已在最高挡','Top gear'):before===1?t('已在一挡','First gear'):t('转速过高，已保护变速箱','Downshift blocked · over-rev')
          this.msgUntil=performance.now()+1600
        }
        this.update()
      }
    }
    const stage=document.getElementById('stage')!
    stage.classList.add('guided')
    stage.append(this.root)
    this.render()
    s.fixedCamera=this.camera
    s.resize()
  }
  render(){
    this.pages=stations()
    const text=(selector:string,copy:string)=>this.root.querySelector(selector)!.textContent=copy
    text('.wg-head small',t('方向盘导览','WHEEL GUIDE'))
    this.root.querySelector('[data-guide=exit]')!.innerHTML=t('退出导览','Exit guide')+icon('X',15)
    text('.wg-note span',t('拖动方向盘转向 · 点选标记试用控件','Drag the wheel to steer · Select a marker to try a control'))
    text('.wg-note small',t('功能示意 / 各车队键位有差异','Illustration / layouts vary by team'))
    this.root.setAttribute('aria-label',t('互动方向盘','Interactive steering wheel'))
    this.pins.forEach((el,i)=>{el.title=this.pages[i].name;el.setAttribute('aria-label',el.title)})
    this.select(this.index)
  }
  private select(i:number){
    this.index=i
    this.msgUntil=0
    const n=this.pages.length,item=this.pages[i],prev=(i+n-1)%n,next=(i+1)%n
    const button=(key:Action,label='')=>`<button data-guide="${key}">${label}</button>`
    const up=button('up',t('升挡 +','Shift +')),lower=button('down',t('降挡 −','Shift −'))
    const actions=[button('auto')+up,lower+up+button('auto'),
      button('back','− 0.5%')+button('forward','+ 0.5%')+button('reset',t('复位','Reset')),
      button('wing'),`<span>${t('按住下方方向键，或直接拖动握把','Hold the arrows below or drag a grip')}</span>`]
    this.info.innerHTML=`<div class="wg-sheet">
      <small class="wg-id">0${i+1} &nbsp; / &nbsp; ${item.id}</small>
      <h2 aria-live="polite">${item.name}</h2><p>${item.text}</p>
      <div class="wg-reading"><b></b><span></span></div>
      <div class="wg-actions">${actions[i]}</div>
      <div class="wg-status">${i===2?button('assist'):''}<span role="status"></span></div>
      </div>
      <div class="wg-nav"><button class="wg-prev" data-page="${prev}">${icon('ChevronLeft',16)}${this.pages[prev].name}</button>
      <button class="wg-next" data-page="${next}">${this.pages[next].name}${icon('ChevronRight',16)}</button></div>`
    this.pins.forEach((el,j)=>{
      el.setAttribute('aria-pressed',String(i===j))
      this.lines[j].classList.toggle('lit',i===j)
      this.targets[j].classList.toggle('lit',i===j)
    })
    this.value=this.info.querySelector('.wg-reading b')!
    this.sub=this.info.querySelector('.wg-reading span')!
    this.hint=this.info.querySelector('.wg-status span')!
    this.pulse?.cancel()
    if(!this.reduce.matches)this.pulse=this.info.firstElementChild!.animate([
      {opacity:.6,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}
    ],{duration:185,easing:'ease-out'})
    this.update()
    this.s.changed=true
  }
  update(){
    const b=this.b,i=this.index,d=b.dynamics
    const write=(el:Element,str:string)=>{if(el.textContent!==str)el.textContent=str}
    const action=(key:Action)=>this.info.querySelector<HTMLButtonElement>('[data-guide='+key+']')!
    let value='',unit='',hint=''
    if(i===0||i===1){
      value=i?gearLabel(b.gear):String(Math.round(b.rpm))
      unit=i?t('挡','GEAR'):'RPM'
      write(action('auto'),b.auto?t('切到手动','Manual'):t('切到自动','Auto'))
      hint=b.auto?t('自动换挡','Automatic'):t('手动换挡 · Q / E','Manual · Q / E')
    }else if(i===2){
      const pct=d.brakeBias*100
      value=pct.toFixed(1);unit=t('% 前轴','% FRONT')
      action('back').disabled=pct<=52;action('forward').disabled=pct>=65
      action('assist').setAttribute('aria-pressed',String(b.brakeAssist))
      write(action('assist'),t('辅助收压 ','Taper ')+(b.brakeAssist?t('开','ON'):t('关','OFF')))
      const front=d.tyres.some(w=>w.front&&w.locked),rear=d.tyres.some(w=>!w.front&&w.locked)
      hint=front&&rear?t('前后轮抱死','Both axles locked'):front?t('前轮抱死','Front lock'):rear?t('后轮抱死','Rear lock'):t('制动 ','Brake ')+Math.round(b.brake*100)+'%'
      this.hint.classList.toggle('warn',front||rear)
    }else if(i===3){
      value=b.straight?'STR':'COR'
      unit=b.straight?t('直道模式','Straight'):t('弯道模式','Corner')
      write(action('wing'),b.straight?t('切回弯道翼','Corner mode'):t('切换直道翼','Straight mode'))
      hint=Math.round(b.speed)+' km/h  ·  '+Math.round(b.rpm)+' RPM'
    }else{
      const angle=Math.round(b.steer*lock*180/Math.PI)
      value=Math.abs(angle)+'°'
      unit=angle<0?t('左转','Left'):angle>0?t('右转','Right'):t('回正','Centred')
    }
    write(this.value,value);write(this.sub,unit)
    if(performance.now()>=this.msgUntil)write(this.hint,hint)
  }
  // Frame the actual wheel in the clear space beside/above the caption.
  // The same off-centre projection is used by Studio for pointer steering.
  private camera=(c:T.PerspectiveCamera)=>{
    const a=this.s.car.assemblies,rim=a.handwheel
    if(!rim)return
    const w=this.root.clientWidth,h=this.root.clientHeight
    if(!w||!h)return
    const sheet=this.info
    this.compact=sheet.offsetTop>h*.24
    const left=this.compact?w:sheet.offsetLeft
    const top=this.compact?sheet.offsetTop:h
    this.cx=left*.5;this.cy=this.compact?top*.5+17:top*.5
    this.size=Math.max(60,Math.min(left*(this.compact?.65:.575),(top-(this.compact?64:h<380?46:100))*.9))
    rim.frame.localToWorld(this.hub.copy(rim.centre))
    c.fov=27;c.near=.009;c.far=8
    const dist=rim.size.z*h/(this.size*2*Math.tan(c.fov*Math.PI/360))+rim.size.x*.22
    c.position.set(1,.126,.045).normalize().multiplyScalar(dist).add(this.hub)
    c.lookAt(this.hub)
    c.setViewOffset(w,h,w*.5-this.cx,h*.5-this.cy,w,h)
  }
  draw(){
    const a=this.s.car.assemblies,rim=a.handwheel
    if(!rim||!this.size)return
    const display=a.dash
    const scale=this.size
    for(let i=0;i<this.pages.length;i++){
      const pt=this.point
      if(display&&(i===0||i===3)){
        const {frame,bounds}=display
        bounds.getCenter(pt)
        pt.x=bounds.max.x+.002
        if(i===0)pt.y=bounds.max.y-.003
        else pt.z=bounds.min.z+.013
        frame.localToWorld(pt)
      }else{
        pt.set(0,i===4?.03:i===2?-.05:.07,i===4?.445:i===2?.27:-.342)
          .multiplyScalar(rim.size.z)
        pt.x=rim.size.x*.27
        rim.frame.localToWorld(pt.add(rim.centre))
      }
      const {x,y}=this.s.project(pt)
      const ang=this.pages[i].angle*Math.PI/180-a.steering
      const u=this.cx+Math.cos(ang)*Math.max(94,scale*.63)
      const v=this.cy+Math.sin(ang)*scale*.46
      this.pins[i].style.transform='translate('+u+'px,'+v+'px) translate(-50%,-50%)'
      this.targets[i].style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)'
      const line=this.lines[i]
      line.x1.baseVal.value=x;line.y1.baseVal.value=y
      line.x2.baseVal.value=u;line.y2.baseVal.value=v
    }
  }
  dispose(){
    this.pulse?.cancel()
    this.root.remove()
    this.s.fixedCamera=undefined
    this.s.camera.clearViewOffset()
    document.getElementById('stage')!.classList.remove('guided')
    this.s.resize()
  }
}
