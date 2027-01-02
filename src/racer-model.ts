import {BufferAttribute,CanvasTexture,Color,Group,Mesh,MeshStandardMaterial,Object3D,Quaternion,SphereGeometry,SRGBColorSpace,Vector3} from 'three'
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
// No photographs, sponsor designs, logos, CAD shells or proprietary artwork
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
// Rounded chin and a slightly rear-heavy shell. Negative X is forward.
function shellPosition(theta:number,lat:number,r=1){
 const c=Math.cos(lat),s=Math.sin(lat),f=Math.cos(theta)
 const chin=.027*Math.max(0,f)**3*Math.exp(-(((lat+.42)/.41)**2))
 const y=.154*(s<-.76?-.76+(s+.76)*.44:s)
 return vec(-(.145*c*f+chin)*r,y*r,.127*c*Math.sin(theta)*r)
}
function visorGeometry(border=false){
 const pos:number[]=[],norm:number[]=[],indices:number[]=[]
 const N=28,M=7
 for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
   const edge=border?1.49:1.42,a=(i/N*2-1)*edge,curve=Math.pow(Math.abs(a/edge),2)
   const top=(border?.43:.40)-.15*curve,bottom=(border?-.24:-.18)+.17*curve
   const point=shellPosition(a,bottom+(top-bottom)*(j/M),border?1.021:1.033)
   pos.push(...point.toArray())
   norm.push(...vec(point.x/.145**2,point.y/.154**2,point.z/.127**2).normalize().toArray())
   if(i&&j){const k=j*(N+1)+i;indices.push(k,k-1,k-N-2,k,k-N-2,k-N-1)}
 }
 // Imported geometry class avoids creating a second unit sphere.
 const g=sGeo.clone()
 g.deleteAttribute('uv');g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(norm),3));g.setIndex(indices)
 return g
}
const visorShape=visorGeometry(),visorGasket=visorGeometry(true)
function helmetTexture(number:number,palette:Palette){
 const [base,band,accent,pattern]=palette
 const c=document.createElement('canvas');c.width=512;c.height=256
 const g=c.getContext('2d')!
 const colors=[new Color(base),new Color(band),new Color(accent)]
 const rgb=(c:Color)=>[(c.r<=.0031308?12.92*c.r:1.055*c.r**(1/2.4)-.055)*255,(c.g<=.0031308?12.92*c.g:1.055*c.g**(1/2.4)-.055)*255,(c.b<=.0031308?12.92*c.b:1.055*c.b**(1/2.4)-.055)*255]
 const bytes=colors.map(rgb)
 const image=g.createImageData(c.width,c.height)
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
   const u=x/c.width,v=y/c.height,a=u*Math.PI*2
   const wave=pattern===0?.025*Math.sin(2*a):pattern===1?.018*Math.cos(a):pattern===2?.075*Math.sin(a*3):.105*Math.sin(a*2+.6)
   const boundary=v-wave
   const col=pattern===1&&boundary>.54?1:pattern===3&&boundary>.41&&boundary<.61?1:
    pattern===2&&((boundary>.38&&boundary<.54)||(u>.16&&u<.29&&v<.38))?1:
    pattern===0&&(boundary>.72&&boundary<.84||boundary>.28&&boundary<.318)?1:0
   const crown=pattern===0&&v>.08&&v<.31&&Math.abs(Math.sin(a*2+.2))>.86?1:
    pattern===1&&v>.09&&v<.29&&Math.abs(Math.sin(a-.1))>.91?2:col
   const idx=(Math.abs(boundary-.35)<.013||Math.abs(boundary-.70)<.014)?2:crown
   const p=(y*c.width+x)*4,imageColor=bytes[idx]
   image.data[p]=imageColor[0];image.data[p+1]=imageColor[1];image.data[p+2]=imageColor[2];image.data[p+3]=255
 }
 g.putImageData(image,0,0)
 // Two readable driver-number patches on the rear quarters, procedural.
 g.font='bold 40px Arial';g.textAlign='center';g.textBaseline='middle';g.lineWidth=3.5
 for(const u of [.40,.60]){g.strokeStyle='#111921';g.fillStyle='#f6f6f2';g.strokeText(String(number),u*c.width,98);g.fillText(String(number),u*c.width,98)}
 g.font='bold 47px Arial';g.strokeStyle='#111921';g.fillStyle='#f6f6f2';g.strokeText(String(number),.5*c.width,53);g.fillText(String(number),.5*c.width,53)
 const tex=new CanvasTexture(c);tex.colorSpace=SRGBColorSpace;tex.anisotropy=4
 return tex
}
const helmetShell=new SphereGeometry(1,40,28)
const verts=helmetShell.getAttribute('position')
for(let i=0;i<verts.count;i++){
 const y=verts.getY(i),lat=Math.asin(y),theta=Math.atan2(verts.getZ(i),-verts.getX(i))
 const p=shellPosition(theta,lat)
 verts.setXYZ(i,p.x,p.y,p.z)
}
helmetShell.computeVertexNormals()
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
 private arms:{shoulder:Vector3,upper:Mesh,fore:Mesh,hand:Group,rest:Vector3}[]=[]
 private materials:MeshStandardMaterial[]=[]
 private map:CanvasTexture
 readonly number:number
 onDispose?:()=>void
 private readonly mount:RacerMount
 constructor(parent:Object3D,team:TeamID,number:number=teamById(team).no,mount=racerMount(team)){
   this.mount=mount;this.number=seasonNumbers[team].includes(number)?number:teamById(team).no
   this.root.name='race-driver-'+this.number
   this.root.userData.raceDriver=this.number
   const palette=helmetPalettes[this.number],suit=suits[team]
   this.map=helmetTexture(this.number,palette)
   const painted=material('#ffffff',.19,.08);painted.map=this.map
   const visor=material('#152530',.12,.46)
   const rubber=material('#171a1c',.52,.02)
   const metal=material('#a0a8af',.31,.67)
   const cloth=material(suit[0],.88,0),panel=material(suit[1],.73,0)
   const glove=material('#15191d',.76,0),gloveTrim=material(suit[1],.63,0)
   this.materials=[painted,visor,rubber,metal,cloth,panel,glove,gloveTrim]
   const shell=new Mesh(helmetShell,painted)
   const shield=new Mesh(visorShape,visor);shield.name='sealed-visor'
   this.head.add(shell)
   if(!mount.staticWheel)this.head.add(new Mesh(visorGasket,rubber))
   this.head.add(shield)
   // Narrow chin collar and external pivot fasteners.
   if(!mount.staticWheel)this.head.add(ellipsoid(rubber,vec(.008,-.139,0),vec(.092,.019,.093)))
   if(!mount.staticWheel)for(const s of [-1,1]){
     this.head.add(ellipsoid(rubber,vec(.008,.028,s*.126),vec(.019,.017,.006),false))
     this.head.add(ellipsoid(metal,vec(.008,.028,s*.132),vec(.008,.008,.0025),false))
   }
   const eye=mount.eye
   this.headBase=eye.clone().add(vec(.071,.008,0))
   this.head.position.copy(this.headBase)
   this.head.name='helmet'
   this.root.add(this.head)
   const shoulders=vec(eye.x+.098,eye.y-.233,0),hips=vec(eye.x-.125,eye.y-.51,0)
   this.torso=ellipsoid(cloth,vec(0,0,0),vec(1,1,1))
   limb(this.torso,hips,shoulders,.126,.149)
   this.root.add(this.torso)
   if(!mount.staticWheel)this.root.add(ellipsoid(rubber,eye.clone().add(vec(.073,-.168,0)),vec(.065,.057,.064)))
   if(mount.staticWheel){parent.add(this.root);this.steer(0);return}
   const harness=material('#202127',.9);this.materials.push(harness)
   for(const sign of [-1,1]){
     const thigh=ellipsoid(cloth,vec(0,0,0),vec(1,1,1))
     limb(thigh,hips.clone().add(vec(0,0,sign*.070)),vec(mount.wheel.x-.20,hips.y+.035,sign*.073),.066,.069)
     this.root.add(thigh)
     const shoulder=shoulders.clone().add(vec(-.027,0,sign*.133))
     const epaulette=ellipsoid(panel,shoulder.clone().add(vec(.005,.025,0)),vec(.063,.029,.040))
     this.root.add(epaulette)
     const strap=ellipsoid(harness,vec(0,0,0),vec(1,1,1))
     limb(strap,shoulders.clone().add(vec(-.066,.025,sign*.082)),hips.clone().add(vec(-.085,.04,sign*.042)),.011,.022)
     this.root.add(strap)
     const upper=ellipsoid(cloth,vec(0,0,0),vec(1,1,1))
     const fore=ellipsoid(cloth,vec(0,0,0),vec(1,1,1))
     const hand=new Group();hand.name=sign>0?'glove-left':'glove-right'
     hand.add(ellipsoid(glove,vec(.018,0,0),vec(.048,.039,.032)))
     hand.add(ellipsoid(gloveTrim,vec(.051,0,0),vec(.004,.023,.024),false))
     hand.add(ellipsoid(glove,vec(.056,0,0),vec(.004,.018,.018),false))
     hand.add(ellipsoid(gloveTrim,vec(.040,-.027,0),vec(.021,.004,.026),false))
     for(let i=0;i<4;i++)hand.add(ellipsoid(glove,vec(-.019,.024-i*.015,-sign*.009),vec(.025,.010,.019),false))
     hand.add(ellipsoid(glove,vec(.003,.019,-sign*.029),vec(.025,.014,.011),false))
     this.root.add(upper,fore,hand)
     const rest=mount.wheel.clone().add(vec(0,.008,sign*mount.grip)).sub(mount.pivot)
     this.arms.push({shoulder,upper,fore,hand,rest})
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
     const elbow=a.shoulder.clone().lerp(hand,.45)
     elbow.y-=.083
     elbow.z+=Math.sign(a.shoulder.z)*.025
     limb(a.upper,a.shoulder,elbow,.046,.044)
     limb(a.fore,elbow,hand.clone().add(vec(.045,0,0)),.034,.031)
   }
   this.head.rotation.set(-command*.065,command*.17,command*.022)
   this.head.position.copy(this.headBase).add(vec(0,0,command*.012))
 }
 dispose(){
   this.root.removeFromParent()
   this.onDispose?.();this.onDispose=undefined
   this.map.dispose()
   for(const material of this.materials)material.dispose()
 }
}
export const attachRacer=(root:Object3D,team:TeamID,number?:number,mount?:RacerMount)=>new RacerFigure(root,team,number,mount)
