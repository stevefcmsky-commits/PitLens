import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import fixtures from '../assets/intro/fixtures.glb'
import type {Studio} from './studio'
import {IntroStage} from './intro-stage'
import {internal,type Car} from './car'
import {channel,IntroCamera,tracks,sample,type Track} from './intro-motion'

const {lerp,smootherstep}=T.MathUtils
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
  constructor(car:Car){
    this.body=car.specimen('chassis')!.group
    for(const planes of [[this.front,this.top],[this.lowerFront,this.bottom],[this.back]]){
      const piece=this.body.clone()
      piece.traverse(o=>{
        if(!(o instanceof T.Mesh))return
        const m=o.material=o.material.clone()
        m.clippingPlanes=planes;m.clipShadows=true
        this.copies.push(m)
      })
      car.root.add(piece);this.slices.push(piece)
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
    this.shell=new Shell(car)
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
        if(wheel)rest.add(wheel.center).sub(new T.Vector3(front?-1.699:1.701,front?.3525:.355,side*(front?.775:.736)))
      }
      if(name==='table')node.traverse(o=>{
        if(o instanceof T.Mesh)o.material.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),.008)]
      })
      this.mounts.push({node,curve:tracks[name],rest,enclosed:name==='cell-core'||name==='v6'})
    }
    scene.add(model)
  }

  apply(camera:T.PerspectiveCamera,p:number){
    const f=p*150,{s,data}=this
    for(const {node,curve,rest,enclosed} of this.mounts){
      node.position.fromArray(sample(curve,f,data)).add(rest)
      // Far-side carriers must clear the whole field of view before
      // turning onto their straight final approach at the hub.
      const far=node.position.z-rest.z-1.25
      if(far>0)node.position.x+=Math.min(20,1.35*far*far)
      node.visible=(!enclosed||f<96)&&Math.abs(node.position.x-rest.x)<12
    }
    this.shell.update(f,data)
    this.camera.apply(camera,f)
    const {key,rim}=s.lights
    const [x,y,z,energy]=sample(tracks.key,f,data)
    const [sx,sy,sz,glint]=sample(tracks.strip,f,data)
    const settle=smootherstep(f,108,140)
    key.position.set(lerp(x*1.8,-5,settle),lerp(y*2,4,settle),lerp(z*2,4,settle))
    rim.position.set(lerp(1.8+sx*2,.6,settle),lerp(sy,5.8,settle),lerp(sz*2,-4.7,settle))
    key.intensity=lerp(energy*.017,1.21,settle)
    rim.intensity=lerp(1.1+glint*.025,1.95,settle)
    s.scene.environmentRotation.y=lerp(1.7+.006*f,2.38,settle)
    s.scene.environmentIntensity=lerp(.38+glint*.00075,.365,settle)
    this.stage.apply(x,settle)
  }
  dispose(){
    this.restore()
    this.shell.dispose()
    this.model.removeFromParent()
    this.model.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}})
    this.stage.dispose()
    for(const {group,key} of this.s.car.pieces){
      group.position.set(0,0,0);group.visible=!internal.includes(key)
    }
  }
}
