import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Locate the display assembly using the actual wheel and drum, not the
// bounding-box centre of the duct (the duct can extend ahead of the axle).
export function hubMount(wheel:T.Group,brake:T.Group){
  const tyre=new T.Box3().setFromObject(wheel,true)
  const drum=new T.Box3().setFromObject(brake,true)
  const centre=tyre.getCenter(new T.Vector3())
  let disc:number|undefined
  brake.traverse(o=>{
    if(o instanceof T.Mesh&&/^discs?\b/i.test(o.material.name)){
      disc=new T.Box3().setFromObject(o,true).getCenter(new T.Vector3()).z
    }
  })
  centre.z=disc??centre.z
  return {centre,face:drum.max.z,offset:drum.max.z-centre.z,reach:tyre.max.z-centre.z,observed:disc!==undefined}
}

// Section C10.9 constrains the single fastener. Shape, pegs and the two
// retaining tabs below illustrate the principle, not an individual team's CAD.
export function addWheelEnd(root:T.Group,mount:ReturnType<typeof hubMount>){
  const face=mount.offset,end=mount.reach
  const groups=new Map<number,T.BufferGeometry[]>()
  const dark=0x343943,steel=0x999faa,gold=0xcfa265
  function add(color:number,g:T.BufferGeometry){
    if(!groups.has(color))groups.set(color,[])
    groups.get(color)!.push(g)
  }
  function turn(color:number,profile:number[][],n=64){
    add(color,new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),n).rotateX(Math.PI/2))
  }
  function sleeve(color:number,a:number,b:number,outer:number,inner:number,n=64){
    turn(color,[[inner,a],[outer,a],[outer,b],[inner,b],[inner,a]],n)
  }
  const seat=Math.max(.041,face)
  sleeve(dark,.025,seat,.064,.052)
  sleeve(steel,seat-.007,seat+.006,.073,.034)
  sleeve(dark,seat+.006,seat+.009,.066,.036)
  sleeve(steel,.072,end-.006,.027,.017)
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3
    add(gold,new T.CylinderGeometry(.007,.008,.022,14).rotateX(Math.PI/2)
      .translate(Math.cos(a)*.053,Math.sin(a)*.053,seat+.016))
  }
  for(let i=0;i<12;i++)sleeve(i%2?steel:dark,end-.065+i*.002,end-.064+i*.002,.029,.026,36)
  sleeve(steel,end-.041,end-.034,.046,.029)
  sleeve(gold,end-.034,end-.012,.038,.028,12)
  sleeve(dark,end-.012,end-.006,.033,.024)
  sleeve(steel,end-.006,end,.027,.016)
  for(const side of [-1,1]){
    add(0xd03030,new T.BoxGeometry(.008,.012,.015).translate(side*.026,0,end-.001))
  }
  for(const [color,items] of groups){
    const geometry=mergeGeometries(items)
    const material=new T.MeshStandardMaterial({color,metalness:.73,roughness:.34})
    material.userData.emission=material.emissive.clone()
    const mesh=new T.Mesh(geometry,material)
    mesh.name='front-axle-end'
    root.add(mesh)
    for(const item of items)item.dispose()
  }
}
