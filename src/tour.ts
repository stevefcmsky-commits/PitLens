import {MathUtils,Vector3,type PerspectiveCamera} from 'three'
import type {Studio} from './studio'
import type {Car,Part} from './car'
import {icon,t,pad,logo,teamName} from './ui'
import {sampleLap} from './telemetry'
import {sound} from './sound'
import {picker,type PickCar} from './entry-choice'

type Chapter={
  key:string,name:string,kicker:string,title:string,text:string,caption:string,datum:string,
  part?:Part,shot:number[]
}
const {clamp,lerp,smootherstep}=MathUtils

// Look-at position, azimuth, elevation, vertical span, horizontal span,
// exploded fraction and wing travel. Positions and framing are in metres.
function chapters(car:Car):Chapter[]{
  const team=car.team,driver=sampleLap(team)
  const nose=car.specimen('front-wing')!,front=car.specimen('front-wheels')!,rear=car.specimen('rear-wheels')!
  const halo=car.specimen('halo')!,wing=car.specimen('rear-wing')!,engine=car.specimen('v6')!
  const metres=(d:number)=>d.toFixed(2)+' m'
  return [
    {key:'car',name:t('整车','Car'),kicker:team.full,title:team.car,
      text:t('先看两根车轴之间的距离。座舱、电池和动力单元都要在这段空间里找到自己的位置。','Look between the axles. The cockpit, battery and power unit all fit inside this stretch of the car.'),
      caption:t('展示模型轴距','Model wheelbase'),datum:metres(rear.center.x-front.center.x),
      shot:[-.09,.43,0,-.24,.135,3.25,8.84,0,0]},
    {key:'wing',name:t('前翼','Front wing'),kicker:'01  /  AERODYNAMICS',title:t('气流起点','First contact'),
      text:t('沿着前翼的缝隙看过去。翼片先改变来流的方向，轮胎与底板随后接到的气流也跟着变化。','Trace the slots along the front wing. The flaps steer air before it reaches the front tyres and floor.'),
      caption:t('翼面组模型宽度','Model wing span'),datum:metres(nose.size.z),part:'front-wing',
      shot:[nose.center.x,.26,.09,-1.06,.44,1.54,3.74,0,.45]},
    {key:'cell',name:t('座舱','Cockpit'),kicker:'02  /  COCKPIT',title:t('生存空间','Safety cell'),
      text:t('看 Halo 的中柱如何分成两条后臂。三个安装点把载荷传到生存舱，同时为车手保留视野。','Follow the centre post into the two arms of the halo. Three mounting points carry loads into the survival cell.'),
      caption:t('当前车手','At the wheel'),datum:'#'+driver.number+'  '+driver.abbr,part:'halo',
      shot:[halo.center.x,halo.center.y-.04,0,-.4,.88,1.52,3.08,0,0]},
    {key:'energy',name:t('动力','Power'),kicker:'03  /  HYBRID',title:t('两种动力','Two sources'),
      text:t('车身展开后可以看到 V6 和电机。制动时电机回收能量，加速时再把电能转化为驱动力。内部结构为示意。','The cover lifts to reveal the V6 and electric drive. Under braking the motor recovers energy, then returns it on acceleration. Internal layout illustrated.'),
      caption:t('动力单元','Power unit'),datum:team.pu+' · V6',part:'v6',
      shot:[engine.center.x+.15,engine.center.y+.47,0,.34,.54,3.06,5.33,.72,0]},
    {key:'rear',name:t('尾翼','Rear wing'),kicker:'04  /  ACTIVE AERO',title:t('直道姿态','Low drag'),
      text:team.id==='fer'?t('留意上层翼片的翻转。这是法拉利的 Macarena 方案。拖回上一段再向前，观察翼片怎样绕轴转动。','Watch the upper flap turn over on Ferrari’s Macarena wing. Scrub back and forward to isolate the rotation.'):
        team.id==='mcl'?t('迈凯伦 H-wing 的前缘向下翻转 180°，由中央执行器驱动。匈牙利站 FP1 测试，蒙扎站采用。转轴与连杆为示意。','The McLaren H-wing drops its leading edge and rotates 180° using a centre actuator. Tested in Hungary FP1 and used at Monza. The modeled linkage is illustrative.'):
        team.id==='rbr'?t('沿中央支架看上去。红牛的执行机构将翼片抬起并翻转，让出下方的通道。拖动进度可慢看。','Follow the central support. The Red Bull mechanism lifts and rotates the flap clear of the section below. Scrub to inspect.'):
        t('切到直道姿态时，翼片角度改变以减小阻力。拖动下方刻度可以回看。运动轨迹为模型演示。','As the car switches to straight mode the flap changes angle to reduce drag. Scrub the scale to replay the illustrated motion.'),
      caption:t('活动方式 · 模型示意','Illustrated mechanism'),datum:team.id==='mcl'?'H-wing':team.id==='fer'?'Macarena':team.id==='rbr'?t('中央抬升','Centre lift'):t('可调翼片','Active flap'),part:'rear-wing',
      shot:[wing.center.x,.82,0,1.07,.36,1.65,3.5,0,1]},
    {key:'parts',name:t('拆解','Parts'),kicker:'05  /  EXPLODED VIEW',title:t('整车拆解','Inside out'),
      text:t('从轮组向内看，悬架、制动和传动系统逐层分开。进入拆解，单独查看部件及其内部构造。','Follow the wheels inward to the suspension, brakes and drivetrain. Open the parts viewer to inspect each assembly.'),
      caption:t('模型分组','Model groups'),datum:String(new Set(car.pieces.map(p=>p.key)).size),part:undefined,
      shot:[.02,.68,0,2.73,.53,5.78,13.1,.89,0]}
  ]
}

export class Tour{
  private root=document.createElement('section')
  private backdrop=document.createElement('div')
  private events=new AbortController()
  private pages:Chapter[]
  private progress=0
  private target=0
  private index=-1
  private playing=false
  private grid?:AbortController
  private carButton:HTMLButtonElement
  private reduced=matchMedia('(prefers-reduced-motion: reduce)')
  private aim=new Vector3()
  private direction=new Vector3()
  private snap=0
  private range:HTMLInputElement
  private paper:HTMLElement
  private chrome=document.querySelectorAll<HTMLElement>('#bar,#overlay,#dock')
  private controls:HTMLButtonElement[]
  private pos:number[]=[]
  private start?:{x:number,y:number,at:number,id:number}
  get page(){return this.index+1}
  private get end(){return this.pages.length-1}

  constructor(private s:Studio,initial:number,private leave:(action:'exit'|'open',key?:Part)=>void,private share:()=>void,private pick:PickCar){
    this.pages=chapters(s.car)
    this.target=this.progress=clamp(initial-1,0,this.end)
    this.root.id='tour'
    this.root.setAttribute('aria-label',t('技术导览','Technical tour'))
    this.backdrop.className='tour-print'
    this.backdrop.setAttribute('aria-hidden','true')
    this.root.innerHTML=`<header><div class="brand">${logo}</div>
      <button data-tour="choose" aria-haspopup="dialog" class="tour-car"></button>
      <button data-tour="share" aria-label="${t('分享本章','Share chapter')}">${icon('ShareView')}</button>
      <button data-tour="exit">${t('返回展厅','Showroom')} ${icon('X')}</button></header>
      <article aria-live="polite" aria-atomic="true"></article>
      <div class="tour-controls">
        <div class="tour-steps">
          <button data-tour="play"></button>
          <span class="tour-count"><b></b> / ${pad(this.pages.length)}</span>
          <span class="tour-guide">${t('滚动或拖动切换章节','Scroll or drag to explore')}</span>
          <button data-tour="prev" aria-label="${t('上一章','Previous chapter')}">${icon('ArrowLeft')}</button>
          <button data-tour="next" aria-label="${t('下一章','Next chapter')}">${icon('ArrowRight')}</button>
        </div>
        <div class="tour-track"><div></div><input aria-label="${t('导览进度','Tour progress')}" type="range" min="0" max="${this.end}" step=".001"></div>
        <div class="tour-nav">${this.pages.map((p,i)=>`<button data-chapter="${i}">${p.name}</button>`).join('')}</div>
      </div>`
    this.carButton=this.root.querySelector('[data-tour=choose]')!
    this.carLabel()
    this.range=this.root.querySelector('input')!
    this.paper=this.root.querySelector('article')!
    this.controls=Array.from(this.root.querySelectorAll('[data-chapter]'))
    this.chrome.forEach(n=>n.inert=true)
    document.body.classList.add('touring')
    document.querySelector('#horizon')!.append(this.backdrop)
    document.querySelector('#stage')!.append(this.root)
    this.listen()
    this.play(false)
    s.setView('hero')
    s.fixedCamera=this.camera
    this.seek(this.target)
    s.resize()
    this.root.querySelector<HTMLButtonElement>('[data-tour=exit]')!.focus({preventScroll:true})
  }
  private carLabel(){
    const team=this.s.car.team,lap=sampleLap(team)
    this.carButton.innerHTML=`<span class="tour-car-identity"><span class="tour-car-team">${teamName(team)}<i></i></span><span class="tour-car-model">${team.car}</span><b>#${lap.number}</b></span><span class="tour-car-action">${icon('ArrowLeftRight',16)}<span>${t('选车','Choose car')}</span></span>`
    this.carButton.setAttribute('aria-label',t('选择赛车','Choose car')+' · '+team.full+' #'+lap.number+' '+lap.driver)
    this.carButton.title=lap.driver
  }
  private chooseCar(){
    // Freeze the active shot rather than restart or advance the tour behind the modal.
    this.move(this.progress,true)
    this.grid?.abort()
    const lifetime=this.grid=new AbortController()
    const dialog=picker(this.s.car.team,lifetime.signal,async(next,no,signal)=>{
      await this.pick(next,no,signal)
      signal.throwIfAborted()
      // Metres, camera framing and driver/PU captions depend on the new car.
      this.pages=chapters(this.s.car)
      this.index=-1
      this.carLabel()
      this.seek(this.progress)
      this.s.draw()
    })
    document.body.append(dialog)
    dialog.onclose=()=>{
      if(this.grid!==lifetime)return
      lifetime.abort();this.grid=undefined
      this.carButton.focus({preventScroll:true})
    }
    dialog.showModal()
    dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
  }
  private play(on:boolean){
    this.playing=on
    const el=this.root.querySelector<HTMLButtonElement>('[data-tour=play]')!
    el.innerHTML=icon(on?'Pause':'Play',15)+'<span>'+(on?t('暂停','Pause'):t('自动演示','Autoplay'))+'</span>'
    el.setAttribute('aria-pressed',String(on))
  }
  private move(to:number,continuous=false){
    if(this.playing)this.play(false)
    clearTimeout(this.snap)
    this.target=clamp(to,0,this.end)
    if(this.reduced.matches||continuous)this.seek(this.target)
  }
  private listen(){
    const signal=this.events.signal
    this.root.addEventListener('click',e=>{
      const b=(e.target as Element).closest('button')
      if(!b)return
      e.stopPropagation()
      const action=b.dataset.tour
      if(action==='exit'||action==='open'){this.leave(action,this.pages[this.index].part);return}
      if(action==='share'){this.share();return}
      if(action==='choose'){this.chooseCar();return}
      if(action==='play'){
        clearTimeout(this.snap)
        if(this.progress>=this.end-.001)this.move(0,true)
        this.target=this.progress
        this.play(!this.playing)
      }else if(action==='advance')this.move(this.index+1)
      else if(action==='prev'||action==='next')this.move(Math.round(this.target)+(action==='prev'?-1:1))
      else if(b.dataset.chapter)this.move(+b.dataset.chapter)
      sound.click('switch')
    },{signal})
    // Chromium may retain :focus-visible when an already focused range is
    // dragged. Pointer drag hides the ring; keyboard use or refocus restores it.
    this.range.addEventListener('pointerdown',()=>this.range.classList.add('pointer'),{signal})
    this.range.addEventListener('blur',()=>this.range.classList.remove('pointer'),{signal})
    this.range.oninput=()=>this.move(this.range.valueAsNumber,true)
    this.range.onchange=()=>{if(Math.abs(Math.round(this.target)-this.target)<.045)this.move(Math.round(this.target))}
    this.root.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey)return
      e.preventDefault()
      const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX
      this.move(this.target+clamp(delta*(e.deltaMode?24:1)/180,-1,1))
      this.snap=window.setTimeout(()=>this.move(Math.round(this.target)),265)
    },{passive:false,signal})
    this.root.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||(e.target as Element).closest('button,input'))return
      this.root.setPointerCapture(e.pointerId)
      this.move(this.progress,true)
      this.start={x:e.clientX,y:e.clientY,at:this.progress,id:e.pointerId}
    }
    this.root.onpointermove=e=>{
      const a=this.start
      if(!a||e.pointerId!==a.id)return
      const x=a.x-e.clientX,y=a.y-e.clientY
      this.move(a.at+(Math.abs(x)>Math.abs(y)?x:y)/clamp(innerWidth*.27,126,355),true)
    }
    this.root.onlostpointercapture=()=>{
      if(this.start){this.start=undefined;this.move(Math.round(this.target))}
    }
    window.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return
      if(document.activeElement===this.range)this.range.classList.remove('pointer')
      if(e.key==='Escape'){this.leave('exit')}
      else if(['ArrowRight','ArrowDown','PageDown'].includes(e.key))this.move(Math.round(this.target)+1)
      else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key))this.move(Math.round(this.target)-1)
      else if(e.key==='Home'||e.key==='End')this.move(e.key==='End'?this.end:0)
      else return
      e.preventDefault();e.stopImmediatePropagation()
    },{signal,capture:true})
  }
  private caption(index:number){
    const p=this.pages[index]
    const focused=this.paper.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.tour:undefined
    this.index=index
    this.root.dataset.stop=p.key
    this.backdrop.textContent=index===0?String(sampleLap(this.s.car.team).number):p.key.toUpperCase()
    this.backdrop.style.setProperty('--letters',String(this.backdrop.textContent.length))
    const last=index===this.end
    const primary=last?t('进入部件拆解','Open parts viewer'):index===0?t('沿车身探索','Explore the car'):
      t('下一章：','Next: ')+this.pages[index+1].name
    this.paper.innerHTML=`<div><small>${p.kicker}</small><h2>${p.title}</h2><p>${p.text}</p>
      <dl><dt>${p.caption}</dt><dd>${p.datum}</dd></dl></div>
      <div class="tour-actions">
        <button class="tour-primary" data-tour="${last?'open':'advance'}">${primary} ${icon(last?'ArrowUpRight':'ArrowRight',17)}</button>
        ${p.part?'<button class="tour-secondary" data-tour="open">'+t('细看部件','Inspect part')+' '+icon('ArrowUpRight',15)+'</button>':''}
      </div>`
    if(focused)(this.paper.querySelector<HTMLButtonElement>('.tour-actions [data-tour="'+focused+'"]')??this.paper.querySelector<HTMLButtonElement>('.tour-primary'))!.focus({preventScroll:true})
    this.root.querySelector('.tour-count b')!.textContent=pad(index+1)
    this.controls.forEach((b,i)=>b.setAttribute('aria-current',i===index?'step':'false'))
    this.root.querySelector<HTMLButtonElement>('[data-tour=prev]')!.disabled=index===0
    this.root.querySelector<HTMLButtonElement>('[data-tour=next]')!.disabled=index===this.end
    this.range.setAttribute('aria-valuetext',p.name)
  }
  private seek(v:number){
    this.progress=v
    const index=Math.round(v)
    if(this.index!==index)this.caption(index)
    const i=Math.min(this.end-1,Math.floor(v)),x=v-i
    const a=this.pages[i].shot,b=this.pages[i+1].shot
    const f=smootherstep(x,0,1)
    for(let j=0;j<a.length;j++)this.pos[j]=lerp(a[j],b[j],f)
    // Let the power unit emerge before the close-up and let the wing
    // rotate only once it is in frame.
    if(i===2)this.pos[7]=b[7]*smootherstep(x,.24,.92)
    if(i===3)this.pos[8]=smootherstep(x,.65,1)
    this.s.targetExplode=this.s.explode=this.pos[7]
    this.s.setWing(this.pos[8],true)
    this.range.value=String(v)
    this.root.style.setProperty('--chapter',String(v/this.end))
  }
  private camera=(camera:PerspectiveCamera,aspect:number)=>{
    const [x,y,z,yaw,pitch,height,width]=this.pos
    const tall=aspect<=1.07
    const span=Math.max(height,width/(aspect*(tall?1.48:1)))
    const aim=this.aim.set(x,y,z)
    const dir=this.direction.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    camera.fov=27;camera.near=.026
    camera.position.copy(aim).addScaledVector(dir,span/(2*Math.tan(Math.PI*.075)))
    camera.lookAt(aim)
    camera.setViewOffset(aspect*1000,1000,tall?0:-aspect*150,tall?183:6,aspect*1000,1000)
    camera.aspect=aspect
    this.s.floor.visible=true
  }
  tick(dt:number){
    if(this.playing){
      this.target=Math.min(this.end,this.target+dt/4.4)
      this.seek(this.target)
      if(this.target===this.end)this.play(false)
      return true
    }
    const gap=this.target-this.progress
    if(!gap)return false
    this.seek(Math.abs(gap)<.0006?this.target:this.progress+clamp(gap*(1-Math.exp(-dt*6)),-dt*1.55,dt*1.55))
    return true
  }
  dispose(){
    this.grid?.abort();this.grid=undefined
    this.events.abort()
    clearTimeout(this.snap)
    this.root.remove();this.backdrop.remove()
    this.chrome.forEach(n=>n.inert=false)
    document.body.classList.remove('touring')
    this.s.fixedCamera=undefined
    this.s.camera.clearViewOffset()
    this.s.explode=this.s.targetExplode=0
    this.s.setWing(0,true)
    this.s.resize()
    document.querySelector<HTMLButtonElement>('[data-do=tour]')?.focus({preventScroll:true})
  }
}
