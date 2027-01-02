
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import concreteColor from '../assets/scenery/concrete_wall_009-color.webp'
import concreteNormal from '../assets/scenery/concrete_wall_009-normal.webp'
import concreteRough from '../assets/scenery/concrete_wall_009-rough.webp'
import metalColor from '../assets/scenery/corrugated_iron_02-color.webp'
import metalNormal from '../assets/scenery/corrugated_iron_02-normal.webp'
import metalRough from '../assets/scenery/corrugated_iron_02-rough.webp'

export const sceneryRandom=(n:number)=>{const x=Math.sin(n*78.233+12.9898)*43758.5453;return x-Math.floor(x)}

// Compact CC0 photoscanned material triplets are downsampled offline. Three
// shares immutable textures between all instances; no network request is
// needed after the HTML has loaded.
function map(url:string,srgb=false,u=1,v=1){
  const t=new T.TextureLoader().load(url)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=4
  t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
  return t
}
export function sceneryMaterials(){
  const textures=[
    map(concreteColor,true,2,1),map(concreteNormal,false,2,1),map(concreteRough,false,2,1),
    map(metalColor,true,2,1),map(metalNormal,false,2,1),map(metalRough,false,2,1)
  ]
  const concrete=new T.MeshStandardMaterial({map:textures[0],normalMap:textures[1],roughnessMap:textures[2],normalScale:new T.Vector2(.45,.45),roughness:.91,metalness:0})
  const sheet=new T.MeshStandardMaterial({map:textures[3],normalMap:textures[4],roughnessMap:textures[5],normalScale:new T.Vector2(.67,.67),roughness:.8,metalness:.42})
  const painted=new T.MeshStandardMaterial({roughness:.84,metalness:.02})
  const steel=new T.MeshStandardMaterial({roughness:.42,metalness:.47})
  const glass=new T.MeshStandardMaterial({roughness:.19,metalness:.32,envMapIntensity:.95})
  const interior=new T.MeshStandardMaterial({roughness:.55,metalness:.08,emissive:0x4a3825,emissiveIntensity:.04})
  const fixture=new T.MeshStandardMaterial({roughness:.52,emissive:0xeadcc2,emissiveIntensity:.18})
  const foliageAtlas=foliage()
  const leaves=new T.MeshStandardMaterial({map:foliageAtlas,alphaTest:.42,side:T.DoubleSide,roughness:.93,metalness:0})
  const fenceAtlas=fenceTexture()
  const fence=new T.MeshBasicMaterial({map:fenceAtlas,alphaTest:.14,side:T.DoubleSide,color:0x818984})
  const labelAtlas=labels()
  const sign=new T.MeshBasicMaterial({map:labelAtlas,side:T.DoubleSide})
  const all={concrete,sheet,painted,steel,glass,interior,fixture,leaves,fence,sign}
  const dispose=()=>{for(const m of Object.values(all))m.dispose();for(const t of [...textures,foliageAtlas,labelAtlas,fenceAtlas])t.dispose()}
  const weather=(day:number,wet:number)=>{
    concrete.roughness=.91-wet*.13;sheet.roughness=.81-wet*.18
    glass.roughness=.19-wet*.06
    interior.emissiveIntensity=.06+(1-day)*.76
    fixture.emissiveIntensity=.14+(1-day)*1.1
    sign.color.setScalar(.36+.64*day)
  }
  return {...all,dispose,weather}
}

// A deterministic foliage impostor, hand-built from overlapping, irregular
// leaf shapes. Crossed cards give depth and discontinuous canopy silhouette,
// unlike opaque spheres. Colour variation lives in the leaves rather than a
// uniform green blob; alpha testing excludes the empty areas from depth.
function foliage(){
  const c=document.createElement('canvas');c.width=c.height=256
  const ctx=c.getContext('2d')!
  const clusters=[[-.31,-.06,.23,.24],[-.18,-.33,.21,.21],[.09,-.36,.24,.22],[.32,-.17,.23,.22],[.37,.10,.26,.23],[.13,.15,.29,.27],[-.23,.19,.24,.25],[-.39,.23,.15,.17],[.27,.37,.15,.15]]
  const greens=['#243d25','#314d2d','#405c32','#526c38','#647b44','#78904d','#526d3b','#8a9b5b']
  // Back first, then lighter and denser outer leaves. No filled silhouette
  // beneath the cutouts, so branches and sky can still read between clusters.
  for(let layer=0;layer<2;layer++)for(let i=0;i<clusters.length;i++){
    const [cx,cy,rx,ry]=clusters[i]
    for(let k=0;k<(layer?82:95);k++){
      const n=layer*7117+i*349+k*19,r=Math.sqrt(sceneryRandom(n+3)),a=sceneryRandom(n+5)*Math.PI*2
      const x=128+256*(cx+Math.cos(a)*r*rx),y=128+256*(cy+Math.sin(a)*r*ry)
      const l=(layer?2.4:3.5)+sceneryRandom(n+7)*(layer?4.9:5.5),w=l*(.42+sceneryRandom(n+11)*.48)
      ctx.fillStyle=greens[(Math.floor(sceneryRandom(n+17)*(layer?5:4)))+(layer?3:0)]
      ctx.beginPath();ctx.ellipse(x,y,l,w,sceneryRandom(n+13)*Math.PI,0,Math.PI*2);ctx.fill()
      if(layer&&sceneryRandom(n+21)>.55){ctx.globalAlpha=.25;ctx.strokeStyle='#b1bc7d';ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(x-l*.48,y);ctx.lineTo(x+l*.40,y);ctx.stroke();ctx.globalAlpha=1}
    }
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}

function fenceTexture(){
  const c=document.createElement('canvas');c.width=c.height=128
  const ctx=c.getContext('2d')!;ctx.strokeStyle='#b0b6b3';ctx.lineWidth=.72
  for(let i=-128;i<=256;i+=16){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+128,128);ctx.stroke();ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i-128,128);ctx.stroke()}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(5,2);t.anisotropy=4
  return t
}

// 16 × 4 label tiles (two restrained neutral sign styles). All bays share
// one atlas and one merged mesh, rather than a texture/mesh per pit number.
function labels(){
  const c=document.createElement('canvas');c.width=1024;c.height=256
  const ctx=c.getContext('2d')!
  ctx.textAlign='center';ctx.textBaseline='middle'
  for(let i=0;i<64;i++){
    const x=i%16*64,y=Math.floor(i/16)*64
    ctx.fillStyle=i<48?'#202627':i%2?'#d2d0c4':'#202627';ctx.fillRect(x,y,64,64)
    ctx.fillStyle=i<48?['#c35d43','#79929a','#9b9c8d','#727e75'][Math.floor(i/6)%4]:'#c1b8a4';ctx.fillRect(x,y+56,64,8)
    ctx.fillStyle=i<48||i%2===0?'#edece4':'#202424';ctx.font='600 25px Arial'
    const text=i<48?String(i+1).padStart(2,'0'):i<56?'PIT':'GATE'
    ctx.fillText(text,x+32,y+26)
    ctx.font='10px Arial';ctx.fillText(i<48?'GARAGE':i<56?'CONTROL':'ENTRY',x+32,y+45)
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}

export function seatGeometry(){
  const parts=[
    new T.BoxGeometry(.49,.085,.43).translate(0,.42,.03),
    new T.BoxGeometry(.49,.36,.075).rotateX(-.12).translate(0,.61,.25)
  ]
  const g=mergeGeometries(parts)!;for(const p of parts)p.dispose();return g
}

// Low-polygon but human silhouettes: rounded shoulders, tapered torso and
// independent elbows; seat and standing proportions use the same torso.
export function spectatorGeometry(){
  const body=[
    new T.CylinderGeometry(.21,.164,.47,7,1).scale(1,.99,.69),
    new T.BoxGeometry(.09,.33,.10).rotateZ(-.16).rotateX(-.32).translate(-.205,-.055,-.036),
    new T.BoxGeometry(.09,.33,.10).rotateZ(.16).rotateX(-.32).translate(.205,-.055,-.036)
  ]
  const g=mergeGeometries(body)!;for(const p of body)p.dispose()
  const legs=[
    new T.BoxGeometry(.14,.12,.31).translate(-.087,.035,-.105),
    new T.BoxGeometry(.14,.12,.31).translate(.087,.035,-.105),
    new T.BoxGeometry(.13,.32,.13).translate(-.087,-.14,-.20),
    new T.BoxGeometry(.13,.32,.13).translate(.087,-.14,-.20)
  ]
  const seated=mergeGeometries(legs)!;for(const p of legs)p.dispose()
  const standing=[
    new T.BoxGeometry(.14,.53,.15).translate(-.082,.0,0),
    new T.BoxGeometry(.14,.53,.15).translate(.082,.0,0)
  ]
  const upright=mergeGeometries(standing)!;for(const p of standing)p.dispose()
  return {body:g,seated,upright}
}
