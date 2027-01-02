import {CanvasTexture,Group,Mesh,MeshPhysicalMaterial,MeshStandardMaterial,Object3D,Quaternion,SphereGeometry,Vector3} from 'three'
import {authoredHelmet,authoredPaint,authoredNormal} from './racer-helmet.ts'
import {gripMesh,gripWrist,sleeve,poseSleeve} from './racer-quality.ts'
import {seasonNumbers,teamById,type TeamID} from './teams.ts'

// Measured from the wheel/grip and LCD primitives of each delivered GLB.
// A low-detail field car uses the same coordinate system as its source.
type Fit=[x:number,y:number,halfWidth:number,dashX:number,dashY:number]
const fits:Record<TeamID,Fit>={
 fer:[-.610,.589,.141,-.565,.639],mcl:[-.644,.567,.1415,-.581,.606],
 mer:[-.707,.540,.144,-.653,.564],rbr:[-.721,.567,.134,-.658,.612],
 amr:[-.670,.585,.145,-.617,.622],wil:[-.742,.641,.146,-.727,.662],
 alp:[-.685,.607,.151,-.677,.633],haa:[-.710,.612,.1455,-.703,.647],
 vca:[-.733,.586,.1405,-.666,.641],aud:[-.650,.593,.141,-.590,.631],
 cad:[-.667,.607,.1445,-.612,.647]
}
type Palette=[base:string,band:string,highlight:string,pattern:number]
// Original procedural colourways inspired by published 2026 launch helmets.
// The shell & glove are licensed CC0 geometry, repainted; no photos, logos or proprietary artwork
// are embedded; designs may change at individual Grands Prix.
export const helmetPalettes:Record<number,Palette>={
 44:['#f8dc16','#e82b25','#fbf5d9',0],16:['#f7f4ef','#e3292d','#80c9ff',1],
 1:['#c9ff13','#131921','#f1cf70',2],81:['#ff732b','#1a449a','#f8e916',3],
 63:['#29aeee','#10244e','#eeeeed',0],12:['#173f90','#46c5ed','#eff5fa',3],
 3:['#fafafa','#132349','#df3428',3],6:['#eed520','#71369f','#161921',2],
 14:['#40b6ed','#faf320','#e72830',1],18:['#22272b','#4c5054','#a9b9ad',0],
 23:['#dce5e9','#729dca','#ffffff',1],55:['#d72831','#e7c62a','#1163ba',3],
 10:['#176ea9','#ececeb','#dd3540',0],43:['#83cdf2','#f3f3eb','#df4157',2],
 87:['#1266dc','#d8ee14','#f1f2f0',2],31:['#d5202d','#a71422','#f99491',0],
 41:['#3eb7f6','#cafa24','#e83e40',3],30:['#f9eff5','#e98fc9','#3e65a8',1],
 27:['#eeeeea','#646b71','#ef7336',1],5:['#159b42','#f4dc16','#f2f0e9',3],
 11:['#b8e52b','#183e26','#e42b32',1],77:['#1e2630','#2075ca','#929aa2',2]
}
const suits:Record<TeamID,[string,string]>={
 fer:['#c81625','#f5f0ed'],mcl:['#d96a1f','#111621'],mer:['#192024','#18cdb7'],
 rbr:['#16213a','#e43d37'],amr:['#143b33','#74d4be'],wil:['#103676','#f7f8f8'],
 alp:['#153d87','#ec6cbb'],haa:['#ececed','#c52c35'],vca:['#1e355f','#e8eaed'],
 aud:['#454a4e','#ef3724'],cad:['#14181e','#d9bd74']
}
export type RacerMount={wheel:Vector3,pivot:Vector3,grip:number,eye:Vector3,staticWheel?:boolean}
const material=(color:string,roughness=.65,metalness=0)=>new MeshStandardMaterial({color,roughness,metalness})
const vec=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const up=vec(0,1,0)
const sGeo=new SphereGeometry(1,20,14)
const smallGeo=new SphereGeometry(1,12,8)
function ellipsoid(mat:MeshStandardMaterial,at:Vector3,r:Vector3,detail=true){
 const m=new Mesh(detail?sGeo:smallGeo,mat)
 m.position.copy(at);m.scale.copy(r)
 // The rendered vehicle's existing shadow supports the body; do not make
 // 21 additional high-resolution shadow draw calls for helmet components.
 return m
}
function limb(mesh:Mesh,a:Vector3,b:Vector3,width:number,thick=width){
 const axis=b.clone().sub(a)
 mesh.position.copy(a).add(b).multiplyScalar(.5)
 mesh.quaternion.setFromUnitVectors(up,axis.clone().normalize())
 mesh.scale.set(width,axis.length()*.5+width*.52,thick)
}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export function racerMount(team:TeamID):RacerMount{
 const [x,y,w,dx,dy]=fits[team]
 return {wheel:vec(x+.014,y,0),pivot:vec(x,y,0),grip:w-.021,eye:vec(dx+.307,dy+.13,0),staticWheel:true}
}
export class RacerFigure{
 readonly root=new Group()
 readonly head=new Group()
 private headBase:Vector3
 private torso:Mesh
 private arms:{shoulder:Vector3,cloth:Mesh,hand:Group,rest:Vector3,sign:number}[]=[]
 private materials:MeshStandardMaterial[]=[]
 private map:CanvasTexture
 private optic:CanvasTexture
 readonly number:number
 onDispose?:()=>void
 private readonly mount:RacerMount
 constructor(parent:Object3D,team:TeamID,number:number=teamById(team).no,mount=racerMount(team)){
   this.mount=mount;this.number=seasonNumbers[team].includes(number)?number:teamById(team).no
   this.root.name='race-driver-'+this.number
   this.root.userData.raceDriver=this.number
   const palette=helmetPalettes[this.number],suit=suits[team]
   const finish=authoredPaint(this.number,palette);this.map=finish.paint;this.optic=finish.properties
   const painted=new MeshPhysicalMaterial({color:'#fff',map:this.map,roughness:.39,roughnessMap:this.optic,metalness:1,metalnessMap:this.optic,clearcoat:.82,clearcoatRoughness:.11,normalMap:authoredNormal})
   const rubber=material('#171a1c',.52,.02)
   const metal=material('#a0a8af',.31,.67)
   const cloth=material(suit[0],.88,0),panel=material(suit[1],.73,0)
   const glove=new MeshStandardMaterial({color:'#383d41',vertexColors:true,roughness:.83,metalness:0})
   this.materials=[painted,rubber,metal,cloth,panel,glove]
   const shell=new Mesh(authoredHelmet,painted)
   shell.name='sealed-full-face-helmet'
   this.head.add(shell)
   const eye=mount.eye
   this.headBase=eye.clone().add(vec(.063,-.034,0))
   this.head.position.copy(this.headBase)
   this.head.name='helmet'
   this.root.add(this.head)
   const shoulders=vec(eye.x+.098,eye.y-.233,0),hips=vec(eye.x-.125,eye.y-.51,0)
   this.torso=ellipsoid(cloth,vec(0,0,0),vec(1,1,1))
   limb(this.torso,hips,shoulders,.124,.147)
   this.root.add(this.torso)
   if(!mount.staticWheel){const collar=material('#22252b',.98);this.materials.push(collar);this.root.add(ellipsoid(collar,eye.clone().add(vec(.072,-.167,0)),vec(.058,.035,.064)))}
   if(mount.staticWheel){parent.add(this.root);this.steer(0);return}
   const harness=material('#202127',.9);this.materials.push(harness)
   for(const sign of [-1,1]){
     const thigh=ellipsoid(cloth,vec(0,0,0),vec(1,1,1))
     limb(thigh,hips.clone().add(vec(0,0,sign*.070)),vec(mount.wheel.x-.20,hips.y+.035,sign*.073),.066,.069)
     this.root.add(thigh)
     const shoulder=shoulders.clone().add(vec(-.027,0,sign*.133))
     const strap=ellipsoid(harness,vec(0,0,0),vec(1,1,1))
     limb(strap,shoulders.clone().add(vec(-.066,.025,sign*.082)),hips.clone().add(vec(-.085,.04,sign*.042)),.011,.022)
     this.root.add(strap)
     const arm=sleeve(suit[0],suit[1])
     const hand=new Group();hand.name=sign>0?'glove-left':'glove-right'
     const grip=new Mesh(gripMesh,glove);grip.scale.set(.91,.91,sign*.89)
     hand.add(grip)
     this.root.add(arm,hand)
     const rest=mount.wheel.clone().add(vec(0,.008,sign*mount.grip)).sub(mount.pivot)
     this.arms.push({shoulder,cloth:arm,hand,rest,sign})
   }
   parent.add(this.root)
   this.steer(0)
 }
 steer(command:number){
   command=clamp(Number.isFinite(command)?command:0,-1,1)
   const angle=this.mount.staticWheel?0:-command*Math.PI
   const q=new Quaternion().setFromAxisAngle(vec(1,0,0),angle)
   for(const a of this.arms){
     const hand=a.rest.clone().applyQuaternion(q).add(this.mount.pivot)
     a.hand.position.copy(hand);a.hand.quaternion.copy(q)
     const wrist=gripWrist.clone().multiply(vec(.91,.91,a.sign*.89));wrist.applyQuaternion(q).add(hand)
     const elbow=a.shoulder.clone().lerp(wrist,.44)
     elbow.y-=.086;elbow.z+=a.sign*.015
     poseSleeve(a.cloth,a.shoulder,elbow,wrist)
   }
   this.head.rotation.set(-command*.065,command*.17,command*.022)
   this.head.position.copy(this.headBase).add(vec(0,0,command*.012))
 }
 dispose(){
   this.root.removeFromParent()
   this.onDispose?.();this.onDispose=undefined
   this.map.dispose();this.optic.dispose()
   for(const a of this.arms){a.cloth.geometry.dispose();(a.cloth.material as MeshStandardMaterial).dispose()}
   for(const material of this.materials)material.dispose()
 }
}
export const attachRacer=(root:Object3D,team:TeamID,number?:number,mount?:RacerMount)=>new RacerFigure(root,team,number,mount)






