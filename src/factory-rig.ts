import * as T from 'three'
import type {Studio} from './studio'
import {RobotTools} from './robot-tools'
import {Robot} from './factory-arm'
import {assemblyShot,assemblyLightGate} from './assembly-motion.ts'

const {smootherstep,lerp}=T.MathUtils
// Matte factory surface: a real PBR floor and shadow receiver, rather than a
// live mirror that rerenders all ten moving robots in a second colour pass.
function factoryFloor(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256
  const c=canvas.getContext('2d')!,image=c.createImageData(256,256)
  let seed=1297
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const k=(y*256+x)*4,noise=(seed>>>24)/255-.5
    const d=Math.hypot((x-127.5)/127.5,(y-127.5)/127.5)
    const fade=1-smootherstep(d,.62,1)
    const shade=66+noise*7
    image.data[k]=shade;image.data[k+1]=shade+2;image.data[k+2]=shade+5;image.data[k+3]=255*fade
  }
  c.putImageData(image,0,0)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshStandardMaterial({map,roughness:.88,metalness:.06,transparent:true,depthWrite:false})
  const floor=new T.Mesh(new T.PlaneGeometry(23,18),material)
  floor.rotation.x=-Math.PI/2;floor.position.y=-.01;floor.renderOrder=-4;floor.receiveShadow=true
  return floor
}
// A single moving inspection light passes across the components. The two
// existing studio keys take turns outlining the metal as the camera travels.
export class FactoryRig {
  readonly root=new T.Group()
  private tools:RobotTools
  private arms:Robot[]
  private lights:{light:T.DirectionalLight,intensity:number,position:T.Vector3}[]
  private strip=new T.SpotLight(0xe1f2ff,0,6.2,.30,.80,2)
  private env:number
  private rotation:number
  private exposure:number
  private floor=factoryFloor()
  private shadowLight:T.DirectionalLight
  private previousShadow:boolean
  private previousCast:boolean
  private carShadow:{mesh:T.Mesh,cast:boolean,receive:boolean}[]=[]
  constructor(private studio:Studio,model:T.Group){
    const car=studio.car,kit=this.tools=new RobotTools(model)
    car.root.updateWorldMatrix(true,true)
    this.arms=[
      new Robot(car,kit,-1,0,[['battery',-.35,0],['nose',-2.05,0],['front-wing',-2.59,-.47]]),
      new Robot(car,kit,1,0,[['v6',.91,0],['engine-cover',.89,0],['rear-wing',2.26,0]]),
      new Robot(car,kit,-.72,-1,[['cockpit',-.58,.18],['halo',-.55,.18]]),
      new Robot(car,kit,.72,1,[['battery',-.25,.12],['cameras',.43,.10]])
    ]
    for(const side of [-1,1]){
      this.arms.push(
        new Robot(car,kit,-1.63,side,[['chassis',-1.077,.168],['front-suspension',-1.65,.52],['brakes',-1.65,.7,'F'],['front-wheels',0,0]]),
        new Robot(car,kit,.08,side,[['floor',.17,.69],side<0?['electric',.62,.16]:['turbo',.82,.14],['exhaust',1.4,.12],['sidepods',-.04,.62],['mirrors',-.6,.43]]),
        new Robot(car,kit,1.7,side,[['gearbox',1.47,.10],['rear-suspension',1.58,.47],['brakes',1.58,.69,'R'],['rear-wheels',0,0]])
      )
    }
    this.root.name='assembly-cell'
    this.root.add(this.floor,...this.arms.map(a=>a.root),this.strip,this.strip.target)
    this.arms.forEach(arm=>arm.root.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true}}))
    for(const mesh of car.meshes){this.carShadow.push({mesh,cast:mesh.castShadow,receive:mesh.receiveShadow});mesh.castShadow=true;mesh.receiveShadow=true}
    studio.scene.add(this.root)
    this.env=studio.scene.environmentIntensity
    this.rotation=studio.scene.environmentRotation.y
    this.exposure=studio.renderer.toneMappingExposure
    this.lights=studio.scene.children.filter((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight)
      .map(light=>({light,intensity:light.intensity,position:light.position.clone()}))
    this.shadowLight=this.lights[0].light
    this.previousCast=this.shadowLight.castShadow
    this.previousShadow=studio.renderer.shadowMap.enabled
    studio.renderer.shadowMap.enabled=true
    this.shadowLight.castShadow=true
    const shadow=this.shadowLight.shadow
    shadow.mapSize.set(1024,1024);shadow.camera.left=-4.8;shadow.camera.right=4.8;shadow.camera.top=4.8;shadow.camera.bottom=-4.8
    shadow.camera.near=.5;shadow.camera.far=15;shadow.camera.updateProjectionMatrix()
    shadow.normalBias=.025;shadow.bias=-.00022;shadow.radius=2
  }
  update(p:number){
    for(const arm of this.arms)arm.update(p)
    const reveal=smootherstep(p,.86,.995)
    const floorBlend=smootherstep(p,.945,.995)
    this.studio.floor.visible=p>.955
    this.floor.material.opacity=1-floorBlend;this.floor.visible=floorBlend<.999
    this.studio.shadow.material.opacity*=floorBlend
    const travel=smootherstep(p,.10,.79)
    const {index,local}=assemblyShot(p)
    const sweep=.5+.5*Math.sin(Math.PI*2*local-.7)
    const gate=assemblyLightGate(p)
    const focus=[-.1,-.3,.9,-1.45,.1,-1.85,-.28][index]
    const darkPaint=['rbr','mer','amr','wil','cad'].includes(this.studio.car.team.id)
    const {renderer,scene}=this.studio
    const side=index%2?-1:1
    this.strip.position.set(focus+(local-.5)*2.5,2.7-.58*local,-side*(1.42+.34*sweep))
    this.strip.target.position.set(focus+(local-.5)*1.6,.48,-.21)
    this.strip.intensity=gate*(1-reveal)*(5+7*sweep*sweep)
    renderer.toneMappingExposure=this.exposure*lerp(gate*(.90+.13*sweep),1,reveal)
    scene.environmentIntensity=this.env*lerp(gate*(.62+.12*sweep),1,reveal)
    scene.environmentRotation.y=this.rotation+(.16-.32*travel)*(1-reveal)
    this.lights.forEach(({light,intensity,position},i)=>{
      const k=i%2?1-sweep:sweep
      light.intensity=intensity*lerp(gate*(.52+(.58+(darkPaint&&i%2?.12:0))*k),1,reveal)
      light.position.copy(position)
    })
  }
  dispose(){
    this.root.removeFromParent()
    this.floor.material.map?.dispose();this.floor.material.dispose();this.floor.geometry.dispose()
    this.shadowLight.castShadow=this.previousCast
    this.studio.renderer.shadowMap.enabled=this.previousShadow
    for(const {mesh,cast,receive} of this.carShadow){mesh.castShadow=cast;mesh.receiveShadow=receive}
    this.shadowLight.shadow.dispose();this.shadowLight.shadow.map=null
    this.studio.renderer.toneMappingExposure=this.exposure
    this.studio.scene.environmentIntensity=this.env
    this.studio.scene.environmentRotation.y=this.rotation
    for(const {light,intensity,position} of this.lights){light.intensity=intensity;light.position.copy(position)}
    this.tools.dispose()
  }
}
