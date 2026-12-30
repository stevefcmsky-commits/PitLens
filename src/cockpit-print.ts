import * as T from 'three'
import {DecalGeometry} from 'three/examples/jsm/geometries/DecalGeometry.js'
import type {Car} from './car'

// Registered to the local surface, so print travels with its part in a teardown.
export function cockpitPrint(car:Car){
  const id=car.team.id
  if(id!=='vca'&&id!=='haa')return
  const harness=id==='haa'
  const group=car.group(harness?'cockpit':'halo')
  group.updateWorldMatrix(true,true)
  const targets:T.Mesh[]=[]
  group.traverse(o=>{
    if(o instanceof T.Mesh&&(!harness||o.material.name==='harness_webbing'))targets.push(o)
  })
  function stamp(word:string,center:T.Vector3,normal:T.Vector3,width:number,height:number,depth:number){
    const canvas=document.createElement('canvas')
    canvas.width=512;canvas.height=112
    const ctx=canvas.getContext('2d')!
    if(harness){ctx.translate(256,56);ctx.rotate(-Math.PI/2);ctx.scale(.22,4.5);ctx.translate(-256,-56)}
    ctx.font='italic 900 94px Arial, sans-serif'
    ctx.textAlign='center';ctx.fillStyle='white'
    ctx.fillText(word,256,90,506)
    const texture=new T.CanvasTexture(canvas)
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=8
    const orientation=new T.Euler().setFromRotationMatrix(new T.Matrix4().lookAt(normal,new T.Vector3(),new T.Vector3(0,1,0)))
    const size=new T.Vector3(width,height,depth)
    let used=false
    for(const mesh of targets){
      const g=new DecalGeometry(mesh,center,orientation,size)
      if(!g.attributes.position.count){g.dispose();continue}
      used=true
      const mat=new T.MeshStandardMaterial({map:texture,roughness:.62,alphaTest:.34,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:T.DoubleSide})
      mat.name=harness?'harness_print':'halo_print'
      group.add(new T.Mesh(g,mat))
    }
    if(!used)texture.dispose()
  }
  for(const side of [-1,1]){
    if(harness)stamp('ORION180',new T.Vector3(-.256,.602,side*.084),new T.Vector3(-.76,.65,0),.032,.075,.027)
    else stamp('XMTRADING',new T.Vector3(-.657,.872,side*.151),new T.Vector3(-.8,.27,side*.6),.15,.034,.054)
  }
  if(!harness)stamp('Red Bull',new T.Vector3(-.758,.874,0),new T.Vector3(-1,.46,0),.096,.027,.092)
}