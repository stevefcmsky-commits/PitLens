import * as T from 'three'
import {atlas} from './transport.ts'
import type {SmokeInputs} from './smoke.ts'

function volume(data:Uint8Array,w:number,h:number,d:number){
  const texture=new T.Data3DTexture(data,w,h,d)
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}
export function noiseVolume(){
  const size=64,data=new Uint8Array(size**3)
  let state=827
  for(let i=0;i<data.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    data[i]=state>>>24
  }
  const map=volume(data,size,size,size)
  map.format=T.RedFormat
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping
  return map
}

// Back-to-front integration, with the car's actual depth buffer clipping the
// volume. Keep the measured parcel volume intact; beyond it only continue the
// boundary tracer appearance. The long visual corridor stays outside the
// normal orbit/zoom framing, rather than ending at the numerical grid walls.
export const cloudExtent=32,cloudExtensionSlices=4
const vertex=`
uniform float slices,band;
varying vec3 world;
varying vec3 normalAxis;
varying float thickness;
void main(){
  bool allCar=band<0.;
  float dz=allCar?1.43:.18;
  vec3 center=vec3(0.,1.12,allCar?0.:band*.405);
  vec3 box=vec3(${cloudExtent.toFixed(1)},1.12,dz);
  vec3 v=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
  vec3 a=abs(v);
  vec2 p=position.xy;
  float id=float(gl_InstanceID),extra=${cloudExtensionSlices.toFixed(1)};
  bool edgeOn=allCar || a.z<.16;
  vec3 local;
  if(a.x>a.y && a.x>a.z && edgeOn){
    // Preserve the full core sampling budget when looking down the tunnel.
    // The visual-only approach/exit use a few extra, separately spaced slabs.
    float k=v.x>0.?id:slices+2.*extra-1.-id;
    float lo,hi,i,count;
    if(k<extra){lo=-box.x;hi=-4.8;i=k;count=extra;}
    else if(k<extra+slices){lo=-4.8;hi=4.8;i=k-extra;count=slices;}
    else{lo=4.8;hi=box.x;i=k-extra-slices;count=extra;}
    // An orbiting/zooming camera may enter the corridor. Clip the slab
    // intervals at the eye rather than letting a full near slab pop into view.
    if(v.x>0.)hi=min(hi,cameraPosition.x-.045);
    else lo=max(lo,cameraPosition.x+.045);
    if(hi<=lo){world=vec3(0.);normalAxis=vec3(1.,0.,0.);thickness=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
    local=vec3(mix(lo,hi,(i+.5)/count)/box.x,p.y,p.x);
    normalAxis=vec3(1.,0.,0.);
    thickness=(hi-lo)/count;
  }else{
    // The extra longitudinal slabs cost nothing in side/top views.
    if(id>=slices){world=vec3(0.);normalAxis=vec3(0.,0.,1.);thickness=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
    float s=(id+.5)*2./slices-1.;
    if(a.y>a.z && edgeOn){
      local=vec3(p.x,s*sign(v.y),p.y);
      normalAxis=vec3(0.,1.,0.);
      thickness=2.*box.y/slices;
    }else{
      local=vec3(p,s*sign(v.z));
      normalAxis=vec3(0.,0.,1.);
      thickness=2.*box.z/slices;
    }
  }
  world=center+local*box;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
}`
const fragment=`
precision highp sampler3D;
uniform sampler3D turbulence;
uniform float age,phase,blend,air,opacity,density,band,inspectWing;
${atlas}
varying vec3 world;
varying vec3 normalAxis;
varying float thickness;
float n(vec3 p){return texture(turbulence,(p+.5)/64.).r-.5;}
void main(){
  if(opacity<=.001||thickness<=0.)discard;
  float x=world.x,y=world.y,z=world.z;
  float outside=smoothstep(0.,3.,max(0.,abs(x)-4.78));
  float windowX=1.-smoothstep(${(cloudExtent-4).toFixed(1)},${cloudExtent.toFixed(1)},abs(x));
  float mask=windowX*smoothstep(.01,.12,y);
  if(mask<.002)discard;
  // The atlas clamps at its physical boundary. Extended fog only continues
  // the edge parcels and the same moving noise; no solver samples are added.
  vec4 tracer=parcel(world);
  mask*=tracer.r;
  if(mask<.002)discard;
  vec3 ray=normalize(cameraPosition-world);
  float axial=smoothstep(.28,.96,abs(ray.x));
  float wake=smoothstep(1.25,5.4,x);
  float height=mix(tracer.g*2.4,y,.22+.59*wake);
  float u=x+(tracer.b-.5)*3.*mix(.92,.30,wake)-phase;
  float t=age*.17;
  // Three-dimensional warped noise, elongated along the local flow. No
  // periodic horizontal ribbon term: look into the cloud, not at white cards.
  // Keep the streamwise frequency constant. Multiplying elapsed travel by a
  // spatially varying frequency creates increasingly tight crosswise bands.
  vec3 p=vec3(u*1.24,height*mix(2.8,4.4,air),z*mix(2.7,4.5,air));
  vec3 warp=vec3(n(p*.64+vec3(t,0.,-t)),n(p.yzx*.64+vec3(9.,t,-t)),n(p.zxy*.64+vec3(21.,0.,t)));
  vec3 q=p+(1.25+.81*wake)*warp;
  float broad=n(q*.71+vec3(3.,-t*.65,t));
  float medium=n(q*1.93+vec3(t*.78,broad*.8,0.));
  float fine=n(q*4.37+warp+vec3(0.,t,medium));
  float billow=.72*broad+.36*medium+.16*fine;
  float fill=smoothstep(.25,4.,density);
  // Soft irregular outline in cross-section and separately visible wisps
  // inside it; mild entrainment behind the car is only an illustrative texture.
  float ceiling=1.04+.28*wake+.22*fill+.38*warp.y;
  float body=1.-smoothstep(ceiling-.39,ceiling+.35,y);
  if(band<0.)body*=1.-smoothstep(.55+.12*wake,.99+.15*wake,abs(z+.19*warp.z));
  if(body<.002)discard;
  float cloud=smoothstep(-.11,.19,billow+.04*fill);
  float whorl=smoothstep(-.13,.20,medium+.23*broad+.19*fine);
  float wisps=(.055*cloud+.87*cloud*cloud)*(.53+.47*whorl);
  // Legibility normalisation belongs only to the display. Looking along a
  // long fog column shouldn't saturate the model; side views retain contrast.
  float densityGain=density/(1.+.22*density);
  float nearSide=smoothstep(-.08,.63,z*clamp(cameraPosition.z,-1.,1.)+max(ray.y,0.)*.38);
  float silhouette=smoothstep(-3.12,-2.56,x)*(1.-smoothstep(2.20,2.94,x));
  float wing=smoothstep(1.48,1.93,x)*(1.-smoothstep(2.54,3.06,x));
  float foreground=max(silhouette,inspectWing*wing)*nearSide*(1.-smoothstep(.85,1.49,y));
  float clarity=1.-foreground*.58;
  float extension=mix(1.,mix(.74,.27,axial),outside);
  // Correct distance per ray, not per camera axis. Fade wisps near the eye
  // rather than painting a large opaque sheet across a close-up.
  float lensFade=smoothstep(.22,1.40,length(cameraPosition-world));
  float path=thickness/max(.32,abs(dot(ray,normalAxis)));
  float sigma=mix(band<0.?2.3:5.2,band<0.?.43:1.16,axial);
  float volume=body*wisps*mask*opacity*densityGain*clarity*extension*lensFade;
  float alpha=1.-exp(-volume*path*sigma);
  float light=clamp(.81+.61*broad+.31*medium+.12*fine+.13*y,.54,1.05);
  gl_FragColor=vec4(vec3(.94,.965,1.)*light,alpha);
}`
export function cloud(parcels:{value:T.Texture|null},band:number,uniforms:SmokeInputs,turbulence:T.Data3DTexture,inspectWing:{value:number}){
  const quad=new T.PlaneGeometry(2,2)
  const g=new T.InstancedBufferGeometry()
  g.setIndex(quad.index);g.setAttribute('position',quad.attributes.position)
  const layers=band>=0?10:22
  g.instanceCount=layers+cloudExtensionSlices*2
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:{...uniforms,inspectWing,parcels,turbulence:{value:turbulence},band:{value:band},slices:{value:layers}},
    transparent:true,side:T.DoubleSide,depthWrite:false})
  material.forceSinglePass=true
  const mist=new T.Mesh(g,material)
  mist.frustumCulled=false
  // Optical depth is integrated over the full thickness even at lower tiers.
  const counts=band>=0?[10,8,6]:matchMedia('(pointer:coarse)').matches?[18,14,10]:[22,16,12]
  mist.userData.slices=counts
  return mist
}
