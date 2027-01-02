import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import fixtures from '../assets/intro/fixtures.glb'
import type {Studio} from './studio'
import {IntroStage} from './intro-stage'
import {finishMechanical,spindleFinish} from './intro-finish'
import {carbonCoat,exposedComposite,finishCarbon,isCarbonFinish} from './intro-carbon'
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js'
import {internal,type Car} from './car'
import {channel,IntroCamera,tracks,sample,type Track} from './intro-motion'

const {lerp,smootherstep}=T.MathUtils
let ltcReady=false
export async function loadFixtures(){
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(fixtures.buffer,'')).scene
}

type Mount={node:T.Object3D,curve:Track,rest:T.Vector3,enclosed:boolean}

// The survival cell, underside and rear shell are one group in the viewer.
// Split only for transport. The three planes meet in model space so the
// untouched painted shell can take over once all three are seated.
class Shell {
  private front=new T.Plane(new T.Vector3(-1,0,0))
  private back=new T.Plane(new T.Vector3(1,0,0))
  private top=new T.Plane(new T.Vector3(0,1,0))
  private bottom=new T.Plane(new T.Vector3(0,-1,0))
  private lowerFront=this.front.clone()
  private copies:T.Material[]=[]
  private slices:T.Group[]=[]
  private body:T.Group
  constructor(car:Car,fade:{value:number}){
    this.body=car.specimen('chassis')!.group
    for(const planes of [[this.front,this.top],[this.lowerFront,this.bottom],[this.back]]){
      const piece=this.body.clone()
      car.root.add(piece)
      piece.traverse(o=>{
        if(!(o instanceof T.Mesh))return
        const previous=o.material
        const m=o.material=previous instanceof T.MeshStandardMaterial&&isCarbonFinish(previous)?carbonCoat(o,car.root,previous,fade):previous.clone()
        m.clippingPlanes=planes;m.clipShadows=true
        if(car.team.id==='fer'&&(planes[0]===this.front||planes[0]===this.lowerFront)&&m instanceof T.MeshStandardMaterial)exposedComposite(o,car.root,m,fade)
        this.copies.push(m)
      })
      this.slices.push(piece)
    }
  }
  update(f:number,values:number[]){
    const [core,lower,rear]=this.slices
    this.body.visible=f>=82
    for(const slice of this.slices)slice.visible=!this.body.visible
    if(this.body.visible)return
    core.position.copy(this.body.position)
    lower.position.fromArray(sample(tracks['cell-lower'],f,values))
    rear.position.fromArray(sample(tracks['cell-rear'],f,values))
    this.front.constant=.17+core.position.x
    this.lowerFront.constant=.17+lower.position.x
    this.back.constant=-.17-rear.position.x
    this.top.constant=-.26-core.position.y
    this.bottom.constant=.26+lower.position.y
  }
  dispose(){
    this.body.visible=true
    for(const mesh of this.slices)mesh.removeFromParent()
    for(const material of this.copies)material.dispose()
  }
}

export class IntroAssembly {
  private camera=new IntroCamera()
  private mounts:Mount[]=[]
  private shell:Shell
  private data:number[]=[]
  private stage:IntroStage
  private restore:()=>void
  private mechanicalRestore:()=>void
  private carbonRestore:()=>void
  private carbonFade={value:1}
  private stripLight=new T.RectAreaLight('#e1edff',0,3.5,.22)
  private kicker=new T.RectAreaLight('#faf5ec',0,.32,2.7)
  constructor(private s:Studio,private model:T.Group){
    const {scene,renderer,lights:{key,rim},car}=s
    const clip=renderer.localClippingEnabled
    const env=scene.environmentIntensity,rotation=scene.environmentRotation.y
    const source=key.position.clone(),accent=rim.position.clone()
    const keyPower=key.intensity,rimPower=rim.intensity
    this.restore=()=>{
      scene.environmentIntensity=env;scene.environmentRotation.y=rotation
      key.position.copy(source);rim.position.copy(accent)
      key.intensity=keyPower;rim.intensity=rimPower
      renderer.localClippingEnabled=clip
    }
    renderer.localClippingEnabled=true
    this.stage=new IntroStage(s)
    if(!ltcReady){RectAreaLightUniformsLib.init();ltcReady=true}
    scene.add(this.stripLight,this.kicker)
    this.shell=new Shell(car,this.carbonFade)
    for(const part of car.pieces){
      const curve=tracks[channel(part.key,part.side,part.axle)]
      if(curve)this.mounts.push({node:part.group,curve,rest:new T.Vector3(),enclosed:internal.includes(part.key)})
    }
    for(const node of model.children){
      // Meshopt dequantization lives on the node transform. Preserve that
      // origin, and align the four spindle tools with this car's hub centres.
      const name=node.name,rest=node.position.clone()
      if(name.startsWith('ram-')){
        const front=name.includes('front'),side=name.endsWith('-P')?1:-1
        const wheel=car.pieces.find(p=>p.key===(front?'front-wheels':'rear-wheels')&&p.side===side)
        spindleFinish(node,side)
        if(wheel)rest.add(wheel.center).sub(new T.Vector3(front?-1.699:1.701,front?.3525:.355,side*(front?.775:.736)))
      }
      if(name==='cell-core')node.traverse(o=>{
        if(o instanceof T.Mesh){o.material=o.material.clone();o.material.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),-.07),new T.Plane(new T.Vector3(0,0,-1),.415),new T.Plane(new T.Vector3(0,0,1),.415)]}
      })
      if(name==='table')node.traverse(o=>{
        if(o instanceof T.Mesh)o.material.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),.008)]
      })
      this.mounts.push({node,curve:tracks[name],rest,enclosed:name==='cell-core'||name==='v6'})
    }
    scene.add(model)
    this.carbonRestore=finishCarbon(car.pieces.map(part=>part.group),car.root,this.carbonFade)
    this.mechanicalRestore=finishMechanical([...car.pieces.filter(part=>internal.includes(part.key)||part.key==='brakes').map(part=>part.group),model])
  }

  apply(camera:T.PerspectiveCamera,p:number){
    const f=p*150,{s,data}=this
    for(const {node,curve,rest,enclosed} of this.mounts){
      node.position.fromArray(sample(curve,f,data)).add(rest)
      // Shorter staged approach, same original motion start and seating time.
      // Bring the V6/gearbox and their carriers into the first view sooner.
      if(curve===tracks.v6||curve===tracks['rail-v6'])node.position.x=rest.x+.07+(node.position.x-rest.x-.07)*lerp(.32,1,smootherstep(f,29,42))
      if(curve===tracks.gearbox||curve===tracks['rail-gearbox'])node.position.x=rest.x+(node.position.x-rest.x)*lerp(.60,1,smootherstep(f,44,55))
      if(node.name==='cell-core')node.traverse(o=>{
        if(o instanceof T.Mesh&&o.material.clippingPlanes?.length===3){
          const planes=o.material.clippingPlanes,offset=node.position.z-rest.z
          planes[0].constant=-.07-(node.position.y-rest.y)
          planes[1].constant=.415+offset;planes[2].constant=.415-offset
        }
      })
      // Far-side carriers must clear the whole field of view before
      // turning onto their straight final approach at the hub.
      const far=node.position.z-rest.z-1.25
      if(far>0)node.position.x+=Math.min(20,1.35*far*far)
      node.visible=(!enclosed||f<96)&&Math.abs(node.position.x-rest.x)<12
      if(node.userData.socketCollars){
        const lock=node.name.includes("front")?115:112
        const turn=smootherstep(f,lock-3,lock+2)*Math.PI*1.5
        for(const collar of node.userData.socketCollars as T.Mesh[]){collar.rotation.set(Math.PI/2,0,0);collar.rotateY(turn)}
      }
    }
    s.car.assemblies.introSubassemblies(f)
    this.shell.update(f,data)
    this.camera.apply(camera,f)
    const {key,rim}=s.lights
    const [x,y,z,energy]=sample(tracks.key,f,data)
    const [sx,sy,sz,glint]=sample(tracks.strip,f,data)
    const settle=smootherstep(f,108,140)
    this.carbonFade.value=1-settle
    // Long softbox reflections sweep across actual surfaces, not an overlay.
    this.stripLight.position.set(x*.75,2.25,-2.0+sz*.16)
    this.stripLight.lookAt(x*.40,.38,0)
    this.kicker.position.set(1.35+sx*.45,1.4,2.0)
    this.kicker.lookAt(.10,.38,0)
    this.stripLight.intensity=(1-settle)*3.1
    this.kicker.intensity=(1-settle)*1.45
    key.position.set(lerp(x*1.8,-5,settle),lerp(y*2,4,settle),lerp(z*2,4,settle))
    rim.position.set(lerp(1.8+sx*2,.6,settle),lerp(sy,5.8,settle),lerp(sz*2,-4.7,settle))
    // A grazing lift of the rim reveals each physical seating without a strobe.
    const contact=Math.max(...[18,42,57,68,88,112,115,128].map(mark=>Math.exp(-Math.pow((f-mark)/3.0,2))))
    this.stripLight.intensity+=(1-settle)*.75*contact
    key.intensity=lerp(energy*.0115+.24*contact,1.21,settle)
    rim.intensity=lerp(.99+glint*.019+.63*contact,1.95,settle)
    s.scene.environmentRotation.y=lerp(1.7+.006*f,2.38,settle)
    s.scene.environmentIntensity=lerp(.46+glint*.0005,.365,settle)
    this.stage.apply(x,settle)
  }
  dispose(){
    this.restore()
    this.mechanicalRestore()
    this.carbonRestore()
    this.stripLight.removeFromParent();this.kicker.removeFromParent()
    this.s.car.assemblies.introSubassemblies(150)
    this.shell.dispose()
    this.model.removeFromParent()
    this.model.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}})
    this.stage.dispose()
    for(const {group,key} of this.s.car.pieces){
      group.position.set(0,0,0);group.visible=!internal.includes(key)
    }
  }
}
