import * as T from 'three'

type RubberState={rest:T.Matrix4,normal:T.Matrix3,treadOnly:boolean}
const finishes=new WeakMap<T.MeshStandardMaterial,RubberState>()
export const tyreMaterial=(name:string)=>/tyre|sidewall|tread|tire|slick|rubber/i.test(name)
let tile:T.DataTexture|undefined
// One small, mipmapped texture replaces per-pixel noise hashing. Both
// channels are neutral, deterministic micrograin (no wear or markings).
function rubberTile(){
  if(tile)return tile
  const size=256,random=new Uint8Array(size*size),rgba=new Uint8Array(size*size*4)
  let seed=0x43f9bc1d
  for(let i=0;i<random.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;random[i]=seed&255}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,j=i*4
    rgba[j]=Math.round((random[i]*2+random[y*size+(x+1)%size]+random[((y+1)%size)*size+x])/4)
    rgba[j+1]=random[i];rgba[j+2]=128;rgba[j+3]=255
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
  mat.customProgramCacheKey=()=>`rubber-finish-v5-new-${state.treadOnly?'tread':'mixed'}-${compound?'compound':'stock'}-${tread?.kind??0}`
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rubberRest={value:state.rest}
    shader.uniforms.rubberNormal={value:state.normal}
    shader.uniforms.rubberTile={value:rubberTile()}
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
        float groove=0.;
        ${tread?`vec3 wheel=q-wetCentre;
        float circumference=atan(wheel.y,wheel.x);
        float across=abs(wheel.z);
        float slots=abs(sin(circumference*${tread.kind===2?'20.':'15.'}+across*${tread.kind===2?'26.':'17.'}+sin(across*23.)*.65));
        float channels=1.-smoothstep(.10,.27,slots);
        float centreRail=1.-smoothstep(.005,.014,abs(across-.045));
        groove=(1.-side)*clamp(channels*.82+centreRail*.72,0.,1.);
        diffuseColor.rgb*=1.-bare*groove*.73;`:''}
        diffuseColor.rgb*=1.+bare*textureVariation;
        diffuseColor.rgb+=bare*vec3(.0027,.0029,.0032)*(1.+.10*grain);
        ${compound?`float printed=smoothstep(.080,.29,max(diffuseColor.r,diffuseColor.g));
          diffuseColor.rgb=mix(diffuseColor.rgb,compound*max(diffuseColor.r,diffuseColor.g),printed);`:''}
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // Sidewalls catch a satin rim light; the dry contact surface stays matte.
        roughnessFactor=mix(roughnessFactor,clamp(mix(.74,.62,side)+grain*.036+micro*.018,.51,.91),bare);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float h=bare*(grain*.000055+micro*.000018-groove*.0019);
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
  configure(mat,{rest,normal:new T.Matrix3().getNormalMatrix(rest),treadOnly:/tread|slick/i.test(mat.name)&&!/sidewall|tyre_sides|tire_sides/i.test(mat.name)})
  return true
}
export function inheritRubberFinish(original:T.MeshStandardMaterial,mat:T.MeshStandardMaterial,compound?:T.Color,tread?:{center:T.Vector3,kind:number}){
  const state=finishes.get(original)
  if(!state)return false
  configure(mat,state,compound,tread)
  return true
}
