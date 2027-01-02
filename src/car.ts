import {wheelFrame} from './wheel-frame'
import {finishRubber} from './rubber-finish'
import {fitTyres} from './pit-model'
import type {Compound} from './service'
import {roadAngle,lock} from './bench'
import {bodyDrop} from './stance'
import * as T from 'three'
import {gunzipSync} from 'three/examples/jsm/libs/fflate.module.js'
import {unpackGrid,type Grid} from './grid'
import {decodeFields,fieldBytes,type Solutions} from './flow-data'
import {ExhaustWing} from './ftm'
import {DriverDecals} from './numbers'
import {attachRacer,racerMount,type RacerFigure} from './racer-model'
import {Assemblies} from './assemblies'
import {flapAngle,wing} from './wing'
import {rearLink} from './rear-link'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {type Team} from './teams'

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
export const offsets={
  'front-wing':v(-1.04,.12,0), 'front-plates':v(-1.04,.12,.42),nose:v(-.27,.76,0),
  'front-suspension':v(-.16,.08,.23), 'front-wheels':v(-.14,.1,.96),
  'brakes':v(0,.12,.53), 'chassis':v(0,.38,0), 'cockpit':v(-.16,.96,0), 'halo':v(-.22,1.47,0),
  'mirrors':v(-.12,.72,.46),'sidepods':v(.12,.32,.87), 'floor':v(0,-.46,0),
    'boards':v(-.23,-.22,.58), 'engine-cover':v(.37,1.43,0),'cameras':v(.34,1.78,0),
    'v6':v(.21,.76,0),'turbo':v(.64,.7,0),'electric':v(.21,.19,.46),
  'battery':v(0,-.085,0), 'gearbox':v(.72,.08,0),
  'rear-suspension':v(.32,.35,.28),'rear-wheels':v(.37,.14,.98),
  'rear-wing':v(1.12,.67,0), 'rear-plates':v(1.12,.67,.41),
  'exhaust':v(1.06,.08,0),'rain-light':v(1.48,0,0),ftm:v(1.38,.46,0)
}
export type Part=keyof typeof offsets
export const parts=Object.keys(offsets) as Part[]
export const partsFor=(team:Team)=>team.id==='fer'?parts:parts.filter(p=>p!=='ftm')
export const internal:Part[]=['v6','turbo','electric','battery','gearbox']
type PartMesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
type Pieces={group:T.Group, side:number, axle:string, key:Part, center:T.Vector3, size:T.Vector3, distance:number}

// Local HTML cannot fetch sibling binary files. Each model is a separate
// lazy-loaded data script so the offline viewer does not need a server.
type ModelWindow=Window & {pitlensCars?:Record<string,string>}
async function load(id:string,signal?:AbortSignal){
  const bank=(window as ModelWindow).pitlensCars??={}
  const embedded=document.getElementById('model-'+id)
  const script=document.createElement('script')
  script.src="cars/"+id+".js"+(id==="mcl"?"?v=hwing-20270103":"")
  try{
    if(!embedded&&!bank[id])await new Promise<void>((resolve,reject)=>{
      script.onload=()=>resolve();script.onerror=()=>reject(Error('cars/'+id+'.js'))
      document.head.append(script)
    })
    // Skip heavy geometry and wind-field work for a superseded choice.
    signal?.throwIfAborted()
    const [base64,flow]=(embedded?.textContent||bank[id]).split('.')
    const b64=(Uint8Array as unknown as {fromBase64?:(s:string)=>Uint8Array<ArrayBuffer>}).fromBase64
    const decode=(s:string)=>b64?b64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0))
    const model=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(decode(base64).buffer,'')
    // The offline bake tool loads geometry alone when regenerating the fields.
    const bytes=flow?gunzipSync(decode(flow)):undefined
    const fields=bytes?decodeFields(bytes.subarray(0,fieldBytes)):undefined
    const grid=bytes&&bytes.length>fieldBytes?unpackGrid(bytes.subarray(fieldBytes)):undefined
    return {source:(await model).scene,fields,grid}
  }finally{
    delete bank[id]
    script.remove()
  }
}

export class Car {
  tail?:ExhaustWing
  fields?:Solutions
  grid?:Grid
  root=new T.Group()
  readonly dimensions=new T.Vector3()
  pieces:Pieces[]=[]
  meshes:PartMesh[]=[]
  flaps:{pivot:T.Group,rear:boolean}[]=[]
  compound?:Compound
  private restoreTyres?:()=>void
  fit(compound:Compound){
    this.restoreTyres?.()
    this.compound=compound
    this.restoreTyres=fitTyres(this,compound)
  }
  racer?:RacerFigure
  showRacer(visible:boolean){
    if(visible&&!this.racer){
      const mount=racerMount(this.team.id),dash=this.assemblies.dash!,halo=this.specimen('halo')!
      const d=dash.bounds.getCenter(new T.Vector3())
      mount.eye.set(d.x+.307,Math.max(d.y+.126,Math.min(d.y+.138,halo.center.y+halo.size.y/2-.106)),0)
      const wheel=this.assemblies.handwheel
      if(wheel&&wheel.size.x<.32&&wheel.size.z<.45)mount.pivot.copy(wheel.centre)
      mount.staticWheel=false
      this.racer=attachRacer(this.specimen('cockpit')!.group,this.team.id,this.numbers.number,mount)
    }
    if(this.racer)this.racer.root.visible=visible
  }
  clearRacer(){this.racer?.dispose();this.racer=undefined}
  afterPose?:()=>void
  readonly wheels:{pivot:T.Group,spin:T.Group,radius:number,brake?:T.Group}[]=[]
  steer(command:number){
    command=Math.max(-1,Math.min(1,command))
    const base=this.specimen('rear-wheels')!.center.x-this.specimen('front-wheels')!.center.x
    for(const {pivot,brake} of this.wheels){
      const {x,z}=pivot.position
      if(x>=0)continue
      pivot.rotation.y=roadAngle(command,Math.sign(z),base,Math.abs(z)*2)
      if(brake)brake.rotation.y=pivot.rotation.y
    }
    this.assemblies.steering=-command*lock
    this.racer?.steer(command)
  }
  get frontRadius(){return this.wheels.find(w=>w.pivot.position.x<0)?.radius??.355}
  roll(travel:number){
    for(const w of this.wheels)w.spin.rotation.z=(travel/w.radius)%(2*Math.PI)
  }
  flip=true
  private updateLink?:(flip:boolean,turn:number)=>void
  private rearBase:T.Object3D[]=[]
  private mclConventionalLink:T.Mesh[]=[]
  readonly numbers=new DriverDecals()
  readonly assemblies=new Assemblies()
  team:Team
  constructor(team:Team){this.team=team}
  specimen(key:Part){
    return this.pieces.find(p=>p.key===key&&p.side>=0&&p.axle!=='R')??this.pieces.find(p=>p.key===key)
  }
  group(key:Part,side=0,axle=''){
    const old=this.pieces.find(p=>p.key===key&&p.side===side&&p.axle===axle)
    if(old)return old.group
    const group=new T.Group()
    group.name=key;group.userData.part=key
    this.root.add(group)
    this.pieces.push({key,group,side,axle,center:new T.Vector3(),size:new T.Vector3(),distance:0})
    return group
  }
  async init(onModel?:()=>void,signal?:AbortSignal){
    const {source,fields,grid}=await load(this.team.id,signal)
    onModel?.()
    this.fields=fields
    this.grid=grid
    for(const obj of [...source.children]){
      const [id,suffix]=obj.name.split('_'),key=id as Part
      const parent=this.group(key,suffix?.startsWith('L')?1:suffix?.startsWith('R')?-1:0,suffix?.slice(1))
      if(suffix==='F'){
        const rear=key==='rear-wing'
        const pivot=new T.Group()
        const mount=wing(this.team.id)
        // Use each moving assembly's own extent as the hinge estimate.
        const bounds=new T.Box3().setFromObject(obj)
        const axis=bounds.min.clone().lerp(bounds.max,rear?.28:.31)
        if(rear&&this.team.id==='alp'){
          // The A526 actuator pushes the trailing edge down. Keep the
          // hinge at the inboard leading edge of the moving element.
          pivot.position.set(2.131,.763,0)
        }else pivot.position.copy(rear&&mount?v(mount.x,mount.y-bodyDrop(this.team.id),0):v(axis.x,axis.y,0))
        if(rear&&this.team.id==='mcl')this.splitMclLink(obj)
        obj.position.sub(pivot.position)
        pivot.add(obj);parent.add(pivot)
        this.flaps.push({pivot,rear})
      }else parent.add(obj)
      if(suffix==='B')this.rearBase.push(obj)
      // The delivered McLaren mesh combines lower brace/pylon surfaces with
      // the fixed upper plane. Hide those lower pieces in the isolated upper
      // wing inspection, like the existing Ferrari/Red Bull base groups.
      if(key==='rear-wing'&&!suffix&&this.team.id==='mcl')this.rearBase.push(...this.splitMclBase(obj))
      obj.traverse(o=>{
        if(!(o instanceof T.Mesh))return
        const mat=o.material=o.material.clone() as T.MeshStandardMaterial
        if(mat.map)mat.map.anisotropy=8
        this.numbers.register(mat)
        if(mat.alphaTest>0){
          mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-1;mat.alphaToCoverage=true
        }
        // The serrated deflector uses a glass material, including numbered
        // GLTF variants. It must not read as an opaque panel in front of the driver.
        if(key==='cockpit'&&/^glass(?:\.\d+)?$/i.test(mat.name)){
          mat.transparent=true
          mat.userData.deflector=true
          mat.roughness=.22
          mat.metalness=0
        }
        mat.userData.glass=mat.transparent
        if(key==='front-wheels'||key==='rear-wheels')finishRubber(o as PartMesh)
        mat.userData.emission=mat.emissive.clone()
      })
    }
    const rotor=this.flaps.find(f=>f.rear)?.pivot
    if(rotor&&(this.team.id==='fer'||this.team.id==='rbr'||this.team.id==='mcl')){
      this.updateLink=rearLink(this.team.id,this.group('rear-wing'),rotor)
    }
    if(this.team.id==='fer'){
      this.tail=new ExhaustWing()
      this.tail.group.position.y-=bodyDrop(this.team.id)
      this.group('ftm').add(this.tail.group)
    }
    await this.assemblies.build(this)
    for(const p of this.pieces){
      const b=new T.Box3().setFromObject(p.group)
      b.getCenter(p.center);p.distance=b.getSize(p.size).length()
      if(p.key==='front-wheels'||p.key==='rear-wheels'){
        const radius=p.size.y*.5
        const pivot=new T.Group(),spin=new T.Group(),carrier=new T.Group(),local=new T.Group()
        pivot.position.copy(p.center)
        spin.name='axle-spin'
        // Fit once, in model coordinates. Keep the fixed camber outside the
        // rotating group, and undo it inside so the parked pose is unchanged.
        const points:[number,number,number][]=[]
        const point=new T.Vector3()
        p.group.traverse(mesh=>{
          if(!(mesh instanceof T.Mesh))return
          const attr=mesh.geometry.getAttribute('position')
          for(let i=0;i<attr.count;i++){
            point.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld).sub(p.center)
            points.push([point.x,point.y,point.z])
          }
        })
        const {axis,slope,scale}=wheelFrame(points,radius)
        carrier.matrixAutoUpdate=local.matrixAutoUpdate=false
        local.matrix.set(1,0,0,0, 0,1/scale,-axis/scale,0, 0,-slope,1,0, 0,0,0,1)
        carrier.matrix.copy(local.matrix).invert()
        for(const obj of [...p.group.children]){
          obj.position.sub(p.center)
          local.add(obj)
        }
        spin.add(local);carrier.add(spin);pivot.add(carrier);p.group.add(pivot)
        this.wheels.push({pivot,spin,radius})
      }
      p.group.traverse(o=>{
        if(o instanceof T.Mesh){o.userData.part=p.key;this.meshes.push(o as PartMesh)}
      })
    }
    // A caliper follows steering but stays fixed about the spin axis.
    for(const wheel of this.wheels){
      const hub=wheel.pivot.position
      if(hub.x>=0)continue
      const brake=this.pieces.find(p=>p.key==='brakes'&&p.side===Math.sign(hub.z)&&p.axle==='F')
      if(!brake)continue
      const carrier=new T.Group()
      carrier.position.copy(hub)
      for(const child of [...brake.group.children]){
        child.position.sub(hub)
        carrier.add(child)
      }
      brake.group.add(carrier)
      wheel.brake=carrier
    }
    this.pose(0,0)
    new T.Box3().setFromObject(this.root).getSize(this.dimensions)
    return this
  }
  // Partition display-only hardware by the referenced triangle vertices,
  // keeping all original triangles, UVs and materials for the full car.
  private partitionMclGeometry(obj:T.Object3D,choose:(m:T.Mesh,points:T.Vector3[])=>boolean,name:string){
    obj.updateMatrixWorld(true)
    const extra:{parent:T.Object3D,mesh:T.Mesh}[]=[]
    const selected:T.Mesh[]=[]
    obj.traverse(m=>{
      if(!(m instanceof T.Mesh)||!m.geometry.index)return
      const g=m.geometry as T.BufferGeometry,idx=g.index!.array,pos=g.getAttribute('position')
      const points=Array.from({length:pos.count},(_,j)=>new T.Vector3().fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld))
      const keep:number[]=[],part:number[]=[]
      for(let i=0;i<idx.length;i+=3){
        const tri=[idx[i],idx[i+1],idx[i+2]]
        ;(choose(m,tri.map(j=>points[j]))?part:keep).push(...tri)
      }
      if(!part.length)return
      if(!keep.length){selected.push(m);return}
      if(!m.parent)return
      const subset=(indices:number[])=>{
        const piece=g.clone()
        piece.setIndex(indices)
        const box=new T.Box3()
        for(const j of indices)box.expandByPoint(new T.Vector3().fromBufferAttribute(pos,j))
        piece.boundingBox=box;piece.boundingSphere=box.getBoundingSphere(new T.Sphere())
        return piece
      }
      const link=m.clone(false);link.geometry=subset(part);link.name=name
      m.geometry=subset(keep)
      extra.push({parent:m.parent,mesh:link});selected.push(link)
    })
    for(const {parent,mesh} of extra)parent.add(mesh)
    return selected
  }
  // Existing narrow conventional rod is used only for the standard demo.
  private splitMclLink(obj:T.Object3D){
    this.mclConventionalLink.push(...this.partitionMclGeometry(obj,(m,points)=>
      String((m.material as T.Material).name).includes('mclaren_detail')&&
      points.every(pt=>Math.abs(pt.z)<.026&&pt.x<2.147),'mcl-standard-adjuster'))
  }
  private splitMclBase(obj:T.Object3D){
    return this.partitionMclGeometry(obj,(_m,points)=>points.some(pt=>pt.y<.75),'mcl-lower-wing-base')
  }
  pose(explode:number,aero:number,selected?:Part,isolated=false,ghost=false,theta=0,compare=false,split=0,layer='',only=false){
    this.assemblies.pose(theta,isolated?selected:undefined,split,only?layer:undefined,isolated?0:explode,ghost)
    const angle=flapAngle(this.team.id,aero,this.flip)
    for(const {pivot,rear} of this.flaps)pivot.rotation.z=rear?angle:-.15*aero
    this.updateLink?.(this.flip,angle)
    for(const link of this.mclConventionalLink)link.visible=!this.flip
    const wingAssembly=compare&&isolated&&selected==='rear-wing'
    for(const o of this.rearBase)o.visible=wingAssembly||!(isolated&&selected==='rear-wing')
    const specimen=isolated&&selected?this.specimen(selected):undefined
    for(const {group,key,side} of this.pieces){
      const o=offsets[key]
      group.position.set(o.x,o.y,o.z*side).multiplyScalar(explode)
      if(wingAssembly&&key==='rear-plates')group.position.z=0
      const reveal=explode>.025||ghost||selected===key
      group.visible=isolated?specimen?.group===group||wingAssembly&&key==='rear-plates':!internal.includes(key)||reveal
    }
    const tint=new T.Color(this.team.accent)
    for(const m of this.meshes){
      const key=m.userData.part as Part
      const fade=(ghost&&!internal.includes(key)&&key!==selected)||(selected&&selected!=='ftm'&&key!==selected&&!isolated)
      const mat=m.material
      if(m.userData.layer){
        mat.color.copy(mat.userData.base)
        if(isolated&&layer&&!only&&m.userData.layer!==layer)mat.color.multiplyScalar(.23)
      }
      // At seat distance several translucent Halo surfaces can stack over the wheel.
      const opacity=selected==='cockpit'&&key==='halo'?.035:ghost?.11:.155
      mat.transparent=!!fade||!!mat.userData.glass;mat.opacity=fade?opacity:mat.userData.deflector?.24:1;mat.depthWrite=!fade&&!mat.userData.deflector
      if(isolated&&layer&&!only&&m.userData.layer===layer)mat.emissive.setRGB(.04,.098,.146)
      else if(selected===key&&key!=='ftm'&&key!=='cockpit'&&!isolated)mat.emissive.copy(tint).multiplyScalar(.074)
      else if(mat.userData.emission)mat.emissive.copy(mat.userData.emission)
      else mat.emissive.set(0)
    }
    this.afterPose?.()
    this.root.updateMatrixWorld(true)
  }
  dispose(){
    this.clearRacer()
    this.restoreTyres?.()
    this.numbers.dispose()
    const textures=new Set<T.Texture>()
    for(const m of this.meshes){
      if(m.material.map)textures.add(m.material.map)
      if(m.material.normalMap)textures.add(m.material.normalMap)
      if(!m.geometry.userData.shared)m.geometry.dispose()
      m.material.dispose()
    }
    for(const t of textures){t.dispose();t.image?.close?.()}
  }
}
