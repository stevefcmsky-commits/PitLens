import * as T from 'three'

type RubberState={rest:T.Matrix4,normal:T.Matrix3,treadOnly:boolean,drive:T.Vector4,centre:T.Vector3}
const finishes=new WeakMap<T.MeshStandardMaterial,RubberState>()
const wheelRubber=new WeakMap<T.Object3D,T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]>()
const bounded=(n:number)=>Math.max(0,Math.min(1,n))
export const tyreMaterial=(name:string)=>/tyre|sidewall|tread|tire|slick|rubber/i.test(name)
let tile:T.DataTexture|undefined
// One small, mipmapped texture replaces per-pixel noise hashing. Both
// channels are neutral, deterministic micrograin (no wear or markings).
function rubberTile(){
  if(tile)return tile
  const size=256,random=new Uint8Array(size*size),rgba=new Uint8Array(size*size*4)
  let seed=0x43f9bc1d
  for(let i=0;i<random.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;random[i]=seed&255}
  // Two independent, seamless interpolated lattices encode millimetre-scale
  // granules and broader rubber-density variation. Keep the original R/G
  // micro channels exactly unchanged for the showroom's brand-new slicks.
  const field=(x:number,y:number,cell:number,offset:number)=>{
    const n=size/cell,ix=Math.floor(x/cell),iy=Math.floor(y/cell)
    let a=x/cell-ix,b=y/cell-iy;a=a*a*(3-2*a);b=b*b*(3-2*b)
    const get=(dx:number,dy:number)=>random[(((iy+dy)%n)*n+(ix+dx)%n+offset)%random.length]
    return Math.round((get(0,0)*(1-a)+get(1,0)*a)*(1-b)+(get(0,1)*(1-a)+get(1,1)*a)*b)
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,j=i*4
    rgba[j]=Math.round((random[i]*2+random[y*size+(x+1)%size]+random[((y+1)%size)*size+x])/4)
    rgba[j+1]=random[i];rgba[j+2]=field(x,y,8,913);rgba[j+3]=field(x,y,32,7341)
  }
  tile=new T.DataTexture(rgba,size,size,T.RGBAFormat)
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter
  tile.generateMipmaps=true;tile.anisotropy=2;tile.needsUpdate=true
  return tile
}

// A dry slick is not a glossy plastic cylinder. Keep original livery/UVs and
// normal textures, then add a shallow, stationary rubber microfinish in the
// original car-space rest coordinates. Derivative filtering prevents shimmer
// as the wheels rotate or are viewed from a distance.
function configure(mat:T.MeshStandardMaterial,state:RubberState,compound?:T.Color,tread?:{center:T.Vector3,kind:number}){
  finishes.set(mat,state)
  mat.userData.rubberFinish=true
  mat.metalness=0
  mat.roughness=state.treadOnly?.76:.66
  mat.envMapIntensity=1.20
  mat.emissive.setRGB(.0025,.0027,.003)
  mat.userData.emission=mat.emissive.clone()
  mat.customProgramCacheKey=()=>`rubber-finish-v6-race-${state.treadOnly?'tread':'mixed'}-${compound?'compound':'stock'}-${tread?.kind??0}`
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rubberRest={value:state.rest}
    shader.uniforms.rubberNormal={value:state.normal}
    shader.uniforms.rubberTile={value:rubberTile()}
    shader.uniforms.rubberDrive={value:state.drive}
    shader.uniforms.rubberCentre={value:state.centre}
    if(compound)shader.uniforms.compound={value:compound}
    if(tread)shader.uniforms.wetCentre={value:tread.center}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 vRubberRest; varying vec3 vRubberNormal;
      uniform mat4 rubberRest; uniform mat3 rubberNormal;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vRubberRest=(rubberRest*vec4(transformed,1.)).xyz;
        vRubberNormal=normalize(rubberNormal*normal);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vRubberRest; varying vec3 vRubberNormal;
      ${compound?'uniform vec3 compound;':''}
      ${tread?'uniform vec3 wetCentre;':''}
      uniform sampler2D rubberTile;
      uniform vec4 rubberDrive; uniform vec3 rubberCentre;
      vec2 rubberSample(vec3 q,vec3 n){
        vec3 w=abs(normalize(n));w*=w;w/=max(.0001,w.x+w.y+w.z);
        vec3 uv=q*1.72;
        vec2 grainTex=texture2D(rubberTile,uv.yz).rg*w.x+texture2D(rubberTile,uv.xz).rg*w.y+texture2D(rubberTile,uv.xy).rg*w.z;
        return (grainTex-.5)*2.;
      }
      vec3 rubberRelief(vec3 n,float h,vec3 p){
        vec3 dx=dFdx(p),dy=dFdy(p),a=cross(dy,n),b=cross(n,dx);
        float det=dot(dx,a);
        return normalize(max(1.e-8,abs(det))*n-sign(det)*(dFdx(h)*a+dFdy(h)*b));
      }`)
      .replace('#include <map_fragment>',`#include <map_fragment>
        // Warm/cool light reveals the microtexture, not a painted tread pattern.
        float peak=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
        float low=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
        float ink=max(smoothstep(.075,.27,peak),smoothstep(.026,.13,peak-low));
        float bare=1.-ink;
        vec3 q=vRubberRest;
        float side=${state.treadOnly?'0.':'smoothstep(.35,.86,abs(normalize(vRubberNormal).z))'};
        // New moulded slick: no scuffs, marbling, dust or rubber pickup.
        vec2 grainSample=rubberSample(q,vRubberNormal);
        float grain=grainSample.x;
        float micro=grainSample.y;
        float textureVariation=grain*.055+micro*.025;
        float racing=rubberDrive.x;
        float wear=rubberDrive.y,wet=rubberDrive.z,scrub=rubberDrive.w;
        vec3 wheelPosition=q-rubberCentre;
        float radialAngle=atan(wheelPosition.y,wheelPosition.x);
        float widthCoordinate=wheelPosition.z;
        // Cylindrical coordinates follow the tyre through wheel spin. The
        // two independent bands break the repeated procedural look without
        // drawing false grooves on a dry slick. The longer circumferential
        // variation describes the abraded tread, not painted stripes.
        float treadFace=1.-side;
        float raceGrain=0.,raceDensity=0.,raceBuff=0.;
        if(racing>.5){
          vec2 uv=vec2(widthCoordinate*2.7,radialAngle*.88);
          vec4 rubber=texture2D(rubberTile,uv);
          raceGrain=(rubber.b-.5)*2.;
          raceDensity=(rubber.a-.5)*2.;
          raceBuff=(texture2D(rubberTile,vec2(widthCoordinate*3.8+.37,radialAngle*.18+.61)).b-.5)*2.;
        }
        float groove=0.;
        ${tread?`vec3 wheel=q-wetCentre;
        float circumference=atan(wheel.y,wheel.x);
        float across=abs(wheel.z);
        // Directional V-shaped drainage with a staggered branch pattern:
        // the blue wet tyre has broader channels than the green intermediate.
        // Stylized generic tread, not a scan of the supplier's mould.
        float pattern=circumference*${tread.kind===2?'18.':'16.'}+across*${tread.kind===2?'46.':'33.'}+sin(across*${tread.kind===2?'18.':'21.'})*.63;
        float slot=abs(sin(pattern));
        float aaWidth=max(.025,fwidth(slot));
        float channels=1.-smoothstep(${tread.kind===2?'.24':'.13'}-aaWidth,${tread.kind===2?'.42':'.25'}+aaWidth,slot);
        float outside=smoothstep(.075,.14,across);
        float branch=1.-smoothstep(${tread.kind===2?'.15':'.08'}-aaWidth,${tread.kind===2?'.30':'.17'}+aaWidth,abs(sin(pattern+.95+across*${tread.kind===2?'17.':'26.'})));
        float rail=1.-smoothstep(${tread.kind===2?'.009':'.004'},${tread.kind===2?'.016':'.009'},abs(across-${tread.kind===2?'.055':'.074'}));
        groove=treadFace*clamp(max(channels,branch*outside*.82)+rail*.70,0.,1.);
        diffuseColor.rgb*=1.-bare*groove*.73;`:''}
        diffuseColor.rgb*=1.+bare*textureVariation;
        diffuseColor.rgb+=bare*vec3(.0027,.0029,.0032)*(1.+.10*grain);
        // Visual reference: Pirelli 2026 tyre announcement and photography (no imported assets):
        // https://press.pirelli.com/pirelli-reveals-2026-f1-tyres-a-fresh-logo-design-and-new-compounds/
        // Pirelli slicks remain neutral charcoal on the ground-contact
        // crown while their moulded sidewalls are darker and satiny.
        // Moderate, non-directional density grain is visible in the cockpit
        // without looking sandpaper-coated; wear only slowly increases it.
        float shoulder=smoothstep(.12,.4,side)*(1.-smoothstep(.56,.90,side));
        float contactTone=.0185+.0045*raceDensity+.0032*raceGrain+.0022*raceBuff;
        float wearTone=wear*(.0038+.0025*max(0.,raceDensity))+scrub*.0016;
        vec3 rubberTone=vec3(contactTone+wearTone)*vec3(.98,1.,1.025);
        float materialBand=treadFace*(1.-.76*groove);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.72+rubberTone*materialBand+vec3(.0048)*shoulder,bare*racing);

        ${compound?`float printed=smoothstep(.080,.29,max(diffuseColor.r,diffuseColor.g));
          diffuseColor.rgb=mix(diffuseColor.rgb,compound*max(diffuseColor.r,diffuseColor.g),printed);`:''}
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // Sidewalls catch a satin rim light; the dry contact surface stays matte.
        roughnessFactor=mix(roughnessFactor,clamp(mix(.74,.62,side)+grain*.036+micro*.018,.51,.91),bare);
        float trackRoughness=clamp(mix(.89,.70,side)+.038*raceGrain+.018*raceDensity+.018*wear-.21*wet*treadFace+.06*groove,.51,.96);
        roughnessFactor=mix(roughnessFactor,trackRoughness,bare*racing);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float raceRelief=racing*treadFace*(.00023*raceGrain+.00012*raceDensity+.00012*raceBuff)*(1.+wear*.5);
        float h=bare*(grain*.000055+micro*.000018-groove*.0024+raceRelief);
        normal=rubberRelief(normal,h,-vViewPosition);
      `)
  }
  mat.needsUpdate=true
}
export function finishRubber(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
  const mat=mesh.material
  if(!tyreMaterial(mat.name))return false
  mesh.updateWorldMatrix(true,false)
  // Car.init runs with an identity root, before axle spin/steer/suspension.
  const rest=mesh.matrixWorld.clone()
  configure(mat,{rest,normal:new T.Matrix3().getNormalMatrix(rest),treadOnly:/tread|slick/i.test(mat.name)&&!/sidewall|tyre_sides|tire_sides/i.test(mat.name),drive:new T.Vector4(0,0,0,0),centre:new T.Vector3()})
  return true
}
export function inheritRubberFinish(original:T.MeshStandardMaterial,mat:T.MeshStandardMaterial,compound?:T.Color,tread?:{center:T.Vector3,kind:number}){
  const state=finishes.get(original)
  if(!state)return false
  configure(mat,state,compound,tread)
  return true
}

/** Update just the on-track material uniforms. A fitted compound inherits
 * its source state, so changing tyre never changes geometry or marks and
 * returning to the studio disables all drive-specific effects. */
export function driveRubber(wheels:readonly {pivot:T.Group}[],tyres?:readonly {front:boolean,side:number,wear:number,scrub:number}[],wet=0,active=true){
  for(const {pivot} of wheels){
    let meshes=wheelRubber.get(pivot)
    if(!meshes){meshes=[];pivot.traverse(o=>{if(o instanceof T.Mesh&&tyreMaterial(o.material.name))meshes!.push(o as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>)});wheelRubber.set(pivot,meshes)}
    const tyre=tyres?.find(w=>w.front===(pivot.position.x<0)&&w.side===Math.sign(pivot.position.z))
    for(const mesh of meshes){
      const state=finishes.get(mesh.material)
      if(!state)continue
      state.centre.copy(pivot.position)
      state.drive.set(active?1:0,active?bounded(tyre?.wear??0):0,active?bounded(wet):0,active?bounded(tyre?.scrub??0):0)
    }
  }
}
