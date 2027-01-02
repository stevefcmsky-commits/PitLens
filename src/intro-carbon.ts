import * as T from 'three'
type Standard=T.MeshStandardMaterial
type Fade={value:number}

// A real 2-over/2-under twill: alternating flattened bundles with minute
// ridges, anti-aliased down to a satin composite at long viewing distances.
// Coordinates are measured in metres in the unassembled car's rest frame.
const weaveGLSL=`
vec2 introTwill(vec2 uv) {
  vec2 p=uv*285.;
  vec2 cell=floor(p);
  vec2 f=fract(p)-.5;
  float up=step(1.5,mod(cell.x-cell.y+4000.,4.));
  float bandX=max(0.,1.-4.*f.y*f.y);
  float bandY=max(0.,1.-4.*f.x*f.x);
  float rib=mix(sqrt(bandX),sqrt(bandY),up);
  float twill=mix(.85,1.15,up);
  float filaments=mix(cos(f.y*36.),cos(f.x*36.),up);
  float coverage=1.-smoothstep(.5,2.0,max(length(dFdx(p)),length(dFdy(p))));
  return vec2(mix(.5,rib,coverage),(twill-1.+.13*filaments)*coverage);
}
vec2 introComposite(vec3 p){
  vec3 n=abs(normalize(cross(dFdx(p),dFdy(p))));
  n=pow(max(n,vec3(.001)),vec3(7.0));n/=n.x+n.y+n.z;
  return introTwill(p.zy)*n.x+introTwill(p.xz)*n.y+introTwill(p.xy)*n.z;
}
vec3 introRelief(vec3 n,float h,vec3 viewPos){
  vec3 dx=dFdx(viewPos),dy=dFdy(viewPos);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  return normalize(max(1e-8,abs(det))*n-sign(det)*(dFdx(h)*a+dFdy(h)*b));
}`

export function isCarbonFinish(m:Standard){
  return /carbon|cfrp|fibre|fiber/i.test(m.name)&&!/friction|brake|sw_carbon/i.test(m.name)
}
function restTransform(mesh:T.Mesh,root:T.Group){
  mesh.updateWorldMatrix(true,false);root.updateWorldMatrix(true,false)
  return new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld)
}
function addWeave(mesh:T.Mesh,root:T.Group,m:Standard,fade:Fade,exposed=false){
  const rest=restTransform(mesh,root)
  m.customProgramCacheKey=()=>exposed?'intro-carbon-exposed-v3':'intro-carbon-twill-v3'
  m.onBeforeCompile=shader=>{
    shader.uniforms.introRest={value:rest};shader.uniforms.introAmount=fade
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vIntroRest; uniform mat4 introRest;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvIntroRest=(introRest*vec4(transformed,1.)).xyz;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vIntroRest; uniform float introAmount;\n'+weaveGLSL)
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 twill=introComposite(vIntroRest);
        ${exposed?`float gold=step(diffuseColor.b*1.42,diffuseColor.g)*step(diffuseColor.g*.95,diffuseColor.r)*step(diffuseColor.r,diffuseColor.g*2.1)*step(.075,diffuseColor.g);
        float zone=step(-.75,vIntroRest.x)*step(vIntroRest.x,.20)*step(.15,abs(vIntroRest.z))*step(-.13,vIntroRest.y)*step(vIntroRest.y,.63);
        float coat=gold*zone;`:`float peak=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
        float coat=introAmount*(1.-smoothstep(.14,.31,peak));`}
        vec3 fibre=vec3(.019,.021,.024)*(.72+.94*twill.x+.85*twill.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,fibre,coat*${exposed?'1.':'0.83'});
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,clamp(.26+.13*twill.x+.065*twill.y,.20,.46),coat);
      `)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.12,coat);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=introRelief(normal,coat*(twill.x-.5)*.000065,-vViewPosition);
      `)
    if(!exposed) shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat*=introAmount;
          material.clearcoatRoughness=clamp(.21+.075*twill.y,.16,.31);
        #endif
      `)
  }
}
export function carbonCoat(mesh:T.Mesh,root:T.Group,previous:Standard,fade:Fade){
  const m=new T.MeshPhysicalMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,previous)
  ;(m as unknown as {defines:Record<string,string>}).defines={STANDARD:'',PHYSICAL:''}
  m.clearcoat=.56;m.clearcoatRoughness=.21
  if(previous.userData.base instanceof T.Color)m.userData.base=previous.userData.base.clone()
  if(previous.userData.emission instanceof T.Color)m.userData.emission=previous.userData.emission.clone()
  addWeave(mesh,root,m,fade)
  return m
}
export function exposedComposite(mesh:T.Mesh,root:T.Group,m:Standard,fade:Fade){
  if(/sf25_(details|generics|decals2)/i.test(m.name))addWeave(mesh,root,m,fade,true)
}
export function finishCarbon(groups:T.Object3D[],root:T.Group,fade:Fade){
  const changes:{mesh:T.Mesh,previous:Standard,coated:T.MeshPhysicalMaterial}[]=[]
  for(const group of groups)group.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial)||!isCarbonFinish(o.material))return
    const previous=o.material,coated=carbonCoat(o,root,previous,fade)
    o.material=coated;changes.push({mesh:o,previous,coated})
  })
  return ()=>{for(const {mesh,previous,coated} of changes){mesh.material=previous;coated.dispose()}}
}
