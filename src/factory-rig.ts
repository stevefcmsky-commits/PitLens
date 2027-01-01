import * as T from 'three'
import type {Studio} from './studio'
import {RobotTools} from './robot-tools'
import {Robot} from './factory-arm'
import {assemblyShot,assemblyLightGate} from './assembly-motion.ts'

const {smootherstep,lerp}=T.MathUtils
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
    this.root.add(...this.arms.map(a=>a.root),this.strip,this.strip.target)
    studio.scene.add(this.root)
    this.env=studio.scene.environmentIntensity
    this.rotation=studio.scene.environmentRotation.y
    this.exposure=studio.renderer.toneMappingExposure
    this.lights=studio.scene.children.filter((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight)
      .map(light=>({light,intensity:light.intensity,position:light.position.clone()}))
  }
  update(p:number){
    for(const arm of this.arms)arm.update(p)
    const reveal=smootherstep(p,.80,.995)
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
    this.strip.intensity=gate*(1-reveal)*(12+12*sweep*sweep)
    renderer.toneMappingExposure=this.exposure*lerp(gate*(.86+.25*sweep),1,reveal)
    scene.environmentIntensity=this.env*lerp(gate*(.48+.26*sweep),1,reveal)
    scene.environmentRotation.y=this.rotation+(.65-1.3*travel)*(1-reveal)
    this.lights.forEach(({light,intensity,position},i)=>{
      const k=i%2?1-sweep:sweep
      light.intensity=intensity*lerp(gate*(.28+(1.04+(darkPaint&&i%2?.16:0))*k),1,reveal)
      light.position.set(position.x+(i%2?-1:1)*(travel*6-3)*(1-reveal),position.y+.7*(1-reveal),position.z)
    })
  }
  dispose(){
    this.root.removeFromParent()
    this.studio.renderer.toneMappingExposure=this.exposure
    this.studio.scene.environmentIntensity=this.env
    this.studio.scene.environmentRotation.y=this.rotation
    for(const {light,intensity,position} of this.lights){light.intensity=intensity;light.position.copy(position)}
    this.tools.dispose()
  }
}
