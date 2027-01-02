import {cockpitPrint} from './cockpit-print'
import {addWheelEnd,hubMount} from './wheel-end'
import {bodyDrop} from './stance'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import data from '../assets/assemblies.glb'
import type {Car,Part} from './car'
import {inspection,layerId,type Layer,type Inspection} from './inspection'
import {workshopOrder,smooth} from './fitting'
import {islands,linkLayer} from './links'
import {piston,outputAngle,gearsFor,valveLift,valvePhase} from './kinematics'
import {introSubparts,subpartTravel} from './intro-motion'

const anchor:Partial<Record<Part,[number,number,number]>>={
  v6:[.516,.254,0],turbo:[.986,.502,0],battery:[-.292,.191,0],
  electric:[.769,.216,.172],gearbox:[1.293,.253,0],exhaust:[1.704,.558,0]
}

// Keep native car geometry separate from the common cutaway mechanisms.
function cockpitLayer(obj:T.Mesh){
  const name=(Array.isArray(obj.material)?obj.material[0]:obj.material).name.toLowerCase().replace(/\.\d+$/,'')
  if(/harness|buckle|quick_release|cinture|^chrome$/.test(name))return 'belts'
  if(/lcd|revs|rev_lights|indicator|clearled|clared|kers|whitelight|mirror_left|plastic_interior/.test(name))return 'display'
  if(/steering|_sw|^sw_|^carbon$|^black$|labels|carbon_tile|chrome_ao/.test(name))return 'wheel'
  // A separate carbon plate carries the switch labels on these three wheels.
  if(/force_india_carbon2|sauber_carbon3|gm_cadillac_carbon1/.test(name)){
    const size=new T.Box3().setFromObject(obj).getSize(new T.Vector3())
    if(size.x<.11&&size.y>.1)return 'wheel'
  }
  return 'tub'
}

let shared:Promise<T.Group>|undefined
export class Assemblies{
  private pivots:Record<string,T.Group>={}
  private covers:T.Object3D[]=[]
  private brake=new T.Group()
  discAngle?:number
  hub!:ReturnType<typeof hubMount>
  private layers=new Map<string,{frame:T.Group,part:Part,layer:Layer,centre:T.Vector3,size:number}>()
  private kits=new Map<Part,Inspection>()
  kitFor(part?:Part){return part?this.kits.get(part):undefined}
  layerSize(part:Part,id:string){return this.layers.get(part+'_'+id)?.size}
  private addLayer(car:Car,part:Part,id:string,parent:T.Group,obj:T.Object3D){
    const key=part+'_'+id
    const layer=inspection(part,car.team.id)?.layers.find(item=>item.id===id)
    if(!layer){parent.add(obj);return}
    if(!this.layers.has(key)){
      const frame=new T.Group()
      parent.add(frame)
      this.layers.set(key,{frame,part,layer,centre:new T.Vector3(),size:0})
    }
    const frame=this.layers.get(key)!.frame
    if(part==='cockpit')frame.attach(obj)
    else frame.add(obj)
    obj.traverse(o=>{
      if(o instanceof T.Mesh){
        o.userData.layer=id
        o.material.userData.base=o.material.color.clone()
      }
    })
  }
  // The ordinary pose() resets every layer on each render; the opening can
  // temporarily dock selected real subassemblies inside their moving parent.
  introSubassemblies(f:number){
    for(const item of introSubparts){
      const frame=this.layers.get(item.part+'_'+item.id)?.frame
      if(frame)frame.position.set(item.shift[0],item.shift[1],item.shift[2]).multiplyScalar(subpartTravel(f,item.start,item.end))
    }
  }
  uncover(part:Part,ids:string[]){
    for(const id of ids){
      const layer=this.layers.get(part+'_'+id)
      if(layer)layer.frame.visible=false
    }
  }
  private suspension(car:Car,part:'front-suspension'|'rear-suspension'){
    const group=car.specimen(part)!.group,meshes:T.Mesh[]=[]
    group.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o)})
    group.updateWorldMatrix(true,true)
    for(const mesh of meshes){
      const g=mesh.geometry,index=g.index!.array,point=new T.Vector3()
      const sets=new Map<string,number[]>()
      const links=islands(index,i=>point.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld).toArray())
      for(const {lo,hi,indices,inner} of links){
        const key=linkLayer(lo,hi,part==='front-suspension',car.team.id,inner)
        if(!sets.has(key))sets.set(key,[])
        for(const i of indices)sets.get(key)!.push(i)
      }
      // Preserve the baked transform and share vertex attributes. Only the
      // index buffers and tintable materials need to be independent.
      for(const [id,indices] of sets){
        const geometry=new T.BufferGeometry()
        for(const [key,attr] of Object.entries(g.attributes))geometry.setAttribute(key,attr)
        geometry.setIndex(indices)
        geometry.boundingBox=new T.Box3()
        for(const i of indices)geometry.boundingBox.expandByPoint(point.fromBufferAttribute(g.attributes.position,i))
        const material=(mesh.material as T.MeshStandardMaterial).clone()
        material.userData.emission=material.emissive.clone()
        const segment=new T.Mesh(geometry,material)
        segment.applyMatrix4(mesh.matrixWorld)
        this.addLayer(car,part,id,group,segment)
      }
      mesh.removeFromParent()
    }
  }
  steering=0
  private column=new T.Vector3()
  private rim=new T.Vector3()
  get handwheel(){
    const frame=this.layers.get('cockpit_wheel')?.frame
    if(frame)return {frame,centre:this.column,size:this.rim}
  }
  get steeringHub(){
    return this.layers.get('cockpit_wheel')?.frame.localToWorld(this.column.clone())
  }
  private screen?:T.Box3
  get dash(){
    const frame=this.layers.get('cockpit_display')?.frame
    if(frame&&this.screen)return {frame,bounds:this.screen}
  }
  private mirrorCooling=new Map<string,T.Group>()
  private counts:number[]=[]
  private last=-1
  async build(car:Car){
    shared??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer,'').then(g=>g.scene)
    const source=await shared
    const kit=new T.Group()
    const gears=new Map<string,T.Object3D>()
    this.counts=gearsFor(car.team.id)
    for(const obj of source.children){
      const [part,,variant]=obj.name.split('_')
      if(variant&&part==='gearbox'){gears.set(obj.name,obj);continue}
      if(!variant||variant===car.team.id)kit.add(obj.clone())
    }
    cockpitPrint(car)
    const cockpit=car.specimen('cockpit')!.group
    const pieces:T.Mesh[]=[]
    cockpit.traverse(o=>{if(o instanceof T.Mesh)pieces.push(o)})
    for(const obj of pieces){
      const layer=cockpitLayer(obj)
      this.addLayer(car,'cockpit',layer,cockpit,obj)
      const mat=Array.isArray(obj.material)?obj.material[0]:obj.material
      if(layer==='display'&&/lcd|mirror_left/i.test(mat.name)){
        const bounds=new T.Box3().setFromObject(obj,true)
        const size=bounds.getSize(new T.Vector3())
        // Use the actual LCD plane. Ignore flat LED strips and button LEDs.
        if(size.x<.012&&size.y>.04&&size.z>.075&&size.z<.115)this.screen=bounds
      }
    }
    this.suspension(car,'front-suspension')
    this.suspension(car,'rear-suspension')
    const brake=car.specimen('brakes')!.group
    this.covers=[...brake.children]
    this.hub=hubMount(car.specimen('front-wheels')!.group,brake)
    this.brake.position.copy(this.hub.centre);brake.add(this.brake)
    const lamp=car.specimen('rain-light')!.group
    const bounds=new T.Box3().setFromObject(lamp)
    for(const shell of [...lamp.children])this.addLayer(car,'rain-light','shell',lamp,shell)
    const lampPosition=bounds.getCenter(new T.Vector3())
    lampPosition.x=bounds.max.x+.002
    const missingPipe=!car.specimen('exhaust')
    const roots=new Map<Part,T.Group>()
    roots.set('cockpit',cockpit)
    const chassis=car.specimen('chassis')!.group
    for(const shell of [...chassis.children])this.addLayer(car,'chassis','shell',chassis,shell)
    roots.set('chassis',chassis)
    // Opposite-side radiator is a mirrored visual teaching proxy. The
    // raised shell / cutaway still preserves each donor's own bodywork.
    const opposite=car.pieces.find(p=>p.key==='sidepods'&&p.side<0)?.group
    const mirror=new T.Group();mirror.scale.z=-1;opposite?.add(mirror)
    roots.set('front-suspension',car.specimen('front-suspension')!.group)
    for(const key of ['sidepods','engine-cover'] as const){
      const parent=car.specimen(key)!.group
      for(const shell of [...parent.children])this.addLayer(car,key,'shell',parent,shell)
      roots.set(key,parent)
    }
    for(const node of [...kit.children]){
      const key=node.name.split('_')[0] as Part
      if(key==='exhaust'&&!missingPipe)continue
      let root=roots.get(key)
      if(!root){
        root=new T.Group()
        if(key==='brakes')this.brake.add(root)
        else if(key==='rain-light'){
          lamp.add(root);root.position.copy(lampPosition)
        }else{
          car.group(key,key==='electric'?1:0).add(root)
          root.position.set(...anchor[key]!)
        }
        roots.set(key,root)
      }
      const pivot=new T.Group()
      if(node.name==='gearbox_drive'||node.name.startsWith('gearbox_gear')){
        const driven=node.name!=='gearbox_drive'
        for(const [i,n] of this.counts.entries()){
          if(driven&&node.name!=='gearbox_gear'+i)continue
          const wheel=gears.get('gearbox_'+(driven?'driven':'drive')+'_'+n)!.clone()
          // Preserve the GLB's dequantisation transform inside the carrier.
          const carrier=new T.Group()
          carrier.position.x=-.20475+i*.0585
          carrier.add(wheel)
          pivot.add(carrier)
        }
      }
      // Cooling ducts and the inboard suspension use the donor frame.
      if(key==='front-suspension'||key==='sidepods'||key==='engine-cover')pivot.position.y-=bodyDrop(car.team.id)
      pivot.add(node)
      pivot.traverse(o=>{
        if(o instanceof T.Mesh){
          o.geometry.userData.shared=true
          o.material=o.material.clone()
          o.material.userData.emission=o.material.emissive.clone()
        }
      })
      if(node.name==='brakes_hub')addWheelEnd(pivot,this.hub)
      this.addLayer(car,key,layerId(node.name),root,pivot)
      if(key==='sidepods'&&opposite&&['duct','core','lines'].includes(layerId(node.name))){
        const id=layerId(node.name),frame=new T.Group()
        const copy=pivot.clone(true)
        copy.traverse(o=>{
          if(o instanceof T.Mesh){
            const mat=o.material=o.material.clone()
            mat.userData.base=mat.color.clone();mat.userData.emission=mat.emissive.clone()
          }
        })
        frame.add(copy);mirror.add(frame);this.mirrorCooling.set(id,frame)
      }
      this.pivots[node.name]=pivot
    }
    this.pose(0)
    const centres=new Map<Part,T.Vector3>()
    for(const info of this.layers.values()){
      const {frame,part,centre}=info
      if(!centres.has(part))centres.set(part,new T.Box3().setFromObject(car.specimen(part)!.group).getCenter(new T.Vector3()))
      const bounds=new T.Box3().setFromObject(frame)
      if(part==='cockpit'&&info.layer.id==='wheel'){
        bounds.getCenter(this.column)
        bounds.getSize(this.rim)
      }
      info.size=bounds.getSize(new T.Vector3()).length()
      centre.copy(centres.get(part)!).sub(bounds.getCenter(new T.Vector3()))
    }
    // Only advertise entries backed by actual geometry in this loaded car.
    // Cache once; frameCamera can query the kit on every frame.
    for(const part of new Set(car.pieces.map(p=>p.key))){
      const kit=inspection(part,car.team.id)
      if(!kit)continue
      const layers=kit.layers.filter(l=>(this.layerSize(part,l.id)??0)>0)
      if(layers.length)this.kits.set(part,{...kit,layers})
    }
  }
  private syncCooling(){
    for(const [id,other] of this.mirrorCooling){
      const frame=this.layers.get('sidepods_'+id)!.frame
      other.position.copy(frame.position);other.visible=frame.visible
    }
  }
  // When a package is built on the stand, use real inspection pieces. Each
  // subassembly seats continuously before the normal module follows its
  // original clearance route. At the completed joint the translation is zero.
  workshop(active:readonly Part[],installed:Set<Part>,phase:number,closure:number,fit:number){
    // Display the fitted carbon-disc, pad, piston and hub geometry until
    // the actual wheel closes around it; the normal duct cover then remains.
    if(active.includes('brakes')&&fit<.90){
      this.brake.visible=true
      for(const cover of this.covers)cover.visible=false
    }
    for(const {part,layer,frame} of this.layers.values()){
      if(part==='chassis'&&layer.id!=='shell')frame.visible=closure<.98
      if(!active.includes(part))continue
      const ids=workshopOrder[part]?.filter(id=>this.layers.has(part+'_'+id))
      if(ids&&phase<1){
        const i=ids.indexOf(layer.id)
        if(i>=0){
          const end=(i+1)/ids.length
          const t=smooth((phase-end+.42)/.42)
          frame.position.set(...layer.shift).multiplyScalar((1-t)*.78)
        }
      }
      if((part==='sidepods'||part==='engine-cover')&&layer.id!=='shell')frame.visible=closure<.98
      if(part==='front-suspension'&&['rocker','damper','rack'].includes(layer.id))frame.visible=closure<.98
    }
    if(installed.has('front-suspension')&&closure<.98){
      for(const id of ['rocker','damper','rack']){
        const frame=this.layers.get('front-suspension_'+id)?.frame
        if(frame)frame.visible=true
      }
    }
    this.syncCooling()
  }
  pose(theta:number,solo?:Part,split=0,only?:string,expose=0,reveal=false){
    for(const {frame,part,layer,centre} of this.layers.values()){
      const inspect=part===solo
      // In solo views carry the fitted insert with its housing. An exploded
      // view still separates it and the insert can be inspected on its own.
      const companion=(part==='cockpit'&&only==='wheel'&&layer.id==='display')||
        (part==='engine-cover'&&only==='inlet'&&layer.id==='divider')
      const flowPath=(part==='sidepods'||part==='engine-cover')&&layer.id!=='shell'
      const inboard=part==='front-suspension'&&['rocker','damper','rack'].includes(layer.id)
      // The outer part controls visibility of the entire power unit. Do not
      // hide its cylinder banks when it is revealed by separation or X-ray.
      const hiddenMount=part==='chassis'&&layer.id!=='shell'
      frame.visible=inspect?(!only||layer.id===only||companion):
        !(inboard||flowPath||hiddenMount)||expose>.025||reveal
      if(inspect&&companion)frame.position.copy(this.layers.get(part+'_'+only)!.centre)
      else if(inspect&&only)frame.position.copy(centre)
      else if(!inspect&&flowPath){
        // Keep the inferred plumbing near its installed position as the skin lifts.
        if(part==='engine-cover')frame.position.set(-.32,-.93,0)
        else frame.position.set(-.09,-.24,-.69)
        frame.position.multiplyScalar(expose)
      }else frame.position.set(...layer.shift).multiplyScalar(inspect?split:0)
    }
    this.syncCooling()
    // Rotate the whole control unit about its own column, including the LCD.
    for(const id of ['cockpit_wheel','cockpit_display']){
      const frame=this.layers.get(id)?.frame
      if(!frame||(!this.steering&&!frame.rotation.x))continue
      frame.rotation.x=this.steering
      frame.position.add(this.column).sub(this.column.clone().applyQuaternion(frame.quaternion))
    }
    const showDisc=solo==='brakes'
    this.brake.visible=showDisc
    for(const o of this.covers)o.visible=!showDisc
    this.pivots.brakes_disc.rotation.z=this.pivots.brakes_hub.rotation.z=this.discAngle??theta
    if(theta===this.last)return
    this.last=theta
    const pivots=this.pivots
    pivots.v6_crank.rotation.x=theta
    for(let i=0;i<6;i++){
      const {x,y,z,bank,pinY,pinZ,tilt}=piston(i,theta)
      const head=pivots['v6_piston'+i],rod=pivots['v6_rod'+i]
      head.position.set(x,y,z);head.rotation.x=bank
      rod.position.set(x,pinY,pinZ);rod.rotation.x=tilt
      for(const j of [0,1]){
        const lift=valveLift(valvePhase(i,j===0,theta))
        pivots['v6_valve'+i+j].position.set(0,-Math.cos(bank)*lift,-Math.sin(bank)*lift)
        if(i<2){
          const cam=pivots['v6_cam'+i+j],d=j?.017:-.017
          cam.position.set(0,(.26-d)*Math.SQRT1_2,(2*i-1)*(.26+d)*Math.SQRT1_2)
          cam.rotation.x=theta/2
        }
      }
    }
    pivots.turbo_rotor.rotation.x=theta*3
    pivots.electric_rotor.rotation.x=theta*2
    pivots.gearbox_drive.position.z=.07;pivots.gearbox_drive.rotation.x=theta
    pivots.gearbox_driven.position.z=-.07;pivots.gearbox_driven.rotation.x=outputAngle(0,theta,this.counts)
    this.counts.forEach((_,i)=>{
      const gear=pivots['gearbox_gear'+i]
      gear.position.z=-.07;gear.rotation.x=outputAngle(i,theta,this.counts)
    })
  }
}
