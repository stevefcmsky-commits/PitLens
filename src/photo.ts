import * as T from 'three'
import {Lens,Rain} from './lens'
import {action,buttons,choice,dial,field,heading,note,numeric,textAt,type Experiment,type LabShell} from './lab-view'
import {icon,t,toast} from './ui'
import type {Part} from './car'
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
  private lights:T.DirectionalLight[]
  private saved
  private shape:keyof typeof sizes
  private preset:keyof typeof styles
  private yaw:number
  private ev:number
  private mm:number
  private f:number
  private wet:boolean
  private grain:boolean
  private focus?:T.Vector3
  private grid=false
  private observer:ResizeObserver
  private writing=false
  constructor(private ui:LabShell,p:URLSearchParams){
    const {s}=ui
    this.shape=choice(p,'format',['16:9','9:16','1:1'] as const,'16:9')
    this.preset=choice(p,'light',['midnight','dusk','ice','paper'] as const,'midnight')
    this.yaw=numeric(p,'az',-48,-180,180)
    this.mm=numeric(p,'mm',44,20,135)
    this.f=numeric(p,'ap',4,1.2,16)
    this.ev=numeric(p,'ev',0,-2,2)
    this.wet=p.get('rain')==='1';this.grain=p.get('grain')!=='0'
    if(p.has('fx'))this.focus=new T.Vector3(numeric(p,'fx',0,-5,5),numeric(p,'fy',0,-1,2),numeric(p,'fz',0,-2,2))
    this.lights=s.scene.children.filter((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight)
    this.saved={lights:this.lights.map(l=>l.clone()),exposure:s.renderer.toneMappingExposure,env:s.scene.environmentIntensity,angle:s.scene.environmentRotation.y,film:s.camera.filmGauge}
    this.lens=new Lens(s.renderer)
    this.shower=new Rain(s.scene)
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
    const base={light:this.preset,format:this.shape,mm:this.mm,ap:this.f,az:this.yaw,ev:this.ev,rain:+this.wet,grain:+this.grain,
      camx:round(x),camy:round(y),camz:round(z),camzoom:round(zoom),camyaw:round(yaw),camelevation:round(elevation)}
    return this.focus?{...base,fx:round(this.focus.x),fy:round(this.focus.y),fz:round(this.focus.z)}:base
  }
  reset(){
    const s=this.ui.s
    s.setView('hero')
    Object.assign(s.desired,{yaw:this.shape==='9:16'?-1.32:-.72,elevation:this.shape==='9:16'?.55:.165,zoom:this.shape==='9:16'?1.62:.95})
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
    panel.innerHTML=heading('02   /   PHOTO STUDIO',t('摄影棚','Photo studio'),t('点车身对焦，拖动取景。导出时自动隐藏界面。','Tap the car to focus. Drag to frame a clean export.'))+
      field(t('布光','Lighting'),buttons('light',[['midnight',t('曜黑','Noir')],['ice',t('冷调','Ice')],['dusk',t('落日','Dusk')],['paper',t('白棚','White')]],this.preset))+
      dial('az',t('主光方位','Key angle'),-180,180,this.yaw,'°')+
      dial('ev',t('曝光补偿','Exposure'),-2,2,this.ev,' EV',.1)+
      dial('mm',t('镜头焦距','Focal length'),20,135,this.mm,' mm')+
      dial('ap',t('光圈','Aperture · f/'),1.2,16,this.f,'',.1)+
      `<div class="lab-options">${action('rain',t('雨幕','Rain'),'Cloud',this.wet)}${action('grain',t('颗粒','Grain'),undefined,this.grain)}${action('grid',t('构图线','Grid'),undefined,this.grid)}</div>`+
      note('景深依照三维表面距离估算。导出的 PNG 保留车身涂装与当前焦点。','Depth of field uses the scene depth. The PNG keeps the current livery and focus.')
    const [w,h]=sizes[this.shape]
    deck.innerHTML=`<div class="photo-setting">${buttons('format',[['16:9','16:9'],['9:16','9:16'],['1:1','1:1']],this.shape)}
      <span>${w} × ${h} · PNG</span></div>
      <button data-act="auto-focus">${icon('Focus',16)}<span id="focus-distance"></span></button>
      <button class="lab-primary" data-act="export">${icon('Camera',18)}${t('导出照片','Export')}</button>`
    this.fit()
  }
  private frame(){
    const {s,deck}=this.ui
    const [top,horizon,key,rim]=styles[this.preset]
    const a=this.yaw*Math.PI/180
    const [main,edge]=this.lights
    main.color.set(key);edge.color.set(rim)
    main.position.set(6*Math.sin(a),3.1,6*Math.cos(a));main.intensity=1.73
    edge.position.set(-4*Math.sin(a+.6),4,-4*Math.cos(a+.6));edge.intensity=this.wet?3.3:2.35
    s.scene.environmentRotation.y=this.saved.angle+a+.86
    s.scene.environmentIntensity=this.preset==='paper'?.64:this.wet?.45:.37
    s.renderer.toneMappingExposure=1.08*2**this.ev
    const cam=s.camera
    cam.setFocalLength(this.mm)
    const at=this.focus??new T.Vector3(s.rig.x,s.rig.y,s.rig.z)
    const depth=Math.max(.22,-at.clone().applyMatrix4(cam.matrixWorldInverse).z)
    textAt(deck.querySelector('#focus-distance'),(this.focus?'MF ':'AF ')+depth.toFixed(2)+' m')
    this.shower.mesh.visible=this.wet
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
      a.href=URL.createObjectURL(blob);a.download=`PitLens-${s.car.team.car}-${width}x${height}.png`
      a.click()
      window.setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }catch{toast(t('照片导出失败，请尝试其他比例。','Export failed. Try another format.'))}
    finally{this.writing=false;save.disabled=false}
  }
  act(id:string,value:string){
    if(id==='export'){void this.export();return}
    if(id==='light'&&Object.hasOwn(styles,value))this.preset=value as keyof typeof styles
    if(id==='format'&&Object.hasOwn(sizes,value)){this.shape=value as keyof typeof sizes;this.reset()}
    if(id==='grain')this.grain=!this.grain
    if(id==='rain')this.wet=!this.wet
    if(id==='grid')this.grid=!this.grid
    if(id==='auto-focus')this.focus=undefined
    this.render()
  }
  input(id:string,value:string){
    if(id==='ev')this.ev=+value
    if(id==='mm')this.mm=+value
    if(id==='ap')this.f=+value
    if(id==='az')this.yaw=+value
    this.ui.s.changed=true
  }
  tick(dt:number){
    if(this.wet)this.shower.tick(dt)
    return this.wet
  }
  dispose(){
    const s=this.ui.s
    this.observer.disconnect()
    this.lights.forEach((light,i)=>light.copy(this.saved.lights[i]))
    s.camera.filmGauge=this.saved.film
    s.renderer.toneMappingExposure=this.saved.exposure
    s.scene.environmentRotation.y=this.saved.angle
    s.scene.environmentIntensity=this.saved.env
    this.lens.dispose();this.shower.dispose()
    s.crop=undefined
  }
}
