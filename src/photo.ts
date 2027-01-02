import * as T from 'three'
import {Lens,Rain,Snow} from './lens'
import {advanceSurface,advanceBodySurface,type SurfaceDeposit,type StudioWeather} from './studio-surface'
import {BodyWeather} from './body-weather'
import {action,buttons,choice,dial,field,heading,note,numeric,textAt,type Experiment,type LabShell} from './lab-view'
import {icon,t,toast} from './ui'
import type {Part} from './car'
import {photoShots,shotKeys,shotRig,referenceShots,type PhotoShot} from './photo-brief'
const styles={
  midnight:['#101623','#2b3546','#faf6eb','#b5d8ff'],
  dusk:['#522b31','#cc7353','#ffdcac','#ef8658'],
  ice:['#164259','#68a5bf','#caeeff','#9ecfff'],
  paper:['#f4f5f6','#fbfbfd','#fff7ed','#d1e3ff']
}
const sizes={'16:9':[2560,1440],'9:16':[1440,2560],'1:1':[2048,2048]} as const
const round=(v:number)=>+v.toFixed(4)
export class Photo implements Experiment{
  private lens:Lens
  private shower:Rain
  private snowfall:Snow
  private surface:SurfaceDeposit
  private shellDeposit:SurfaceDeposit
  private bodyWeather:BodyWeather
  private weather:StudioWeather
  private rainIntensity:number
  private snowIntensity:number
  private weatherClock=0
  private previousWeatherTick=0
  private lights:T.DirectionalLight[]
  private saved
  private shape:keyof typeof sizes
  private preset:keyof typeof styles
  private yaw:number
  private ev:number
  private mm:number
  private f:number
  private grain:boolean
  private focus?:T.Vector3
  private grid=false
  private observer:ResizeObserver
  private writing=false
  private shot:PhotoShot
  private exported=new Set<PhotoShot>()
  constructor(private ui:LabShell,p:URLSearchParams){
    const {s}=ui
    this.shot=choice(p,'shot',shotKeys,'hero')
    this.shape=choice(p,'format',['16:9','9:16','1:1'] as const,'16:9')
    this.preset=choice(p,'light',['midnight','dusk','ice','paper'] as const,'midnight')
    this.yaw=numeric(p,'az',-48,-180,180)
    this.mm=numeric(p,'mm',photoShots[this.shot].mm,20,135)
    this.f=numeric(p,'ap',photoShots[this.shot].ap,1.2,16)
    this.ev=numeric(p,'ev',0,-2,2)
    this.weather=choice(p,'weather',['clear','rain','snow'] as const,p.get('rain')==='1'?'rain':'clear')
    this.rainIntensity=numeric(p,'rainIntensity',100,0,100)
    this.snowIntensity=numeric(p,'snowIntensity',100,0,100)
    this.surface={water:numeric(p,'water',0,0,1),snow:numeric(p,'snow',0,0,1)}
    this.shellDeposit={water:numeric(p,'bodyWater',this.surface.water*.7,0,1),snow:numeric(p,'bodySnow',this.surface.snow*.8,0,1)}
    this.bodyWeather=new BodyWeather(s.car,s.renderer)
    this.grain=p.get('grain')!=='0'
    if(p.has('fx'))this.focus=new T.Vector3(numeric(p,'fx',0,-5,5),numeric(p,'fy',0,-1,2),numeric(p,'fz',0,-2,2))
    this.lights=s.scene.children.filter((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight)
    this.saved={lights:this.lights.map(l=>l.clone()),exposure:s.renderer.toneMappingExposure,env:s.scene.environmentIntensity,angle:s.scene.environmentRotation.y,film:s.camera.filmGauge}
    this.lens=new Lens(s.renderer)
    this.shower=new Rain(s.scene)
    this.snowfall=new Snow(s.scene)
    this.shower.mesh.visible=this.snowfall.mesh.visible=false
    this.observer=new ResizeObserver(()=>this.fit())
    this.observer.observe(ui.hud)
    this.reset()
    const d=s.desired
    for(const id of ['x','y','z','yaw','elevation','zoom'] as const)d[id]=numeric(p,'cam'+id,d[id],id==='zoom'?.5:-50,id==='zoom'?22:50)
    Object.assign(s.rig,d)
    s.camera.filmGauge=36
    s.renderLab=()=>this.frame()
  }
  settings(){
    const {x,y,z,zoom,yaw,elevation}=this.ui.s.desired
    const base={shot:this.shot,light:this.preset,format:this.shape,mm:this.mm,ap:this.f,az:this.yaw,ev:this.ev,rain:+(this.weather==='rain'),weather:this.weather,rainIntensity:this.rainIntensity,snowIntensity:this.snowIntensity,water:round(this.surface.water),snow:round(this.surface.snow),bodyWater:round(this.shellDeposit.water),bodySnow:round(this.shellDeposit.snow),grain:+this.grain,
      camx:round(x),camy:round(y),camz:round(z),camzoom:round(zoom),camyaw:round(yaw),camelevation:round(elevation)}
    return this.focus?{...base,fx:round(this.focus.x),fy:round(this.focus.y),fz:round(this.focus.z)}:base
  }
  reset(){
    const s=this.ui.s
    s.setView('hero')
    const [w,h]=sizes[this.shape]
    Object.assign(s.desired,shotRig(this.shot,w/h,this.mm))
    Object.assign(s.rig,s.desired)
    s.changed=true
  }
  private fit(){
    const {hud,s}=this.ui
    if(!s.crop)return
    const [w,h]=sizes[this.shape]
    const scale=Math.min(hud.clientWidth/w,hud.clientHeight/h)
    const width=Math.floor(w*scale),height=Math.floor(h*scale)
    Object.assign(s.crop.style,{width:width+'px',height:height+'px',top:Math.floor((hud.clientHeight-height)/2)+'px',left:Math.floor((hud.clientWidth-width)/2)+'px'})
    s.changed=true
  }
  render(){
    const {s,hud,panel,deck}=this.ui
    hud.innerHTML=`<div id="viewfinder" class="${this.grid?'thirds':''}"><i hidden></i></div>`
    s.crop=hud.firstElementChild as HTMLElement
    panel.innerHTML=heading('02   /   PHOTO STUDIO',t('车队影像工作室','Car media studio'),t('选择构图，生成作品集主图或工程四视图。当前车型与涂装保持不变。','Choose a shot for a portfolio hero image, technical study or four-angle reference board.'))+
      field(t('构图清单','Shot collection'),'<div class="photo-recipes">'+shotKeys.map(id=>{
        const recipe=photoShots[id]
        return '<button data-act="shot" data-value="'+id+'" aria-pressed="'+(id===this.shot)+'"><b>'+t(recipe.title[0],recipe.title[1])+'</b><small>'+t(recipe.caption[0],recipe.caption[1])+(this.exported.has(id)?' · '+t('已导出','Saved'):'')+'</small></button>'
      }).join('')+'</div>')+
      field(t('技术资料','Technical reference'),'<button data-act="board" class="photo-board">'+icon('Boxes',16)+t('生成四视图 · 2560 × 1600 PNG','Export four-angle board · 2560 × 1600 PNG')+'</button>')+
      field(t('布光','Lighting'),buttons('light',[['midnight',t('曜黑','Noir')],['ice',t('冷调','Ice')],['dusk',t('落日','Dusk')],['paper',t('白棚','White')]],this.preset))+
      field(t('天气 / 地表','Weather / surface'),
        '<div class="lab-options">'+action('rain',t('降雨','Rain'),'Cloud',this.weather==='rain')+action('snow',t('降雪','Snow'),undefined,this.weather==='snow')+action('clear-weather',t('晴朗','Clear'),undefined,this.weather==='clear')+'</div>'+
        (this.weather==='rain'?dial('rainIntensity',t('降雨强度','Rain intensity'),0,100,this.rainIntensity,'%'):this.weather==='snow'?dial('snowIntensity',t('降雪强度','Snow intensity'),0,100,this.snowIntensity,'%'):'')+
        '<p class="lab-note" id="studio-surface-level"></p><p class="lab-note" id="studio-body-level"></p>')+
      dial('az',t('主光方位','Key angle'),-180,180,this.yaw,'°')+
      dial('ev',t('曝光补偿','Exposure'),-2,2,this.ev,' EV',.1)+
      dial('mm',t('镜头焦距','Focal length'),20,135,this.mm,' mm')+
      dial('ap',t('光圈','Aperture · f/'),1.2,16,this.f,'',.1)+
      `<div class="lab-options">${action('grain',t('颗粒','Grain'),undefined,this.grain)}${action('grid',t('构图网格','Grid'),undefined,this.grid)}</div>`+
      note('景深依照三维表面距离估算。导出的 PNG 保留车身涂装与当前焦点。','Depth of field uses the scene depth. The PNG keeps the current livery and focus.')
    const [w,h]=sizes[this.shape]
    deck.innerHTML=`<div class="photo-setting">${buttons('format',[['16:9','16:9'],['9:16','9:16'],['1:1','1:1']],this.shape)}
      <span>${w} × ${h} · PNG</span></div>
      <button data-act="auto-focus">${icon('Focus',16)}<span id="focus-distance"></span></button>
      <button class="lab-primary" data-act="export">${icon('Camera',18)}${t('导出照片','Export')}</button>`
    this.fit();this.readSurface()
  }
  private readSurface(){
    const water=Math.round(this.surface.water*100),snow=Math.round(this.surface.snow*100)
    textAt(this.ui.panel.querySelector('#studio-surface-level'),t('地面 · 积水 '+water+'% · 积雪 '+snow+'%','Ground · Water '+water+'% · Snow '+snow+'%'))
    const bodyWater=Math.round(this.shellDeposit.water*100),bodySnow=Math.round(this.shellDeposit.snow*100)
    textAt(this.ui.panel.querySelector('#studio-body-level'),t('车身 · 湿润 '+bodyWater+'% · 积雪 '+bodySnow+'%','Body · Wet '+bodyWater+'% · Snow '+bodySnow+'%'))
  }
  private paintSurface(){
    const u=(this.ui.s.floor.material as T.ShaderMaterial).uniforms
    u.studioWater.value=this.surface.water;u.studioSnow.value=this.surface.snow
    u.studioRain.value=this.weather==='rain'?this.rainIntensity/100:0;u.studioTime.value=this.weatherClock
  }
  private frame(){
    const {s,deck}=this.ui
    const [top,horizon,key,rim]=styles[this.preset]
    const a=this.yaw*Math.PI/180
    const [main,edge]=this.lights
    main.color.set(key);edge.color.set(rim)
    main.position.set(6*Math.sin(a),3.1,6*Math.cos(a));main.intensity=1.73
    edge.position.set(-4*Math.sin(a+.6),4,-4*Math.cos(a+.6));edge.intensity=this.weather!=='clear'?3.3:2.35
    s.scene.environmentRotation.y=this.saved.angle+a+.86
    s.scene.environmentIntensity=this.preset==='paper'?.64:this.weather!=='clear'?.45:.37
    s.renderer.toneMappingExposure=1.08*2**this.ev
    const cam=s.camera
    cam.setFocalLength(this.mm)
    const at=this.focus??new T.Vector3(s.rig.x,s.rig.y,s.rig.z)
    const depth=Math.max(.22,-at.clone().applyMatrix4(cam.matrixWorldInverse).z)
    textAt(deck.querySelector('#focus-distance'),(this.focus?'MF ':'AF ')+depth.toFixed(2)+' m')
    this.shower.mesh.visible=this.weather==='rain'&&this.rainIntensity>0
    this.snowfall.mesh.visible=this.weather==='snow'&&this.snowIntensity>0
    this.shower.mesh.geometry.setDrawRange(0,2*Math.round(3400*this.rainIntensity/100))
    this.snowfall.mesh.geometry.setDrawRange(0,Math.round(1900*this.snowIntensity/100))
    this.paintSurface()
    this.bodyWeather.update(this.shellDeposit,this.weatherClock,this.weather==='rain'&&this.rainIntensity>0)
    this.lens.render(s.scene,cam,depth,this.f,top,horizon,this.grain?.018:0)
  }
  select(_part:Part,point?:T.Vector3){
    if(!point)return
    this.focus=point.clone()
    const {s}=this.ui
    const marker=s.crop!.querySelector('i')!
    const v=point.clone().project(s.camera)
    marker.hidden=false;marker.style.left=(v.x+1)*50+'%';marker.style.top=(1-v.y)*50+'%'
    marker.animate([{opacity:1},{opacity:0}],{duration:980,fill:'forwards'})
    s.changed=true
  }
  private async export(){
    if(this.writing)return
    this.writing=true
    const {s,deck}=this.ui,r=s.renderer
    const [width,height]=sizes[this.shape]
    const old=r.getSize(new T.Vector2()),ratio=r.getPixelRatio()
    const save=deck.querySelector<HTMLButtonElement>('[data-act=export]')!
    save.disabled=true
    try{
      s.draw()
      let pending:Promise<Blob|null>
      try{
        r.setDrawingBufferSize(width,height,1)
        r.setViewport(0,0,width,height)
        s.camera.aspect=width/height
        this.frame()
        pending=new Promise(resolve=>s.canvas.toBlob(resolve,'image/png'))
      }finally{
        r.setDrawingBufferSize(old.x,old.y,ratio)
        s.draw()
      }
      const blob=await pending
      if(!blob)throw Error('PNG')
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob);a.download=`APEXFORM-${s.car.team.car}-${this.shot}-${width}x${height}.png`
      a.click()
      window.setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      this.exported.add(this.shot);this.render()
    }catch{toast(t('照片导出失败，请尝试其他比例。','Export failed. Try another format.'))}
    finally{this.writing=false;save.disabled=false}
  }

  // A single, reproducible, labelled reference sheet rather than four
  // separate downloads. It renders the current physical model, not icons.
  private async board(){
    if(this.writing)return
    this.writing=true
    const {s,panel}=this.ui,r=s.renderer
    const button=panel.querySelector<HTMLButtonElement>('[data-act=board]')!
    button.disabled=true;button.textContent=t('正在渲染四视图…','Rendering four views…')
    const saved={shape:this.shape,shot:this.shot,mm:this.mm,f:this.f,focus:this.focus,weather:this.weather,surface:this.surface,shellDeposit:this.shellDeposit,grain:this.grain,ev:this.ev,yaw:this.yaw,preset:this.preset,rig:{...s.rig},desired:{...s.desired},pose:s.currentPose,floor:s.floor.visible,shadow:s.shadow.visible}
    const old=r.getSize(new T.Vector2()),ratio=r.getPixelRatio()
    try{
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      const sheet=document.createElement('canvas');sheet.width=2560;sheet.height=1600
      const ctx=sheet.getContext('2d')!
      ctx.fillStyle='#0c1015';ctx.fillRect(0,0,2560,1600)
      ctx.fillStyle='#f4f6f9';ctx.font='bold 42px Arial'
      ctx.fillText(s.car.team.car+'  /  APEXFORM',52,62)
      ctx.font='23px Arial';ctx.fillStyle='#a4b2c4'
      ctx.fillText('2026 · TECHNICAL REFERENCE · DISPLAY MODEL / NOT TEAM CAD',52,99)
      this.shape='16:9';this.weather='clear';this.surface=this.shellDeposit={water:0,snow:0};this.grain=false;this.focus=undefined
      this.preset='paper';this.ev=0;this.yaw=0;this.f=11
      this.fit()
      for(let i=0;i<referenceShots.length;i++){
        const id=referenceShots[i]
        this.shot=id;this.mm=photoShots[id].mm
        this.reset()
        s.draw()
        s.floor.visible=false;s.shadow.visible=false
        r.setDrawingBufferSize(1208,668,1)
        r.setViewport(0,0,1208,668);s.camera.aspect=1208/668
        this.frame()
        const x=52+(i%2)*1248,y=127+Math.floor(i/2)*730
        ctx.drawImage(s.canvas,x,y,1208,668)
        ctx.fillStyle='#0c1015';ctx.fillRect(x,y+668,1208,47)
        ctx.fillStyle='#edf3fa';ctx.font='bold 25px Arial'
        ctx.fillText(String(i+1).padStart(2,'0')+'   '+photoShots[id].title[1].toUpperCase(),x,y+698)
        ctx.fillStyle='#8292a6';ctx.font='19px Arial'
        ctx.fillText(String(this.mm)+' mm  /  f11',x+1016,y+698)
        r.setDrawingBufferSize(old.x,old.y,ratio)
      }
      const blob=await new Promise<Blob|null>(resolve=>sheet.toBlob(resolve,'image/png'))
      if(!blob)throw Error('board')
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`APEXFORM-${s.car.team.car}-Reference-board-2560x1600.png`;a.click()
      window.setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      referenceShots.forEach(id=>this.exported.add(id))
    }catch{toast(t('四视图导出失败，请尝试单张导出。','Reference board export failed. Try a single shot.'))}
    finally{
      this.shape=saved.shape;this.shot=saved.shot;this.mm=saved.mm;this.f=saved.f;this.focus=saved.focus
      this.weather=saved.weather;this.surface=saved.surface;this.shellDeposit=saved.shellDeposit;this.grain=saved.grain;this.ev=saved.ev;this.yaw=saved.yaw;this.preset=saved.preset
      s.floor.visible=saved.floor;s.shadow.visible=saved.shadow
      s.currentPose=saved.pose;Object.assign(s.desired,saved.desired);Object.assign(s.rig,saved.rig)
      r.setDrawingBufferSize(old.x,old.y,ratio);this.writing=false
      this.render();s.draw()
    }
  }
  act(id:string,value:string){
    if(id==='export'){void this.export();return}
    if(id==='board'){void this.board();return}
    if(id==='shot'&&shotKeys.includes(value as PhotoShot)){
      this.shot=value as PhotoShot;const recipe=photoShots[this.shot]
      this.mm=recipe.mm;this.f=recipe.ap;this.focus=undefined;this.reset()
    }
    if(id==='light'&&Object.hasOwn(styles,value))this.preset=value as keyof typeof styles
    if(id==='format'&&Object.hasOwn(sizes,value)){this.shape=value as keyof typeof sizes;this.reset()}
    if(id==='grain')this.grain=!this.grain
    if(id==='rain'||id==='snow'){
      this.weather=this.weather===id?'clear':id
      this.previousWeatherTick=performance.now()
    }
    if(id==='clear-weather')this.weather='clear'
    if(id==='grid')this.grid=!this.grid
    if(id==='auto-focus')this.focus=undefined
    this.render()
  }
  input(id:string,value:string){
    if(id==='ev')this.ev=+value
    if(id==='mm')this.mm=+value
    if(id==='ap')this.f=+value
    if(id==='az')this.yaw=+value
    if(id==='rainIntensity')this.rainIntensity=Math.max(0,Math.min(100,+value))
    if(id==='snowIntensity')this.snowIntensity=Math.max(0,Math.min(100,+value))
    this.ui.s.changed=true
  }
  tick(dt:number){
    // Match deposition to real time even on slower renderers. Cap gaps
    // so background tabs cannot deposit minutes of precipitation.
    const now=performance.now()
    const elapsed=this.previousWeatherTick?Math.min(.8,(now-this.previousWeatherTick)/1000):dt
    this.previousWeatherTick=now
    if(this.writing)return false
    if(this.weather==='rain')this.shower.tick(Math.min(elapsed,.1))
    if(this.weather==='snow')this.snowfall.tick(Math.min(elapsed,.1))
    const old=this.surface,oldBody=this.shellDeposit
    const strength=(this.weather==='snow'?this.snowIntensity:this.rainIntensity)/100
    this.surface=advanceSurface(old,this.weather,elapsed,strength)
    this.shellDeposit=advanceBodySurface(oldBody,this.weather,elapsed,strength)
    const changed=this.surface.water!==old.water||this.surface.snow!==old.snow||this.shellDeposit.water!==oldBody.water||this.shellDeposit.snow!==oldBody.snow
    if(this.weather!=='clear'||this.shellDeposit.water>0)this.weatherClock+=elapsed
    if(changed)this.readSurface()
    return this.weather!=='clear'||changed
  }
  dispose(){
    const s=this.ui.s
    this.observer.disconnect()
    this.lights.forEach((light,i)=>light.copy(this.saved.lights[i]))
    s.camera.filmGauge=this.saved.film
    s.renderer.toneMappingExposure=this.saved.exposure
    s.scene.environmentRotation.y=this.saved.angle
    s.scene.environmentIntensity=this.saved.env
    this.weather='clear';this.surface={water:0,snow:0};this.paintSurface()
    this.bodyWeather.dispose();this.lens.dispose();this.shower.dispose();this.snowfall.dispose()
    s.crop=undefined
  }
}
