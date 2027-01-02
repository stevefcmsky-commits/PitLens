import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type {Group} from 'three'
import models from '../assets/field.glb'
import {GridRace,type Traffic} from './grid-race'
import {gridModel,rollGrid,type GridModel} from './grid-visual'
import {Bench} from './bench'
import type {Course} from './course'
import type {Level} from './race-line'
import type {Identity,PerformanceMode} from './race-roster'
import type {Studio} from './studio'
import {validatePack,packState,interpolatePack,type PackState} from './pack-state'
let field:Promise<Group>|undefined
export class OnlineField{
  readonly solver:GridRace
  private cars:GridModel[]=[]
  private disposed=false
  private previous:PackState[]=[]
  states:PackState[]=[]
  private latest=0
  ready=false
  constructor(private s:Studio,course:Course,host:Identity,guest:Identity,count:number,level:Level,laps:number,performance:PerformanceMode){
    const a=new Bench(host.id);a.dynamics.path.course=course
    this.solver=new GridRace(a,new Bench(guest.id),level,host.id,1,{number:host.number,second:guest,count,laps,performance})
    this.states=this.previous=this.solver.drivers.map(packState)
    field??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(models.buffer,'').then(g=>g.scene)
    field.then(template=>{
      if(this.disposed)return
      for(const d of this.solver.drivers){
        const root=template.getObjectByName(d.id)!.clone() as Group
        const shadow=s.shadow.clone();shadow.position.set(0,-.005,0);root.add(shadow)
        this.cars.push(gridModel(root,d.id,d.number));s.scene.add(root)
      }
      this.ready=true;this.s.changed=true
    }).catch(()=>{field=undefined})
  }
  step(dt:number,elapsed:number,humans:Traffic[],water:number,snow=0,snowfall=0){
    this.solver.player.dynamics.water=water;this.solver.player.dynamics.snow=snow;this.solver.player.dynamics.snowfall=snowfall;this.solver.sharedStep(dt,elapsed,humans)
    this.previous=this.states=this.solver.drivers.map(packState)
  }
  receive(raw:unknown,now:number){
    const data=validatePack(raw,this.states.length,this.solver.line.course.lap,this.solver.laps)
    if(!data)return false
    if(data.some((d,i)=>this.states[i].finish!==null&&d.finish!==this.states[i].finish))return false
    this.previous=this.states.map((v,i)=>interpolatePack(this.previous[i],v,(now-this.latest)/100))
    this.states=data;this.latest=now;return true
  }
  place(x:number,z:number,now:number,guest:boolean){
    for(const [i,m] of this.cars.entries()){
      const d=guest?interpolatePack(this.previous[i],this.states[i],(now-this.latest)/100):this.states[i]
      m.root.position.set(d.x-x,0,d.z-z);m.root.rotation.y=d.heading;m.root.visible=m.root.position.lengthSq()<320**2
      if(m.root.visible)rollGrid(m,d)
    }
    this.s.changed=true
  }
  dispose(){this.disposed=true;for(const m of this.cars){m.racer?.dispose();m.root.removeFromParent()};this.cars=[]}
}
