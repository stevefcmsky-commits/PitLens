import {MathUtils} from 'three'
import type {Studio} from './studio'
import {t,icon,logo} from './ui'
import {picker,type PickCar} from './entry-choice'
import {sampleLap} from './telemetry'
import {sound} from './sound'
import {LaunchRun} from './launch-run'
import {LaunchLights} from './launch-lights'
import {Flyby} from './flyby'
import {IntroAssembly} from './intro-assembly'
import type {IntroFilm} from './intro-film'
import type {Group} from 'three'

const {smootherstep}=MathUtils

export class Opening {
  private root=document.createElement('section')
  private wall=document.createElement('div')
  private horizon=document.querySelector<HTMLElement>('#horizon')!
  private events=new AbortController()
  private motion=new Flyby()
  private assembly?:IntroAssembly
  private introTail?:IntroFilm
  private assemblyProgress=0
  private lights:LaunchLights
  private run:LaunchRun
  private readout:HTMLElement
  private gear:HTMLElement
  private percent:HTMLElement
  private running=false
  private keyboard=false
  private pointer=false
  private late=0
  private look={x:0,y:0,tx:0,ty:0}
  private controls=document.querySelectorAll<HTMLElement>('#bar,#dock,#overlay')
  constructor(private s:Studio,private end:()=>void,guide:()=>void,switchLanguage:()=>void,select:PickCar,private intro?:{model:Group,film:IntroFilm,done:(preserveTail?:boolean)=>void}){
    const team=s.car.team
    this.run=new LaunchRun(team.id)
    this.lights=new LaunchLights(s.scene,team.accent)
    this.wall.className='team-wall'
    this.horizon.append(this.wall)
    this.root.id='opening'
    this.root.dataset.state=intro?'assembling':'waiting'
    if(intro){this.root.inert=true;this.root.style.setProperty('--assembly-ui','0');this.wall.style.opacity='0'}
    this.root.innerHTML=`<div class="brand">${logo}</div>
      <div class="launch-top">
        <button type="button" data-lang></button>
        <button type="button" data-audio><i></i><i></i><i></i><i></i><i></i></button>
        <button type="button" data-guide></button>
        <button type="button" data-skip data-glass></button>
      </div>
      <button type="button" class="launch-title" data-choose aria-haspopup="dialog"></button>
      <div class="launch-meter"><b>000</b><span><em>N</em>KM/H</span><i></i></div>
      <button type="button" data-launch aria-keyshortcuts="Space">
        <span class="pedal" aria-hidden="true"></span><span class="pedal-label"></span><kbd></kbd><output aria-live="off">0%</output></button>`
    this.readout=this.root.querySelector('.launch-meter b')!
    this.gear=this.root.querySelector('em')!
    this.percent=this.root.querySelector('[data-launch] output')!
    document.body.classList.add('launching')
    document.querySelector('#stage')!.append(this.root)
    this.controls.forEach(el=>el.inert=true)
    const {signal}=this.events
    const skip=this.root.querySelector<HTMLButtonElement>('[data-skip]')!
    const audio=this.root.querySelector<HTMLButtonElement>('[data-audio]')!
    const button=this.root.querySelector<HTMLButtonElement>('[data-launch]')!
    const syncAudio=()=>audio.setAttribute('aria-pressed',String(sound.enabled))
    syncAudio()
    audio.onclick=()=>{this.stopIntroTail();sound.toggle(false);syncAudio();sound.onState?.()}
    const guided=this.root.querySelector<HTMLButtonElement>('[data-guide]')!
    guided.onclick=()=>{this.stop();guide()}
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    this.root.addEventListener('pointermove',e=>{
      if(this.assembly||this.running||reduced.matches||e.pointerType!=='mouse')return
      this.look.tx=2*e.clientX/innerWidth-1
      this.look.ty=1-2*e.clientY/innerHeight
    },{signal})
    this.root.addEventListener('pointerleave',()=>{this.look.tx=this.look.ty=0},{signal})
    const choose=this.root.querySelector<HTMLButtonElement>('[data-choose]')!
    const label=()=>{
      const team=s.car.team,lap=sampleLap(team)
      this.wall.textContent=team.name.toUpperCase()
      this.wall.style.setProperty('--size',Math.min(29,185/team.name.length)+'vw')
      choose.innerHTML=`<b>${lap.number}</b><div><small>${team.car}<span data-glass>${icon('ArrowLeftRight',14)} ${t('选车','Choose car')}</span></small>
        <strong>${lap.driver}</strong></div>`
    }
    const language=this.root.querySelector<HTMLButtonElement>('[data-lang]')!
    const localize=()=>{
      language.innerHTML=icon('Globe',15)+t('EN','中文')
      language.setAttribute('aria-label',t('Switch to English','切换中文'))
      audio.setAttribute('aria-label',t('声音','Audio'))
      guided.textContent=t('技术导览','Tour')
      skip.innerHTML=t('进入展厅','Showroom')+' '+icon('ArrowUpRight',16)
      button.querySelector('.pedal-label')!.textContent=t('按住加速','Hold throttle')
      button.querySelector('kbd')!.textContent=t('空格','SPACE')
      label()
    }
    localize()
    language.onclick=()=>{switchLanguage();localize()}
    const pick:PickCar=async (next,no,request)=>{
      const previous=s.car.team
      await select(next,no,request)
      if(previous!==next){
        this.run=new LaunchRun(next.id)
        this.lights.setAccent(next.accent)
      }
      label()
      // Draw in the unchanged intro camera before uncovering the new car.
      s.draw()
    }
    let dialog:HTMLDialogElement|undefined
    let grid:AbortController|undefined
    signal.addEventListener('abort',()=>grid?.abort(),{once:true})
    choose.onclick=()=>{
      if(this.running)return
      this.stopIntroTail()
      // Read the current language and selection when the grid opens.
      grid?.abort()
      const lifetime=grid=new AbortController()
      dialog=picker(s.car.team,lifetime.signal,pick)
      document.body.append(dialog)
      dialog.onclose=()=>{lifetime.abort();button.focus({preventScroll:true})}
      dialog.showModal()
      dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
    }
    skip.onclick=this.stop
    button.onclick=e=>{if(e.detail===0&&!this.running)this.launch()}
    button.oncontextmenu=e=>e.preventDefault()
    button.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      button.setPointerCapture(e.pointerId)
      this.pointer=true
      this.launch()
    }
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>{this.pointer=false}
    this.root.addEventListener('click',e=>e.stopPropagation(),{signal})
    audio.onpointerdown=e=>e.stopPropagation()
    window.addEventListener('keydown',e=>{
      if(dialog?.open||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
      if(this.assembly||e.repeat&&e.key==='Escape')return
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.stop();return}
      if(e.target===choose||e.target===guided||e.target===skip||e.target===audio||e.target===language)return
      if(e.code==='Space'||e.key===' '||e.key==='Enter'){
        e.preventDefault();e.stopImmediatePropagation()
        if(!e.repeat){this.keyboard=true;this.launch()}
      }
    },{capture:true,signal})
    window.addEventListener('keyup',e=>{if(e.code==='Space'||e.key===' '||e.key==='Enter')this.keyboard=false},{signal})
    const release=()=>{this.keyboard=this.pointer=false}
    window.addEventListener('blur',release,{signal})
    document.addEventListener('visibilitychange',release,{signal})
    window.addEventListener('hashchange',this.stop,{signal})
    s.rotating=false
    s.beforeRender=this.draw
    if(intro){
      // Compile the real entry view (including this driver's decals), the
      // engine joint and the shell under the loader. Never switch canvases.
      // Warm the actual original entry materials and reflective pass before
      // temporary physical carbon and area lights create different programs.
      // This avoids the first standard-material compilation at the reveal.
      s.draw()
      s.renderer.getContext().finish()
      this.assembly=new IntroAssembly(s,intro.model)
      s.renderer.compile(s.scene,s.camera)
      // Prime reflective and direct passes independently. The floor uses
      // linear output, which has a different shader from screen output.
      for(const frame of [149,111,72,40,0]){
        this.assemblyProgress=frame/150
        s.draw()
      }
      // Flush the GPU's priming work while it is still hidden. Otherwise its
      // asynchronous first-pass compilation can stall the first public frame.
      s.renderer.getContext().finish()
      // Rasterize the labels and glass on a priming frame under the opaque
      // loader. Otherwise the very first reveal can stall the compositor.
      this.root.style.setProperty('--assembly-ui','.001')
      this.wall.style.willChange='translate, opacity'
      this.wall.style.translate='0 52%'
      this.wall.style.opacity='.001'
      intro.film.reveal(this.finishAssembly)
      let last=0,frames=0,stable=0
      const ready=(now:number)=>{
        if(signal.aborted||!this.assembly)return
        // Keep the loading cover in place until several consecutive
        // compositor frames have arrived. Escape stays available after ready.
        stable=last>0&&now-last<42?stable+1:0
        last=now
        if(++frames<4||(stable<3&&frames<20))requestAnimationFrame(ready)
        else intro.film.begin()
      }
      requestAnimationFrame(ready)
    }
    s.changed=true
  }
  private launch=()=>{
    if(this.assembly||this.running)return
    this.stopIntroTail()
    this.running=true
    this.root.querySelector<HTMLButtonElement>('[data-choose]')!.disabled=true
    this.root.dataset.state='running'
    sound.driving()
    sound.start()
  }
  private stopIntroTail(){this.introTail?.stopTail();this.introTail=undefined}
  finishAssembly=(natural=false)=>{
    if(!this.assembly)return
    this.assemblyProgress=1
    this.assembly.dispose()
    this.assembly=undefined
    this.root.dataset.state='waiting'
    this.root.inert=false
    this.root.style.removeProperty('--assembly-ui')
    this.wall.style.removeProperty('opacity')
    this.wall.style.removeProperty('translate')
    this.wall.style.removeProperty('will-change')
    if(natural)this.introTail=this.intro?.film
    this.intro?.done(natural)
    this.intro=undefined
    this.root.dataset.assembly='1'
    this.s.changed=true
  }
  tick(dt:number){
    if(document.hidden)return false
    if(this.assembly){
      if(!this.intro!.film.ready)return false
      const p=this.intro!.film.progress()
      this.assemblyProgress=p
      this.root.dataset.assembly=String(p.toFixed(3))
      const rise=smootherstep(p,.72,.986)
      this.root.style.setProperty('--assembly-ui',String(Math.max(.001,smootherstep(p,.846,.99))))
      this.wall.style.opacity=String(Math.max(.001,smootherstep(p,.735,.932)))
      this.wall.style.translate='0 '+((1-rise)*52)+'%'
      if(p>=1)this.finishAssembly(true)
      return true
    }
    if(!this.running){
      const a=this.look,k=1-Math.exp(-dt*7)
      if(Math.abs(a.tx-a.x)+Math.abs(a.ty-a.y)<.001)return false
      a.x+=(a.tx-a.x)*k;a.y+=(a.ty-a.y)*k
      this.wall.style.setProperty('--glint',`${50+46*a.x}%`)
      return true
    }
    // Lower the moving image resolution once on slower devices. The UI,
    // stationary car and subsequent showroom stay at full resolution.
    if(this.run.progress<.31&&dt>.032&&++this.late===8){
      const {canvas}=this.s
      this.s.openingPixelLimit=Math.max(410000,canvas.width*canvas.height*.55)
      this.s.resize()
    }
    const holding=this.pointer||this.keyboard
    if(!holding&&!this.run.arriving&&!this.run.car.speed&&!this.run.charge&&!this.run.pedal)return false
    this.run.tick(dt,holding)
    if(this.run.done){this.stop();return true}
    const {progress:t,car:b,charge,travel}=this.run
    this.root.classList.toggle('pressed',holding&&!this.run.arriving)
    this.root.classList.toggle('charged',charge>0)
    this.root.classList.toggle('coasting',this.run.arriving&&charge===0)
    this.root.style.setProperty('--boost',String(charge))
    const value=Math.round(charge*100)+'%'
    if(this.percent.textContent!==value)this.percent.textContent=value
    this.root.style.setProperty('--rpm',String(Math.max(0,(b.rpm-3500)/8500)))
    this.s.car.roll(travel)
    this.lights.update(travel,b.speed,1-smootherstep(t,.68,.92),dt)
    if((holding&&!this.run.arriving)||b.speed>1)sound.engine(b.rpm,b.throttle,b.gear,false,b.dynamics)
    else sound.stopEngine()
    const speed=String(Math.round(b.speed)).padStart(3,'0'),gear=b.speed<1?'N':String(b.gear)
    if(speed!==this.readout.textContent)this.readout.textContent=speed
    if(gear!==this.gear.textContent)this.gear.textContent=gear
    return true
  }
  stop=()=>{
    if(this.events.signal.aborted)return
    this.finishAssembly()
    this.stopIntroTail()
    this.events.abort()
    this.lights.dispose()
    if(!this.run.done)this.s.car.roll(0)
    if(this.running)sound.stopEngine()
    this.wall.remove()
    this.horizon.style.removeProperty('opacity')
    this.horizon.style.removeProperty('visibility')
    this.horizon.classList.remove('grid-light')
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
    const t=this.run.progress
    this.root.style.setProperty('--progress',String(t))
    this.root.style.setProperty('--cut',String(1-smootherstep(t,.758,.858)))
    // Fade the grid lights to black during the run. Hide the entire
    // backdrop once dark so WebKit can skip compositing it behind WebGL.
    const light=1-smootherstep(t,.015,.218)+smootherstep(t,.73,.915)
    this.horizon.classList.toggle('grid-light',t<.835)
    this.wall.hidden=t>=.218
    this.horizon.style.opacity=String(light)
    this.horizon.style.visibility=light<.001?'hidden':'visible'
    if(t>.835)document.body.style.setProperty('--return',String(smootherstep(t,.835,1)))
    this.motion.apply(this.s.camera,t,this.look.x,this.look.y)
    this.assembly?.apply(this.s.camera,this.assemblyProgress)
  }
}
