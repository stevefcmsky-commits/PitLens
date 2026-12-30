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

// Back-to-front integration along the dominant view axis. The actual car's
// depth buffer cuts each layer, including the gaps under wings and suspension.
const vertex=`
uniform float slices,band;
varying vec3 world;
varying float thickness;
void main(){
  bool allCar=band<0.;
  float dz=allCar?1.23:.18;
  vec3 center=vec3(-.28,1.12,allCar?0.:band*.405);
  vec3 box=vec3(4.46,1.12,dz);
  // At high zoom the eye can be nearer the wing than the tunnel centre.
  // Choose the slicing axis from the viewing direction, not that centre.
  vec3 v=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
  vec3 a=abs(v);
  vec2 p=position.xy;
  float s=(float(gl_InstanceID)+.5)*2./slices-1.;
  vec3 local;
  bool edgeOn=allCar || a.z<.16;
  if(a.x>a.y && a.x>a.z && edgeOn){
    local=vec3(s*sign(v.x),p.y,p.x);
    thickness=2.*box.x/(slices*a.x);
  }else if(a.y>a.z && edgeOn){
    local=vec3(p.x,s*sign(v.y),p.y);
    thickness=2.*box.y/(slices*a.y);
  }else{
    local=vec3(p,s*sign(v.z));
    thickness=2.*box.z/(slices*max(a.z,.32));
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
varying float thickness;
float n(vec3 p){return texture(turbulence,(p+.5)/64.).r-.5;}
void main(){
  float x=world.x,y=world.y,z=world.z;
  float side=abs(z);
  float windowX=smoothstep(-4.73,-3.56,x)*(1.-smoothstep(3.12,4.17,x));
  if(opacity<=.001)discard;
  float mask=windowX*smoothstep(0.,.067,y);
  if(band<0.)mask*=1.-smoothstep(.85,1.23,side);
  if(mask<.002)discard;
  vec4 tracer=parcel(world);
  mask*=tracer.r;
  if(mask<.002)discard;
  float wake=smoothstep(1.45,3.98,x);
  float upstream=1.-smoothstep(-3.45,-1.3,x);
  float fast=air*(1.-wake*.78);
  float height=tracer.g*2.4;
  float travel=x+(tracer.b-.5)*3.;
  float u=travel-phase;
  float t=age*.19;
  // Warp a continuous density field in moving flow coordinates. Aligned,
  // stretched structures upstream develop into a more diffuse wake aft.
  vec3 p=vec3(u*1.13,height*(2.6+2.1*fast),z*.64);
  vec3 warp=vec3(n(p+vec3(t,0.,-t)),n(p.yzx+vec3(9.,t,-t)),n(p.zxy+vec3(21.,0.,t)));

  float shear=1.75-.92*fast+.47*wake;
  vec3 q=p+shear*warp;
  float big=n(q+vec3(3.,-t*.66,t));
  vec3 r=q*2.19+vec3(t*.86,big*.89,0.);
  float mid=n(r);
  float fine=n(r*2.24+warp+vec3(0.,t,mid))+.48*n(r*4.57+vec3(mid,-t,0.));
  float billow=.88*big+.58*mid+.28*fine+.72*warp.y;
  float fill=smoothstep(.55,3.8,density);
  float h=height+(.59-.43*fast)*billow;
  float ceiling=mix(1.16,1.06,air)+.31*fill+wake*.33+(1.38-.91*fast)*warp.x;
  float body=1.-smoothstep(ceiling-.5,ceiling+.26,h);
  if(body<.002)discard;
  float eddy=.5+.5*sin(18.*height+warp.y*3.+.9*mid);
  float ribbons=mix(1.,.44+eddy*.92,fast*(.66+.34*upstream));
  float concentration=smoothstep(-.14,.49,billow+.15+.075*fill-.12*h);
  float extent=mix(.026+.073*fill,1.18,concentration)*ribbons;
  float silhouette=smoothstep(-3.05,-2.36,x)*(1.-smoothstep(2.13,2.86,x));
  float nearSide=smoothstep(-.08,.67,z*clamp(cameraPosition.z,-1.,1.));
  // Leave a sight line into the display while the far side fills with smoke.
  float foreground=silhouette*nearSide*(1.-smoothstep(.74,1.26,y));
  // Cut away only the near-side veil for a clear look at the moving flap.
  float wing=smoothstep(1.48,1.93,x)*(1.-smoothstep(2.54,3.06,x));
  foreground=max(foreground,inspectWing*wing*nearSide*(1.-smoothstep(1.08,1.43,y)));
  float edgeLight=1.-(.84+.09*fill)*foreground;
  float volume=body*extent*mask*opacity*density*edgeLight;
  float sigma=band<0.?2.55:9.;
  float alpha=1.-exp(-volume*thickness*sigma);
  // Softer shadows in dense folds, bright edges on the lit side of a curl.
  float shadow=n(q+vec3(2.85,.35,t)-vec3(0.,t*.66,0.));
  float light=clamp(.875+.64*(big-shadow)+.17*mid+.085*fine+.08*h-.096*body,.42,1.045);
  gl_FragColor=vec4(vec3(.934,.964,1.)*light,alpha);
}`

export function cloud(parcels:{value:T.Texture|null},band:number,uniforms:SmokeInputs,turbulence:T.Data3DTexture,inspectWing:{value:number}){
  const quad=new T.PlaneGeometry(2,2)
  const g=new T.InstancedBufferGeometry()
  g.setIndex(quad.index);g.setAttribute('position',quad.attributes.position)
  g.instanceCount=band>=0?10:22
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:{...uniforms,inspectWing,parcels,turbulence:{value:turbulence},band:{value:band},slices:{value:g.instanceCount}},
    transparent:true,side:T.DoubleSide,depthWrite:false})
  material.forceSinglePass=true
  const mist=new T.Mesh(g,material)
  mist.frustumCulled=false
  // Optical depth is integrated over the full thickness even at lower tiers.
  const counts=band>=0?[10,8,6]:matchMedia('(pointer:coarse)').matches?[18,14,10]:[22,16,12]
  mist.userData.slices=counts
  return mist
}
