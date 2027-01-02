import * as T from 'three'
import type {Car} from './car'
import {inheritRubberFinish,tyreMaterial,tyreTreadKind} from './rubber-finish'
import {corner,corners,compounds,type Compound,ease,Service} from './service'

function tyreMeshes(root:T.Object3D){
  const list:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[]
  root.traverse(o=>{if(o instanceof T.Mesh&&tyreMaterial(o.material.name))list.push(o)})
  return list
}
// Re-colour the existing tyre print in place, preserving its letters and UVs.
function print(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>,colour:T.Color|undefined,tread?:{center:T.Vector3,kind:number},fresh=false){
  const original=mesh.material
  const mat=mesh.material=original.clone()
  // Material.clone JSON-serialises userData. Car.pose expects a live Color.
  mat.userData.emission=mat.emissive.clone()
  if(inheritRubberFinish(original,mat,colour,tread,fresh))return mat
  if(!colour)return mat
  mat.onBeforeCompile=program=>{
    program.uniforms.compound={value:colour}
    program.fragmentShader='uniform vec3 compound;\n'+program.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float ink=smoothstep(.080,.29,max(diffuseColor.r,diffuseColor.g));
      diffuseColor.rgb=mix(diffuseColor.rgb,compound*max(diffuseColor.r,diffuseColor.g),ink);
    `)
  }
  return mat
}
export function fitTyres(car:Car,compound:Compound){
  const colour=new T.Color(compounds[compound])
  const restore=car.wheels.flatMap(({pivot})=>{
    const meshes:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[]
    pivot.traverse(o=>{if(o instanceof T.Mesh&&tyreMaterial(o.material.name))meshes.push(o)})
    return meshes.map(mesh=>{
    const original=mesh.material
    const side=!/tread|slick/i.test(original.name)||/sidewall|tyre_sides|tire_sides/i.test(original.name)
    const replacement=print(mesh,side?colour:undefined,tyreTreadKind(compound)?{center:pivot.position.clone(),kind:tyreTreadKind(compound)}:undefined)
    return ()=>{mesh.material=original;replacement.dispose()}
  })})
  return ()=>restore.forEach(fn=>fn())
}

function cylinder(root:T.Group,mat:T.Material,r:number,length:number,z:number,n=28,x=0,y=0){
  const o=new T.Mesh(new T.CylinderGeometry(r,r,length,n),mat)
  o.rotation.x=Math.PI/2;o.position.set(x,y,z);root.add(o)
  return o
}
function block(root:T.Group,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat)
  o.position.set(x,y,z);root.add(o);return o
}
export class PitModel{
  private rig=new T.Group()
  private metal=new T.MeshStandardMaterial({color:0x85929e,roughness:.32,metalness:.82})
  private graphite=new T.MeshStandardMaterial({color:0x262a31,roughness:.52,metalness:.47})
  private brass=new T.MeshStandardMaterial({color:0xd59b45,roughness:.35,metalness:.76})
  private freshCompound:Compound|undefined
  private wheels
  private supports:T.Mesh[]=[]
  constructor(car:Car){
    car.root.add(this.rig)
    const accent=new T.MeshStandardMaterial({color:car.team.accent,roughness:.44,metalness:.3})
    for(const sign of [-1,1]){
      const x=sign<0?car.specimen('front-wing')!.center.x:car.specimen('rear-wheels')!.center.x+.57
      const base=sign<0?-.53:.57
      block(this.rig,this.graphite,x+base*.5,.033,0,.63,.05,.24)
      const arm=block(this.rig,accent,x,.047,0,.22,.095,.19)
      this.supports.push(arm)
      block(this.rig,this.metal,x+base*.86,.27,0,.045,.52,.065).rotation.z=-sign*.48
      cylinder(this.rig,this.graphite,.031,.46,0,20,x+base*.86+sign*.122,.496)
      for(const side of [-1,1])cylinder(this.rig,this.graphite,.057,.07,side*.142,24,x+base*.75,.056)
    }
    this.wheels=car.wheels.map(({pivot,spin,radius})=>{
      const centre=pivot.position.clone()
      const side=Math.sign(centre.z),front=centre.x<0
      const index=corners.indexOf(corner(front,side))
      const tyre=car.pieces.find(p=>p.group===pivot.parent)!
      const outer=Math.abs(centre.z)+tyre.size.z/2
      const disc=car.pieces.find(p=>p.key==='brakes'&&p.side===side&&p.axle===(front?'F':'R'))!
      const face=front&&side>0?car.assemblies.hub.face:Math.abs(disc.center.z)+disc.size.z*.5
      // Wheel-off recesses follow each actual drum face, including rear offsets.
      const axle=new T.Group()
      axle.position.set(centre.x,centre.y,side*face)
      axle.rotation.y=side>0?0:Math.PI
      this.rig.add(axle)
      cylinder(axle,this.graphite,.126,.024,0)
      cylinder(axle,this.metal,.091,.018,.017)
      cylinder(axle,this.graphite,.073,.012,.029)
      for(let n=0;n<6;n++){
        const theta=n*Math.PI/3
        cylinder(axle,this.brass,.009,.033,.04,10,.056*Math.cos(theta),.056*Math.sin(theta))
      }
      const length=Math.max(.038,outer-face-.025)
      cylinder(axle,this.metal,.031,length,length/2)
      cylinder(axle,this.graphite,.021,.009,length+.002)
      for(let n=0;n<5;n++)cylinder(axle,this.brass,.032,.002,length-.005*n)
      const gun=new T.Group()
      gun.rotation.y=axle.rotation.y
      this.rig.add(gun)
      const socket=cylinder(gun,this.metal,.053,.11,.055,6)
      cylinder(gun,accent,.071,.17,.185,16)
      cylinder(gun,this.graphite,.066,.054,.29)
      block(gun,this.graphite,0,-.085,.214,.06,.16,.06)
      const fresh=pivot.clone()
      fresh.visible=false
      pivot.parent!.add(fresh)
      const materials=tyreMeshes(fresh).map(mesh=>({mesh,original:mesh.material,replacement:null as T.MeshStandardMaterial|null}))
      const replacement=fresh.getObjectByName('axle-spin')!
      return {pivot,spin,replacement,centre,radius,side,index,fresh,materials,axle,gun,outer,socket}
    }).sort((a,b)=>a.index-b.index)
  }
  label(index:number){
    const c=this.wheels[index].centre
    return new T.Vector3(c.x,.45,c.z)
  }
  tick(s:Service){
    const lift=.095*ease(s.lift)
    // Fresh wheels display the same tread as the installed compound, even
    // while on the pit dolly; update only when the selection changes.
    if(s.compound!==this.freshCompound){
      this.freshCompound=s.compound
      const colour=new T.Color(compounds[s.compound]),kind=tyreTreadKind(s.compound)
      for(const {centre,materials} of this.wheels)for(const entry of materials){
        const {mesh,original}=entry
        entry.replacement?.dispose()
        mesh.material=original
        const side=!/tread|slick/i.test(original.name)||/sidewall|tyre_sides|tire_sides/i.test(original.name)
        entry.replacement=print(mesh,side?colour:undefined,kind?{center:centre,kind}:undefined,true)
      }
    }
    for(const o of this.supports){o.scale.y=1+lift/.095;o.position.y=.047+lift*.5}
    for(const {pivot,spin,replacement,centre,radius,side,index,fresh,axle,gun,outer,socket} of this.wheels){
      const w=s.tyres[index],t=w.stage+w.progress
      const off=ease((t-.24)/.76),on=1-ease(t-1)
      const past=ease((t-.62)/.38),next=1-ease((t-1)/.5)
      pivot.position.copy(centre)
      pivot.position.z+=side*(off*.68+ease((t-2.3)/.7)*1.68)
      pivot.position.x+=past*.84
      pivot.position.y-=past*lift
      pivot.visible=t<3
      fresh.visible=t>.28
      fresh.position.copy(centre)
      fresh.position.z+=side*(on*.68+ease((.78-t)/.5)*1.68)
      fresh.position.x-=next*.84
      fresh.position.y-=next*lift
      replacement.rotation.z=spin.rotation.z-next*.84/radius
      axle.position.y=centre.y+lift
      axle.visible=t>.26&&t<1.98
      gun.visible=w.running&&(t<.34||t>=2)
      gun.position.set(centre.x,centre.y+lift,side*(outer+.205*ease((Math.abs((t<1?t/.34:t-2)-.5)-.24)*4)))
      socket.rotation.z=side*(t<1?1:-1)*w.progress*29
    }
    return lift
  }
  dispose(){
    for(const {pivot,centre,fresh,materials} of this.wheels){
      pivot.position.copy(centre);pivot.visible=true
      fresh.removeFromParent()
      for(const {replacement} of materials)replacement?.dispose()
    }
    this.rig.removeFromParent()
    this.rig.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}})
  }
}
