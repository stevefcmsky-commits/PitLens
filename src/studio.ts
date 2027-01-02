import {convoyTravel,garageDistance} from './showroom-drive'
import {bodyDrop} from './stance'
import * as T from 'three'
import {lighting, platform, ShowroomLighting, tunnelFloor} from './stage-light'
import {CircuitLighting,sunVector,trackLightState,type TrackLight} from './track-visuals'
import {resumeTravel,slowTravel,wing} from './wing'
import {Car, offsets, type Part} from './car'
import {type Team,type TeamID} from './teams'
import {maxCars} from './compare-data'
import {advanceMechanicalAngle,defaultMechanicalRate,mechanicalRateOf,type MechanicalRate} from './mechanical-playback'

function shadowPlane(){
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const ctx=c.getContext('2d')!
  ctx.scale(128,128);ctx.translate(4,2)
  function contact(x:number,z:number,rx:number,rz:number,weight:number){
    ctx.save();ctx.translate(x,z);ctx.scale(rx,rz)
    const g=ctx.createRadialGradient(0,0,.0,0,0,1)
    for(const [p,a] of [[0,1],[.52,.92],[.73,.49],[1,0]])g.addColorStop(p,`rgba(0,0,0,${weight*a})`)
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  contact(-.15,.05,3.77,1.55,.68);contact(.4,0,2.54,1.05,.92)
  contact(-1.52,0,1.47,.52,.8);contact(-2.53,0,.67,1.17,.79)
  for(const x of [-1.7,1.7])for(const z of [-.77,.77]){
    contact(x,z,.56,.39,.86);contact(x,z,.23,.27,1)
  }
  const map=new T.CanvasTexture(c)
  const mesh=new T.Mesh(new T.PlaneGeometry(8,4),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  mesh.rotation.x=-Math.PI/2;mesh.position.y=-.005;mesh.renderOrder=-3
  return mesh
}
export const poses={
  hero:[-.635,.277],side:[0,.055],top:[0,Math.PI/2-.001],front:[-Math.PI/2,.095],rear:[Math.PI/2,.13],under:[0,-1.57],plate:[2.96,.09]
}
// Wall centres in the packaged cars, including cars with a baked-in label.
// No placeholder plate for cars whose interior does not carry one.
const plates:Partial<Record<TeamID,[number,number,number]>>={
  rbr:[-.4465,.5024,.2928],amr:[-.5343,.5126,.2638],mer:[-.4827,.5079,.2666],fer:[-.4555,.5553,.2682],
  aud:[-.519,.52,.267],cad:[-.504,.527,.275],mcl:[-.519,.552,.281],vca:[-.56,.486,.25]
}
export type Pose=keyof typeof poses
export type Mode='studio'|'parts'|'wind'|'evo'|'compare'|'telemetry'|'lab'
type CameraRig={yaw:number,elevation:number,zoom:number,x:number,y:number,z:number}
const clamp=T.MathUtils.clamp
const start=()=>({yaw:poses.hero[0],elevation:poses.hero[1],zoom:1,x:-.29,y:.52,z:0})
const shortest=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
export class Studio{
  renderer:T.WebGLRenderer
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(27,1,.035,90)
  car:Car
  rivals:Car[]=[]
  get fleet(){return [this.car,...this.rivals]}
  private ports:DOMRect[]=[]
  shadow=shadowPlane()
  private sunShadow=this.shadow.clone()
  private circuitLighting:CircuitLighting
  private sunDirection=new T.Vector3()
  private swap?:{next:Car;shadow:ReturnType<typeof shadowPlane>;ready:boolean;start:number;waiting:number;distance:number;skip:boolean;resolve:()=>void}
  get showroomSwitching(){return !!this.swap}
  skipShowroomSwap(){if(this.swap)this.swap.skip=true}
  floor=platform()
  readonly lights:ReturnType<typeof lighting>
  private belt=tunnelFloor()
  private showroom:ShowroomLighting
  view:Mode='studio'
  active?:Part
  solo=false
  get kit(){return this.view==='parts'||(this.view==='studio'||this.view==='lab')&&this.solo?this.car.assemblies.kitFor(this.active):undefined}
  layer=''
  only=false
  split=0
  targetSplit=0
  private clearInspection(){
    this.layer='';this.only=false;this.split=this.targetSplit=0
  }
  ghost=false
  explode=0
  targetExplode=0
  illustrating=false
  aero=0
  targetAero=0
  slowWing=false
  private wingClock=0
  private travel=0
  rotating=false
  driving=false
  mechanicalRate:MechanicalRate=defaultMechanicalRate
  setMechanicalRate(value:number|string){
    const rate=mechanicalRateOf(value)
    if(rate!==undefined){this.mechanicalRate=rate;this.changed=true}
  }
  angle=0
  rig=start()
  desired=start()
  last=0
  currentPose:Pose='hero'
  moving=false
  changed=true
  private viewport:HTMLElement
  private windTier=0
  private sampled=0
  private slowFrames=0
  private windCar?:Car
  private windWing=-1
  private windExplode=-1
  get flowTier(){return this.windTier}
  // Use a sustained slow frame rate, not a single model load, to step down.
  // Allow a much longer stable interval before raising the budget again.
  private paceWind(dt:number){
    if(dt<=0||dt>.22)return
    this.sampled++
    if(dt>.024)this.slowFrames++
    if(this.sampled<36||this.sampled<240&&this.slowFrames<12)return
    const next=this.slowFrames>=12?Math.min(2,this.windTier+1):
      this.slowFrames<5?Math.max(0,this.windTier-1):this.windTier
    this.sampled=this.slowFrames=0
    if(next!==this.windTier){
      this.windTier=next
      this.resize()
    }
  }
  private pointerMoved=false
  private pointers=new Map<number,T.Vector2>()
  private callback?: (key:Part,layer?:string,point?:T.Vector3)=>void
  pitOrbit=false
  practice=false
  fixedCamera?:(camera:T.PerspectiveCamera,aspect:number)=>void
  onDial?:(delta?:number)=>void
  onLook?:(x?:number,y?:number)=>void
  openingPixelLimit=Infinity
  onFrame?: (dt:number,elapsed:number)=>boolean
  onMove?:()=>void
  onDraw?:()=>void
  onReset?:()=>void
  beforeRender?:()=>void
  windVolumeRender?:()=>void
  renderLab?:()=>void
  crop?:HTMLElement
  constructor(public canvas:HTMLCanvasElement,team:Team){
    this.viewport=document.getElementById('overlay')??canvas
    this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
    this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.07
    this.renderer.setClearColor(0,0)
    this.sunShadow.material=this.shadow.material.clone();this.sunShadow.visible=false;this.sunShadow.renderOrder=-4
    this.scene.add(this.shadow,this.sunShadow,this.floor,this.belt)
    this.lights=lighting(this.scene,this.renderer)
    this.circuitLighting=new CircuitLighting(this.scene,this.lights)
    this.showroom=new ShowroomLighting(this.scene,this.renderer,this.floor,this.lights)
    this.car=new Car(team)
    this.scene.add(this.car.root)
  }
  async init(pick:(part:Part,layer?:string,point?:T.Vector3)=>void,onModel?:()=>void){
    await this.car.init(onModel)
    this.callback=pick
    this.events()
    const resize=new ResizeObserver(()=>this.resize())
    resize.observe(this.canvas);resize.observe(this.viewport)
    this.resize()
    requestAnimationFrame(this.tick)
  }
  async changeCar(team:Team){await this.setFleet([team])}
  async setFleet(teams:Team[],signal?:AbortSignal,drive?:(car:Car)=>void,allowTeammates=false){
    if(!teams.length||teams.length>maxCars||!allowTeammates&&new Set(teams).size!==teams.length)throw Error('Invalid comparison')
    const current=this.fleet
    if(current.length===teams.length&&current.every((c,i)=>c.team===teams[i]))return
    const next:Car[]=[]
    try{
      // Decode one asset at a time to bound peak texture memory on mobile.
      // Retain the previous complete scene until every replacement is ready.
      for(const team of teams){
        const cached=current.find(c=>c.team===team&&!next.includes(c))
        const car=cached??new Car(team)
        next.push(car)
        if(!cached)await car.init(undefined,signal)
        // A canceled grid selection may have finished decoding after the
        // next one. Dispose only its new assets, leaving the live car alone.
        signal?.throwIfAborted()
      }
      if(drive&&current.length===1&&next.length===1&&current[0]!==next[0]){
        drive(next[0]);await this.driveShowroom(next[0]);signal?.throwIfAborted()
      }
    }catch(e){
      for(const c of next)if(!current.includes(c))c.dispose()
      throw e
    }
    this.scene.remove(this.car.root)
    for(const c of current)if(!next.includes(c))c.dispose()
    this.car=next[0];this.rivals=next.slice(1)
    for(const c of next)c.root.position.set(0,0,0)
    this.scene.add(this.car.root)
    this.ports=[];this.zoomAnchor=undefined;this.changed=true
  }
  private async driveShowroom(next:Car){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    this.setView('hero');this.pointers.clear()
    this.car.root.position.set(0,0,0)
    next.pose(0,0);next.roll(0);next.root.position.x=50
    const shadow=this.shadow.clone()
    shadow.position.x=50
    const stage=document.getElementById('stage')
    let resolve!:()=>void
    const finished=new Promise<void>(r=>{resolve=r})
    const swap={next,shadow,ready:false,start:-1,waiting:0,distance:0,skip:false,resolve}
    this.swap=swap
    this.scene.add(next.root,shadow)
    try{
      // Upload the arriving model while the old car is still onscreen.
      // Shader compilation is asynchronous when the browser supports it.
      const textures=new Set<T.Texture>()
      for(const {material} of next.meshes)for(const t of [material.map,material.normalMap,material.roughnessMap,material.metalnessMap,material.aoMap,material.emissiveMap])if(t)textures.add(t)
      for(const t of textures)this.renderer.initTexture(t)
      await this.renderer.compileAsync(this.scene,this.camera)
      swap.ready=true;swap.waiting=performance.now()
      stage?.classList.add('showroom-swap')
      await finished
    }finally{
      this.scene.remove(next.root,shadow)
      this.car.root.position.set(0,0,0)
      this.shadow.position.x=0
      next.root.position.set(0,0,0)
      this.swap=undefined;stage?.classList.remove('showroom-swap')
      this.changed=true
    }
  }
  private advanceShowroomSwap(time:number){
    const swap=this.swap
    if(!swap?.ready)return
    if(swap.start<0){
      if(!swap.skip&&this.moving&&time-swap.waiting<430)return
      this.frameCamera(this.viewport.clientWidth,this.viewport.clientHeight)
      swap.next.root.position.x=0
      swap.next.root.updateMatrixWorld(true)
      this.car.root.updateMatrixWorld(true)
      swap.distance=garageDistance(this.camera,new T.Box3().setFromObject(this.car.root),new T.Box3().setFromObject(swap.next.root))
      swap.start=time
    }
    const progress=swap.skip?1:Math.min(1,(time-swap.start)/1150)
    const {out,in:incoming,travel}=convoyTravel(progress,swap.distance)
    this.car.root.position.x=out;this.shadow.position.x=out
    swap.next.root.position.x=incoming;swap.shadow.position.x=incoming
    this.car.roll(travel);swap.next.roll(travel)
    this.changed=true
    if(progress===1)swap.resolve()
  }
  resize(){
    // The moving launch view does not need the full showroom shadow maps.
    if(Number.isFinite(this.openingPixelLimit))this.showroom.clear()
    this.ports=[]
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if(!w||!h)return
    // The canvas spans the stage throughout a session. Moving the panel
    // changes only the viewport, avoiding a GPU buffer reallocation on click.
    const ratio=this.view==='wind'?
      Math.min(Math.max(1,window.devicePixelRatio),Math.sqrt([1800000,1140000,760000][this.windTier]/(w*h))):
      Math.min(2,Math.max(1.42,window.devicePixelRatio),Math.sqrt(Math.min(3700000,this.openingPixelLimit)/(w*h)))
    if(this.canvas.width!==Math.floor(w*ratio)||this.canvas.height!==Math.floor(h*ratio)||this.renderer.getPixelRatio()!==ratio){
      this.renderer.setDrawingBufferSize(w,h,ratio)
    }
    this.changed=true
  }
  setMode(mode:Mode){
    if(mode!=='studio')this.showroom.clear()
    this.windCar=undefined
    this.sampled=this.slowFrames=0
    this.clearInspection()
    this.driving=false;this.angle=0;this.slowWing=false
    if(mode!=='parts')this.car.flip=true
    if(mode!=='parts'&&mode!=='evo')this.car.tail?.set(0)
    this.view=mode;this.active=undefined;this.solo=false;this.ghost=false;this.rotating=false
    this.targetExplode=mode==='parts'?.58:0;this.targetAero=0
    this.setView(mode==='wind'||mode==='compare'?'side':'hero')
  }
  testView(wheel:boolean){
    this.solo=wheel
    this.active=wheel?'cockpit':undefined
    this.layer=wheel?'wheel':''
    this.only=wheel
    this.setView('hero')
    Object.assign(this.rig,this.desired)
  }
  get plate(){return plates[this.car.team.id]}
  setView(pose:Pose){
    if(pose==='plate'&&(!this.plate||this.view!=='studio'))pose='hero'
    const cut=this.currentPose==='plate'||pose==='plate'
    this.zoomAnchor=undefined
    this.currentPose=pose
    const [y,e]=poses[pose]
    this.desired={...start(),yaw:y,elevation:e}
    this.rotating=false
    this.changed=true
    this.focus(this.active)
    if(pose==='plate'){
      const [x,y,z]=this.plate!
      Object.assign(this.desired,{x,y:y-bodyDrop(this.car.team.id),z,zoom:4})
    }
    // Do not fly the camera through the shell on entry or exit.
    if(cut)Object.assign(this.rig,this.desired)
  }
  focus(part?:Part){
    this.zoomAnchor=undefined
    if(part!==this.active){
      if(this.active==='rear-wing')this.setWing(Math.round(this.targetAero))
      this.slowWing=false
    }
    if(part!==this.active||!this.solo||!this.kit){this.driving=false;this.angle=0;this.clearInspection()}
    this.active=part
    if(this.layer&&!this.kit?.layers.some(l=>l.id===this.layer))this.clearInspection()
    this.changed=true
    const d=this.desired
    Object.assign(d,{x:-.29,y:.52,z:0,zoom:1})
    if(!part){this.solo=false;return}
    const piece=this.car.specimen(part)
    if(!piece)return
    const t=piece.center.clone()
    const off=offsets[part].clone();off.z*=piece.side
    t.addScaledVector(off,this.targetExplode)
    const size=this.only?this.car.assemblies.layerSize(part,this.layer):this.kit?.size
    const zoom=this.solo?clamp(5/(size??piece.distance),.6,55):clamp(3.24/piece.distance,1.06,2.05)
    Object.assign(d,{x:t.x,y:t.y,z:t.z,zoom})
    if(this.view==='compare'){
      // Fit every isolated specimen at one common scale. The camera targets
      // its centre, so a smaller component stays smaller in the next cell.
      const size=Math.max(...this.fleet.map(c=>c.specimen(part)?.distance??0))
      d.zoom=this.solo?clamp(5/size,.55,55):clamp(3.1/size,1.15,3.2)
      if(this.currentPose==='hero'){
        d.yaw=part==='rear-wing'?.91:part==='cockpit'?.82:-.62
        d.elevation=part==='cockpit'?1.22:part==='floor'?.83:.32
      }
      if(this.solo){
        const u=Math.abs(Math.cos(d.yaw)),v=Math.abs(Math.sin(d.yaw))
        const h=Math.abs(Math.cos(d.elevation)),k=Math.abs(Math.sin(d.elevation))
        const sizes=this.fleet.map(c=>c.specimen(part)!.size)
        if(part==='rear-wing'){
          // Show the upper assembly above the crash structure. Align
          // to the same ground datum, independently of the lower mounts.
          d.y=.817+off.y*this.targetExplode
          for(let i=0;i<sizes.length;i++)sizes[i]=new T.Vector3(.65,.51,Math.max(1.14,sizes[i].z))
        }
        const widths=sizes.map(b=>u*b.x+v*b.z)
        const heights=sizes.map(b=>b.y*h+k*(v*b.x+u*b.z))
        // Unit zoom uses the maximum projected bounds, including the
        // moving wing. Keep the scale constant during manual rotation.
        this.isolatedWidth=Math.max(...widths)
        this.isolatedHeight=Math.max(...heights)
        // Fit the near face as well. A centre-plane fit crops the casing
        // or tyre when the object is deep relative to the viewport height.
        this.isolatedDepth=part==='rear-wing'?0:Math.max(...sizes.map(b=>h*(v*b.x+u*b.z)+k*b.y))
        d.zoom=1
      }
      return
    }
    if(part==='cockpit'&&this.currentPose==='hero'){
      if(this.solo){
        const face=this.only&&(this.layer==='wheel'||this.layer==='display')
        d.yaw=face?1.49:this.only?-.77:.57
        d.elevation=face?.13:this.only?.76:.58
        return
      }
      // Look into the opening from behind the wheel, following the seat
      // through separation. Explicit side, top and rear poses stay available.
      const offset=this.targetExplode
      Object.assign(d,{yaw:.82,elevation:1.22,x:-.421+off.x*offset,y:.463+off.y*offset,
        z:0,zoom:4.42*(1+.48*offset)})
      return
    }
    if(part==='ftm'){
      Object.assign(d,{x:2.193+off.x*this.targetExplode,y:.534+off.y*this.targetExplode,z:0,zoom:this.solo?18.8:7.7})
      if(this.currentPose==='hero')Object.assign(d,{yaw:1.06,elevation:.188})
      return
    }
    if(part==='rear-wing'&&this.view==='parts'&&!this.solo){d.y+=.16;d.zoom=2.44}
    if(part==='rear-wing'&&this.solo&&wing(this.car.team.id)){
      const mcl=this.car.team.id==='mcl'
      Object.assign(d,{x:(mcl?2.14:2.158)+off.x*this.targetExplode,y:(mcl?.925:.942)+off.y*this.targetExplode,zoom:mcl?5.6:4.66})
    }
    if(this.currentPose==='hero'){
      d.yaw=part==='rain-light'?1.22:part==='turbo'||part==='electric'?-1.12:part==='v6'?-.31:t.x>.73?.69:-.69
      if(this.solo&&this.kit)d.yaw=part==='gearbox'?.93:part==='brakes'?.61:part==='sidepods'?-.46:part==='battery'?-.7:part==='v6'?-.223:-.56
      if(part==='rear-wing'&&wing(this.car.team.id))d.yaw=1.029
      d.elevation=this.solo&&this.layer==='cooler'?.68:part==='v6'&&this.solo?.154:part==='floor'||part==='cockpit'||part==='battery'?.67:.32
      if(this.solo&&this.only&&part==='chassis'&&['bulkhead','locators','services'].includes(this.layer))Object.assign(d,{yaw:1.11,elevation:.31})
      if(this.solo&&part==='v6'){
        // Show both banks at rest and keep the moving valve train side-on.
        if(!this.only&&this.targetSplit===0)Object.assign(d,{yaw:-.76,elevation:.39})
        if(this.only&&this.layer==='mount')Object.assign(d,{yaw:-1.11,elevation:.29})
        if(this.only&&['injection','intake','covers'].includes(this.layer))Object.assign(d,{yaw:-.63,elevation:.58})
      }
      if(this.solo&&this.only&&part==='engine-cover'&&this.kit?.layers.some(l=>l.id==='divider')){
        if(this.layer==='inlet')Object.assign(d,{yaw:-.89,elevation:.21})
        if(this.layer==='divider')Object.assign(d,{yaw:-1.19,elevation:.18})
      }
      if(this.solo&&part==='front-suspension'){
        // Look across the damper, not down its piston rod. Face the axis
        // of the torsion bar obliquely so the cheek plates stay distinct.
        d.yaw=!this.only?-1.033:this.layer==='damper'?-1.48:this.layer==='rack'?-1.18:-.79
        d.elevation=!this.only?.51:this.layer==='damper'?.04:.36
      }
    }
  }
  setWing(value:number,immediate=false){
    this.slowWing=false
    this.targetAero=value
    if(immediate){this.aero=value;this.travel=value}
    this.changed=true
  }
  toggleWing(){
    this.slowWing=!this.slowWing
    if(this.slowWing)this.wingClock=resumeTravel(this.aero,this.wingClock)
    this.setTravel(this.aero)
  }
  private setTravel(progress:number){
    this.targetAero=this.travel=this.aero=progress
    this.changed=true
  }
  private aim=new T.Vector3()
  private zoomAnchor?:T.Vector3
  private anchorCar?:Car
  private raycaster=new T.Raycaster()
  private panHeight=1
  private wingCut=new T.Plane(new T.Vector3(0,1,0))
  private get upperWing(){return this.view==='compare'&&this.solo&&this.active==='rear-wing'}
  private isolatedWidth=1
  private isolatedHeight=1
  private isolatedDepth=0
  private compareRects(){
    if(!this.ports.length)this.ports=Array.from(this.viewport.querySelectorAll('.car-viewport'),n=>n.getBoundingClientRect())
    return this.ports
  }
  private port(x:number,y:number){
    if(this.view!=='compare')return {car:this.car,r:(this.crop??this.viewport).getBoundingClientRect()}
    const ports=this.compareRects()
    const index=ports.findIndex(r=>x>=r.left&&y>=r.top&&x<r.right&&y<r.bottom)
    return index>=0?{car:this.fleet[index],r:ports[index]}:undefined
  }
  private hit(x:number,y:number,port=this.port(x,y)){
    if(!port)return
    const {car,r}=port
    this.raycaster.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-2*(y-r.top)/r.height),this.camera)
    return this.raycaster.intersectObjects(car.meshes,false).find(hit=>{
      if(this.upperWing&&this.wingCut.distanceToPoint(hit.point)<0)return false
      for(let node:T.Object3D|null=hit.object;node;node=node.parent)if(!node.visible)return false
      const material=(hit.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material
      const planes=material.clippingPlanes
      if(this.renderer.localClippingEnabled&&planes?.length){
        const outside=(plane:T.Plane)=>plane.distanceToPoint(hit.point)<0
        if(material.clipIntersection?planes.every(outside):planes.some(outside))return false
      }
      return !this.ghost||material.opacity>.3
    })
  }
  private anchor(x:number,y:number){
    const port=this.port(x,y)
    if(!port){
      this.panHeight=this.viewport.clientHeight
      return this.aim.clone()
    }
    const {r}=port
    this.panHeight=r.height
    if(this.zoomAnchor&&this.anchorCar===port.car){
      const ndc=this.zoomAnchor.clone().project(this.camera)
      if(ndc.z<1&&Math.hypot((ndc.x+1)*.5*r.width+r.left-x,(1-ndc.y)*.5*r.height+r.top-y)<1)return this.zoomAnchor
    }
    this.anchorCar=port.car
    const point=this.hit(x,y,port)?.point
    if(point)return point
    // Empty background uses the current focus plane, so the wheel still
    // behaves like zooming on a photograph when there is no surface hit.
    const plane=new T.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new T.Vector3()),this.aim)
    return this.raycaster.ray.intersectPlane(plane,new T.Vector3())??this.aim.clone()
  }
  zoom(scale:number){
    this.desired.zoom=clamp(this.desired.zoom*scale,this.currentPose==='plate'?3:.5,this.pitOrbit?3.2:this.solo?120:this.active==='ftm'?27:this.view==='studio'||this.view==='compare'||this.view==='lab'?22:9)
    this.changed=true
  }
  private zoomAt(scale:number,point:T.Vector3){
    const d=this.desired,old=d.zoom
    this.zoom(scale)
    if(d.zoom===old)return
    // Scale the whole camera-to-hit vector. The focus already includes the
    // offset for an oblique view. Preserve any zoom steps still in flight.
    const k=1-old/d.zoom
    for(const axis of ['x','y','z'] as const){
      const target=this.aim[axis]+d[axis]-this.rig[axis]
      d[axis]+=(point[axis]-target)*k
    }
    this.zoomAnchor=point
  }
  private pan(delta:T.Vector2,point:T.Vector3){
    const d=this.desired
    const depth=-point.clone().applyMatrix4(this.camera.matrixWorldInverse).z
    const unit=2*depth*this.rig.zoom/(this.panHeight*this.camera.projectionMatrix.elements[5]*d.zoom)
    const offset=new T.Vector3(-delta.x,delta.y,0).applyQuaternion(this.camera.quaternion).multiplyScalar(unit)
    d.x+=offset.x;d.y+=offset.y;d.z+=offset.z
  }
  private events(){
    const c=this.canvas
    const position=(e:PointerEvent)=>new T.Vector2(e.clientX,e.clientY)
    let panPoint:T.Vector3|undefined,pinchPoint:T.Vector3|undefined
    let hub:T.Vector2|undefined
    const stopTurn=()=>{
      if(hub)this.onDial?.()
      hub=undefined
    }
    const midpoint=()=>{const [a,b]=this.pointers.values();return a.clone().lerp(b,.5)}
    const distance=()=>{const [a,b]=this.pointers.values();return a.distanceTo(b)}
    c.oncontextmenu=e=>e.preventDefault()
    c.onpointerdown=e=>{
      if(this.showroomSwitching||e.button>2||this.pointers.size>=2)return
      // The cut-outs between the hub and the grips are part of the drag
      // area too. Use the projected wheel for both wheel and cockpit views.
      const centre=this.onDial&&!this.pointers.size&&e.button===0&&!e.shiftKey
        ?this.car.assemblies.steeringHub:undefined
      if(centre){
        const r=this.viewport.getBoundingClientRect()
        const screen=this.project(centre)
        const edge=this.project(centre.addScaledVector(new T.Vector3(1,0,0).applyQuaternion(this.camera.quaternion),.19))
        const axis=new T.Vector2(r.left+screen.x,r.top+screen.y)
        if(axis.distanceTo(position(e))<=Math.max(44,Math.abs(edge.x-screen.x))){
          hub=axis
          this.rotating=false
        }
      }
      if(this.fixedCamera&&!hub&&!this.onLook)return
      if(this.fixedCamera&&this.pointers.size)return
      this.pointers.set(e.pointerId,position(e))
      this.pointerMoved=this.pointers.size>1
      if(this.pointers.size===2){
        stopTurn()
        const mid=midpoint()
        pinchPoint=this.anchor(mid.x,mid.y);panPoint=undefined
      }else if(!this.fixedCamera&&(e.button!==0||e.shiftKey)){
        this.pointerMoved=true
        panPoint=this.anchor(e.clientX,e.clientY)
      }
      c.setPointerCapture(e.pointerId)
    }
    c.onpointermove=e=>{
      const prev=this.pointers.get(e.pointerId)
      if(!prev)return
      if(this.fixedCamera&&!hub&&!this.onLook)return
      const delta=position(e).sub(prev)
      if(!this.pointerMoved&&delta.length()<3)return
      this.pointerMoved=true
      if(this.pointers.size===2&&pinchPoint){
        const prevDistance=distance(),mid=midpoint()
        this.pointers.set(e.pointerId,position(e))
        this.zoomAt(distance()/Math.max(1,prevDistance),pinchPoint)
        this.pan(midpoint().sub(mid),pinchPoint)
      }else{
        this.pointers.set(e.pointerId,position(e))
        if(hub&&this.onDial){
          const a=prev.clone().sub(hub),b=position(e).sub(hub)
          if(a.length()>10&&b.length()>10)this.onDial(Math.atan2(a.cross(b),a.dot(b)))
        }else if(this.fixedCamera&&this.onLook)this.onLook(delta.x/Math.min(350,c.clientWidth*.42),delta.y/Math.min(210,c.clientHeight*.44))
        else if(panPoint)this.pan(delta,panPoint)
        else{
          this.desired.yaw-=delta.x*.008
          this.desired.elevation=clamp(this.desired.elevation+delta.y*.008,this.pitOrbit?.15:-1.5705,1.5705)
        }
      }
      this.rotating=false;this.changed=true;this.onMove?.()
    }
    const release=(e:PointerEvent)=>{
      if(this.pointers.delete(e.pointerId)){stopTurn();this.onLook?.()}
      if(this.pointers.size<2)pinchPoint=undefined
      if(!this.pointers.size)panPoint=undefined
    }
    c.onpointerup=e=>{
      if(!this.pointers.has(e.pointerId))return
      const dial=!!hub
      release(e)
      if(this.fixedCamera||dial||this.pitOrbit||this.pointerMoved||!['studio','parts','compare','lab'].includes(this.view))return
      const mesh=this.hit(e.clientX,e.clientY)
      if(mesh)this.callback?.(mesh.object.userData.part,mesh.object.userData.layer,mesh.point)
    }
    c.onlostpointercapture=c.onpointercancel=e=>{release(e);this.pointerMoved=true}
    c.parentElement!.addEventListener('wheel',e=>{
      if(e.target!==c&&!(e.target as Element).closest('.pin'))return
      e.preventDefault()
      if(this.showroomSwitching||this.fixedCamera||!e.deltaY)return
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?this.viewport.clientHeight:1)
      const scale=Math.exp(-clamp(dy,-150,150)*(e.ctrlKey?.005:.0018))
      this.zoomAt(scale,this.anchor(e.clientX,e.clientY))
      this.rotating=false;this.onMove?.()
    },{passive:false})
    c.ondblclick=()=>this.showroomSwitching||this.fixedCamera?undefined:this.onReset?this.onReset():this.setView(this.view==='wind'||this.view==='compare'&&!this.active?'side':'hero')
  }
  private tick=(time:number)=>{
    requestAnimationFrame(this.tick)
    const elapsed=Math.max(0,(time-this.last)*.001);this.last=time
    const dt=Math.min(.05,elapsed)
    if(document.hidden||!this.canvas.clientWidth)return
    if(this.view==='wind')this.paceWind(elapsed)
    if(this.rotating)this.desired.yaw+=dt*.27
    if(this.driving){this.angle=advanceMechanicalAngle(this.angle,dt,this.mechanicalRate,true);this.changed=true}
    const f=1-Math.exp(-dt*10)
    // A switch from a tiny isolated fitting can span a 10× change in
    // magnification. Frame the new assembly even if loading stalls a frame.
    const fit=(this.view==='parts'||this.view==='lab')&&this.solo
    const cameraEase=fit?1-Math.exp(-elapsed*10):f
    let diff=0
    for(const key of Object.keys(this.rig) as (keyof CameraRig)[]){
      const gap=key==='yaw'?shortest(this.rig.yaw,this.desired.yaw):this.desired[key]-this.rig[key]
      if(key==='zoom'&&(this.zoomAnchor||fit&&gap<0)&&Math.abs(gap)>.0001){
        // Camera distance is proportional to 1/zoom. Ease in distance to
        // keep the cursor anchored through every intermediate frame.
        this.rig.zoom=1/T.MathUtils.lerp(1/this.rig.zoom,1/this.desired.zoom,cameraEase)
      }else this.rig[key]+=Math.abs(gap)>.0001?gap*cameraEase:gap
      diff+=Math.abs(gap)
    }
    const ex=this.targetExplode-this.explode,air=this.targetAero-this.aero
    this.explode+=Math.abs(ex)>.0001?ex*f:ex
    const split=this.targetSplit-this.split
    this.split+=Math.abs(split)>.0001?split*cameraEase:split
    diff+=Math.abs(split)
    if(this.slowWing){
      this.wingClock=(this.wingClock+dt)%5.2
      this.setTravel(slowTravel(this.wingClock))
    }else if(air){
      // Visualise a command within 380 ms. This timing is not telemetry.
      const step=Math.sign(air)*dt/.38
      this.travel=clamp(this.travel+step,0,1)
      this.aero=this.travel===this.targetAero?this.targetAero:this.travel
    }
    const wasMoving=this.moving
    this.moving=diff+Math.abs(ex)+Math.abs(air)>.00005
    this.advanceShowroomSwap(time)
    const frame=this.onFrame?.(dt,elapsed)
    if(this.changed||this.moving||wasMoving||frame){this.draw();this.changed=false}
  }
  private frameCamera(w:number,h:number){
    const d=this.rig,e=d.elevation,y=d.yaw
    const aspect=w/h
    this.camera.far=this.practice?880:90
    if(this.fixedCamera){
      this.camera.aspect=aspect
      this.fixedCamera(this.camera,aspect)
      this.camera.updateProjectionMatrix()
      this.camera.updateMatrixWorld()
      return
    }
    const oblique=Math.abs(Math.sin(y)*Math.cos(e))
    const top=Math.abs(Math.sin(e))
    const horizontal=(this.pitOrbit?6.72:5.56)*Math.abs(Math.cos(y))+(this.pitOrbit?3.85:1.93)*Math.abs(Math.sin(y))
    const vertical=(1.09+top*(1.6+oblique*3.6))
    let width=Math.max(horizontal,2.6), height=vertical
    let coverage=.87
    if(this.view==='studio'&&!this.pitOrbit){
      // Leave room for the view toolbar when looking along a car's side.
      const side=Math.abs(Math.cos(y)*Math.cos(e))**12
      coverage=aspect<1?.945:.837-Math.min(.105,68/w)*side
    }
    if(this.view==='wind'){width=8.25;height=2.55;coverage=.96}
    if(this.view==='compare'){
      coverage=.794
      // Reserve clearance for the near tyre on short four-car rows.
      height+=.28+this.explode*.19
    }
    const exp=this.explode
    const isolatedSpan=this.view==='compare'?Math.max(this.isolatedHeight/.84,this.isolatedWidth/(.81*aspect)):5*(1+(this.only?0:(this.kit?.spread??0)*this.split))/Math.min(.725,.78*aspect)
    const span=this.solo?isolatedSpan:Math.max(width/coverage/aspect,height/(this.view==='studio'?.67:.76))*(1+.48*exp)
    const headOn=this.pitOrbit||this.solo||this.view==='wind'?0:.79*Math.pow(oblique,6)*(1+.6*exp)
    const plate=this.currentPose==='plate'
    // Keep the camera inside the cockpit on narrow phones. Widen the lens
    // for portrait mode instead of backing through the opposite wall.
    this.camera.fov=plate?2*Math.atan(Math.max(.15,.252/aspect)/.48)*180/Math.PI:27
    const nearFace=this.solo&&this.view==='compare'?this.isolatedDepth*.5:0
    const rad=plate?.96/d.zoom:(span/(2*Math.tan(this.camera.fov*Math.PI/360))+headOn+nearFace)/d.zoom
    this.camera.near=Math.min(.035,rad*.09)
    const target=this.aim.set(d.x,this.view==='wind'?d.y+.384:d.y,d.z)
    // Center the projected triangle, compensating for perspective on a long chassis.
    if(!this.pitOrbit&&!this.active&&!plate){
      target.x+=Math.sin(y)*Math.abs(Math.cos(y))*.64
      target.y+=.105*exp
      if(this.view==='compare')target.y+=(.016+.045*exp)*Math.cos(e)
    }
    const direction=new T.Vector3(Math.sin(y)*Math.cos(e),Math.sin(e),Math.cos(y)*Math.cos(e))
    this.camera.aspect=aspect
    this.camera.position.copy(target).addScaledVector(direction,rad)
    this.camera.lookAt(target)
    this.camera.updateProjectionMatrix()
    this.camera.projectionMatrix.elements[9]=plate?(aspect<1?-.18:0):this.view==='studio'&&!this.pitOrbit&&!this.solo?(aspect<1?.02:-.074):0
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
    this.camera.updateMatrixWorld()
  }
  project(point:T.Vector3){
    const n=point.clone().project(this.camera)
    return {x:(n.x+1)*.5*this.viewport.clientWidth,y:(1-n.y)*.5*this.viewport.clientHeight,visible:n.z>0&&n.z<1}
  }
  draw(){
    const frame=this.crop??this.viewport
    const r=this.renderer,w=frame.clientWidth,h=frame.clientHeight
    this.viewport.classList.toggle('closeup',this.view==='studio'&&this.rig.zoom>1.45)
    if(w<1||h<1)return
    const bottom=this.canvas.clientHeight-h-(this.view==='lab'?this.viewport.offsetTop:0)
    r.setViewport(this.crop?.offsetLeft??0,bottom-(this.crop?.offsetTop??0),w,h)
    // Wheel rotation and the rolling road are separate transforms. On a steady
    // run there is no change to the materials or assembly layout.
    if(this.view!=='wind'||this.windCar!==this.car||this.windWing!==this.aero||this.windExplode!==this.explode){
      this.car.pose(this.explode,this.aero,this.illustrating?undefined:this.active,this.solo,this.ghost,this.angle,this.view==='compare',this.split,this.layer,this.only)
      this.windCar=this.view==='wind'?this.car:undefined
      this.windWing=this.aero
      this.windExplode=this.explode
    }
    this.floor.visible=!this.fixedCamera&&!this.practice&&(this.view==='studio'||!!this.crop)&&!this.solo&&this.rig.elevation>.015
    this.belt.visible=this.view==='wind'&&this.rig.elevation>.015
    const track=this.practice?this.scene.userData[trackLightState] as TrackLight|undefined:undefined
    if(!track)this.circuitLighting.restore()
    if(this.view==='studio'&&!document.body.classList.contains('launching')&&!this.practice&&!this.fixedCamera&&!this.pitOrbit&&!this.solo){
      const pose=[this.explode,this.aero,this.car.flip,this.angle,this.car.root.rotation.y,this.active,this.ghost,this.swap?.next.root.position.x,this.car.root.position.x].join('|')
      this.showroom.apply(this.car.root,this.floor.visible,pose,w,this.swap?.next.root)
    }else this.showroom.clear()
    if(track)this.circuitLighting.apply(track)
    ;(this.floor.material as T.ShaderMaterial).uniforms.color.value.set(this.car.team.accent)
    this.shadow.rotation.z=this.car.root.rotation.y
    this.shadow.visible=this.rig.elevation>-.015&&!this.solo
    this.sunShadow.visible=!!track&&track.day>.12&&track.rain<.65&&this.shadow.visible
    if(track&&this.sunShadow.visible){
      const sun=sunVector(track.hour,this.sunDirection),reach=Math.min(2.5,.64/Math.max(.22,sun.y))
      this.sunShadow.position.copy(this.car.root.position);this.sunShadow.position.x-=sun.x*reach;this.sunShadow.position.z-=sun.z*reach;this.sunShadow.position.y=-.004
      this.sunShadow.rotation.z=this.car.root.rotation.y;this.sunShadow.scale.set(1.12,1.20,1)
      this.sunShadow.material.opacity=(.22+.31*track.day)*(1.-track.rain*.88)
    }
    if(this.swap){this.swap.shadow.visible=this.shadow.visible;this.swap.shadow.rotation.z=this.shadow.rotation.z}
    this.shadow.material.opacity=clamp(1-this.explode*1.5,0,1)*(this.active?.35:1)
    if(this.view==='compare'&&this.rivals.length){
      const ports=this.compareRects(),cars=this.fleet
      if(ports.length!==cars.length||!ports[0].width||!ports[0].height)return
      const canvas=this.canvas.getBoundingClientRect()
      const {width,height}=ports[0]
      this.frameCamera(width,height)
      r.clear()
      r.setScissorTest(true)
      this.scene.remove(this.car.root)
      const key=this.active
      if(this.upperWing){
        this.wingCut.constant=-(.634+offsets['rear-wing'].y*this.explode)
        r.clippingPlanes=[this.wingCut]
      }
      const base=key&&this.solo?this.car.specimen(key):undefined
      for(const [i,car] of cars.entries()){
        const other=key&&base?car.specimen(key):undefined
        if(base&&other)car.root.position.subVectors(base.center,other.center)
        else car.root.position.set(0,0,0)
        if(this.upperWing)car.root.position.y=0
        if(i)car.pose(this.explode,this.aero,key,this.solo,this.ghost,0,true)
        this.scene.add(car.root)
        const rect=ports[i],left=rect.left-canvas.left,low=canvas.bottom-rect.bottom
        r.setViewport(left,low,rect.width,rect.height)
        r.setScissor(left,low,rect.width,rect.height)
        r.render(this.scene,this.camera)
        this.scene.remove(car.root)
      }
      if(this.upperWing)r.clippingPlanes=[]
      this.scene.add(this.car.root)
      r.setScissorTest(false);r.setViewport(0,bottom,w,h)
    }else{
      this.frameCamera(w,h)
      this.beforeRender?.()
      if(this.view==='wind')this.windVolumeRender?.()
      if(this.renderLab)this.renderLab()
      else r.render(this.scene,this.camera)
    }
    this.onDraw?.()
  }
  thumbnail(){
    const r=this.renderer
    const cam=new T.OrthographicCamera(-3.015,3.015,.79,-.79,.01,30)
    cam.position.set(-.29,.66,8);cam.lookAt(-.29,.55,0)
    this.shadow.visible=false;this.floor.visible=false
    r.setPixelRatio(1);r.setSize(506,133,false)
    r.render(this.scene,cam)
    const url=this.canvas.toDataURL('image/webp',.96)
    this.resize();this.draw()
    return url
  }
}
