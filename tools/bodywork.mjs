import * as T from 'three'
import {fwProfile} from './fw48.mjs'

// Reference profiles, not team CAD. Apply one smooth displacement to every
// patch sharing an edge, including the lip, so UVs stay attached to the skin.
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
const bell=x=>Math.exp(-x*x)
// Track-photo pass. Keep the cross-sections continuous through the skin,
// seams and stickers. All shifts are visual fits in the wheel-centred frame.
function trackProfile(id,x,y,z,key){
  const a=Math.abs(z)
  if(x< -2 && key.startsWith('front-')){
    const arch=bell((a-.694)/.173)*smooth(y,.067,.215)
    if(id==='mcl')return [0,-.034*arch,0]
    if(id==='fer')return [-.008*arch,.014*arch,0]
    if(id==='mer')return [0,-.015*arch,0]
    if(id==='rbr')return [.009*arch,-.024*arch,0]
    if(id==='vca')return [0,-.026*arch,0]
    if(id==='wil')return [.01*arch,-.028*arch,0]
  }
  if(!/^(sidepods|chassis|engine-cover|mirrors)/.test(key)||x<-.94||x>1.4||y>.76)return [0,0,0]
  const side=smooth(a,.245,.436)*smooth(x,-.94,-.58)*(1-smooth(x,.68,1.4))*
    smooth(y,.126,.29)*(1-smooth(y,.659,.76))
  const cut=side*(1-smooth(y,.29,.538))
  const ledge=side*smooth(y,.434,.633)
  const lip=bell((x+.552)/.243)
  const sign=Math.sign(z)
  switch(id){
    // SF-26 upper lip projects farther than the lower ledge.
    case 'fer':return [-.025*ledge*lip,-.011*ledge*lip,-sign*.021*cut*bell((x+.17)/.39)]
    // Tuck the rear half of the McLaren ramp inboard.
    case 'mcl':return [0,-.022*ledge*bell((x-.44)/.36),-sign*.026*side*bell((x-.63)/.37)]
    case 'mer':return [.022*cut*lip,.014*ledge*lip,-sign*.025*cut*bell((x+.14)/.36)]
    case 'rbr':return [-.021*ledge*lip,.013*ledge*bell((x+.31)/.4),sign*.014*ledge*lip]
    case 'amr':return [-.027*ledge*lip,.019*cut*lip,-sign*.032*cut*bell((x+.22)/.397)]
    case 'wil':return [0,-.024*ledge*bell((x-.47)/.46),-sign*.033*cut*bell((x+.092)/.51)]
    case 'vca':return [.02*cut*lip,-.018*ledge*lip,-sign*.014*side*bell((x-.55)/.48)]
    // R26, Bahrain narrow upright throat. Keep the lower wall swept
    // inwards downstream of the inlet instead of widening with the shoulder.
    case 'aud':return [.029*cut*lip,.021*ledge*lip,-sign*(.043*cut*bell((x+.206)/.44)+.025*side*lip)]
    case 'cad':return [-.018*ledge*lip,-.015*cut*lip,sign*(.018*ledge*lip-.014*cut)]
  }
  return [0,0,0]
}
// Front photographs constrain the intake width relative to the Halo.
// Preserve the camera mount and leave the cockpit opening itself untouched.
function displace(id,x,y,z,key){
  const flank=Math.abs(z)
  const delta=trackProfile(id,x,y,z,key)
  // The outboard plates on several show meshes stand above the wheel
  // centreline by as much as 16 cm. Ease the full stack down together.
  // Leave the centre supports, low footplates and the nose untouched.
  const compression={fer:.073,mcl:.025,mer:.043,rbr:.038,amr:.024,aud:.064,cad:.061}[id]
  if(compression&&/^front-(plates|wing)/.test(key)){
    delta[1]-=compression*smooth(flank,.19,.539)*Math.max(0,y-.135)
  }
  if(id==='wil'){
    const base=fwProfile(x,y,z,key)
    return base.map((v,i)=>v+delta[i])
  }
  if(id==='vca'&&y>.76&&!/^(halo|cockpit|cameras|mirrors)/.test(key)){
    const inlet=smooth(y,.778,.926)*smooth(x,-.175,-.028)*(1-smooth(x,.18,.8))*(1-smooth(flank,.23,.41))
    return [-.027*inlet,.011*inlet*(1-smooth(y,.97,1.055)),z*inlet*(.273+.167*smooth(y,.89,1.04))*(1-smooth(flank,.154,.281))]
  }
  return delta
}

// Local fit to the Bahrain side photos, with the wheel centres held fixed.
// Apply after adding the FW48 fittings so seams, paint and camera follow the
// same profile. The two cars have different lips, shoulders and dorsal fins.
function bahrain(id,x,y,z,key){
  const a=Math.abs(z)
  if(id==='wil'){
    const pod=smooth(a,.32,.65)*smooth(x,-.865,-.37)*(1-smooth(x,.44,1.23))
    const hood=smooth(x,-.19,-.055)*(1-smooth(x,.31,1.28))*smooth(y,.768,.93)
    const ridge=smooth(x,.232,1.22)*(1-smooth(x,1.38,1.649))*smooth(y,.604,.964)
    const halo=key==='halo'?smooth(y,.786,.94):0
    const back=key.startsWith('rear-')?smooth(y,.61,.926):0
    return [.083*hood,-.034*hood-.118*ridge-.044*halo-.077*pod*smooth(y,.438,.793)+.023*back,
      z*(.084*hood-.036*pod*smooth(y,.338,.706))]
  }
  const ramp=smooth(x,-.617,-.168)*(1-smooth(x,.477,1.073))*smooth(a,.29,.566)
  const tip=(1-smooth(x,-2.819,-2.346))*(1-smooth(a,.125,.356))*smooth(y,.109,.295)
  const fairing=smooth(x,.344,.739)*(1-smooth(x,1.188,1.552))*smooth(y,.746,1.014)
  const belly=smooth(x,-.463,-.091)*(1-smooth(x,.227,.749))*smooth(y,.152,.289)*(1-smooth(y,.324,.537))
  return [.031*tip,-.068*tip-.046*ramp*smooth(y,.389,.692)-.034*fairing,
    -z*(.132*tip+.069*belly*smooth(a,.321,.613))]
}

export function bahrainFit(id,groups){
  if(id!=='mcl'&&id!=='wil')return
  for(const [key,group] of groups){
    if(/wheels|brakes|suspension|cockpit/.test(key))continue
    for(const {vertices:a,normals:n} of group.values())for(let i=0;i<a.length;i+=3){
      const x=a[i],y=a[i+1],z=a[i+2]
      const d=bahrain(id,x,y,z,key)
      if(!d.some(Boolean))continue
      deform(a,n,i,id,key,d,bahrain)
    }
  }
}

function deform(a,n,i,id,key,d,profile){
  const e=.0001
  const jacobian=new T.Matrix3()
  for(let j=0;j<3;j++){
    const p=[a[i],a[i+1],a[i+2]]
    p[j]+=e
    const next=profile(id,...p,key)
    for(let k=0;k<3;k++)jacobian.elements[3*j+k]+=(next[k]-d[k])/e
  }
  new T.Vector3().fromArray(n,i).applyNormalMatrix(jacobian.invert().transpose()).toArray(n,i)
  for(let j=0;j<3;j++)a[i+j]+=d[j]
}

export function bodywork(id,doc,groups){
  for(const [key,group] of groups)for(const [mat,{vertices:a,normals:n}] of group){
    // The show car's boards and endplates extend about 20 mm past the
    // bodywork envelope on either side. Leave tyres and rims untouched.
    if(id==='wil'&&/^(boards|floor|front-plates)/.test(key)){
      for(let i=2;i<a.length;i+=3){
        const d=Math.abs(a[i])-.74
        if(d<=0)continue
        const tuck=id==='wil'&&key.startsWith('boards')&&mat.getName().startsWith('carbon')?.29:.095
        a[i]-=Math.sign(a[i])*d*tuck
        n[i]/=1-tuck
        const m=Math.hypot(n[i-2],n[i-1],n[i])||1
        n[i-2]/=m;n[i-1]/=m;n[i]/=m
      }
    }
    for(let i=0;i<a.length;i+=3){
      const x=a[i],y=a[i+1],z=a[i+2]
      if(x>1.65||y<.084||key.includes('wheels')||key.startsWith('brakes'))continue
      const d=displace(id,x,y,z,key)
      if(!d.some(Boolean))continue
      deform(a,n,i,id,key,d,displace)
    }
  }
}
