import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import data from '../assets/irb4600.glb'

export async function loadRobot(){
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer,'')).scene
}

const dark=0x212630,steel=0x858e98,silver=0xe3e6e4,black=0x10131a
const half=Math.PI/2
export const toolDepth=.254

// Batch small fixtures into a single draw per moving subassembly. Coordinates
// are in the wrist's frame, where +X is the spindle axis and Z is vertical.
class Fixture {
  private parts:T.BufferGeometry[]=[]
  add(raw:T.BufferGeometry,color:number,x:number,y:number,z:number){
    const g=raw.index?raw.toNonIndexed():raw
    g.translate(x,y,z)
    const c=new T.Color(color),colors=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    this.parts.push(g)
  }
  box(x:number,y:number,z:number,w:number,d:number,h:number,color:number,r=0){
    this.add(r?new RoundedBoxGeometry(w,d,h,1,r):new T.BoxGeometry(w,d,h),color,x,y,z)
  }
  disc(x:number,y:number,z:number,r:number,l:number,color:number,segments=24,axis='x'){
    const geo=new T.CylinderGeometry(r,r,l,segments)
    if(axis==='x')geo.rotateZ(half)
    if(axis==='z')geo.rotateX(half)
    this.add(geo,color,x,y,z)
  }
  ring(x:number,y:number,z:number,r:number,l:number,color:number){
    this.disc(x,y,z,r,l,color,32)
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4
      this.disc(x+l/2,y+r*.79*Math.cos(a),z+r*.79*Math.sin(a),r*.071,.007,silver,6)
    }
  }
  bake(mat:T.Material){
    return new T.Mesh(mergeGeometries(this.parts),mat)
  }
}

function wrist(f:Fixture){
  f.disc(.014,0,0,.073,.028,dark)
  f.ring(.034,0,0,.078,.012,steel)
  f.disc(.06,0,0,.061,.04,black)
  f.disc(.072,0,0,.063,.006,silver)
  f.box(.104,0,0,.055,.264,.09,steel,.009)
  f.box(.134,0,0,.023,.24,.063,black,.004)
  for(const z of [-1,1]){
    f.disc(.15,0,z*.019,.008,.264,silver,12,'y')
    f.box(.106,0,z*.046,.02,.083,.004,dark)
  }
  f.disc(.165,0,0,.047,.068,dark)
  f.disc(.193,0,0,.049,.012,silver)
  f.disc(.219,0,0,.035,.046,steel,12)
  f.disc(toolDepth-.007,0,0,.039,.014,black,12)
}
function jaw(f:Fixture){
  f.box(.162,0,0,.045,.053,.072,steel,.005)
  f.box(.202,0,0,.066,.022,.047,silver,.003)
  f.box(.239,0,0,.019,.04,.05,steel,.004)
  f.box(.25,0,0,.008,.042,.052,black)
  for(const z of [-.019,.019])f.disc(.187,0,z,.006,.009,dark,6)
}
function carriage(f:Fixture){
  f.box(0,0,.041,.84,.70,.082,black,.014)
  f.box(0,0,.095,.77,.66,.052,steel,.009)
  for(const y of [-.285,.285]){
    f.box(.01,y,.126,.70,.065,.011,dark)
    for(const x of [-.3,-.16,.16,.3])f.disc(x,y,.133,.016,.014,silver,6,'z')
  }
}
function bed(f:Fixture){
  f.box(0,0,.023,5.6,.71,.046,dark)
  for(const y of [-.268,.268]){
    f.box(0,y,.055,5.6,.07,.03,steel)
    f.box(0,y,.076,5.6,.041,.012,silver)
    for(let i=-9;i<=9;i++)f.disc(i*.28,y,.083,.01,.005,black,8,'z')
  }
  f.box(0,0,.048,5.6,.14,.009,black)
}
function motor(f:Fixture){
  // Turn a stepped, bolted end cap to face the outboard shoulder housing.
  f.ring(0,0,0,.113,.023,dark)
  f.disc(.014,0,0,.073,.017,steel)
  f.disc(.026,0,0,.061,.012,dark)
  f.disc(.035,0,0,.034,.006,black)
}

export const bedHeight=.082,baseHeight=.121+bedHeight
export class RobotTools {
  readonly fixture=new T.MeshStandardMaterial({vertexColors:true,metalness:.76,roughness:.32})
  readonly cast=new T.MeshStandardMaterial({color:0x465057,metalness:.18,roughness:.64,envMapIntensity:.75})
  readonly graphite=new T.MeshStandardMaterial({color:0x272c32,metalness:.32,roughness:.59,envMapIntensity:.72})
  readonly shaft=new T.MeshStandardMaterial({color:0x9aa5ae,metalness:.91,roughness:.36,envMapIntensity:.82})
  readonly rubber=new T.MeshStandardMaterial({color:0x11141a,roughness:.7})
  readonly ram=new T.CylinderGeometry(.031,.031,1,14)
  readonly rod=new T.CylinderGeometry(.021,.021,1,14)
  readonly conduit=new T.CylinderGeometry(.012,.012,1,9)
  private bake(draw:(f:Fixture)=>void){
    const f=new Fixture()
    draw(f)
    return f.bake(this.fixture)
  }
  readonly coupling=this.bake(wrist)
  readonly finger=this.bake(jaw)
  readonly slider=this.bake(carriage)
  readonly cap=this.bake(motor)
  readonly rail=this.bake(bed)
  readonly links:T.Object3D[]
  constructor(source:T.Group){
    this.links=Array.from({length:7},(_,i)=>{
      const obj=source.getObjectByName(i?'link_'+i:'base_link')!
      obj.traverse(m=>{
        if(m instanceof T.Mesh){
          m.material.dispose()
          m.material=i===6?this.shaft:i===0||i===4?this.graphite:this.cast
        }
      })
      return obj
    })
  }
  dispose(){
    const disposed=new Set<T.BufferGeometry>([this.ram,this.rod,this.conduit])
    for(const element of [this.coupling,this.finger,this.slider,this.cap,this.rail,...this.links])
      element.traverse(o=>{if(o instanceof T.Mesh)disposed.add(o.geometry)})
    for(const geo of disposed)geo.dispose()
    for(const m of [this.fixture,this.cast,this.graphite,this.shaft,this.rubber])m.dispose()
  }
}
