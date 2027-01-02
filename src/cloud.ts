import * as T from 'three'
import {atlas} from './transport.ts'
import type {SmokeInputs} from './smoke.ts'

// Geometry and diagnostics occupy the original computed domain. Outside it
// only an illustrative unobstructed approach/outlet is displayed.
export const cloudExtent=32
const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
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

// A ray through a continuous 3D extinction field, not stacks of transparent
// cards. Clip the ray to opaque geometry's measured camera depth. As the
// camera rotates, the very same noise and advected parcels keep their shape.
const fragment=`
precision highp sampler3D;
uniform sampler3D turbulence;
uniform sampler2D depthMap;
uniform mat4 inverseProjection,worldMatrix;
uniform vec3 eye;
uniform float age,phase,air,opacity,density,band,inspectWing,steps;
${atlas}
varying vec2 vUv;
float n(vec3 p){return texture(turbulence,(p+.5)/64.).r-.5;}
vec3 densityAt(vec3 p){
  float x=p.x,y=p.y,z=p.z;
  float windowX=1.-smoothstep(${(cloudExtent-4).toFixed(1)},${cloudExtent.toFixed(1)},abs(x));
  float mask=windowX*smoothstep(.01,.14,y)*(1.-smoothstep(1.65,2.15,y));
  vec4 tracer=parcel(p);
  mask*=tracer.r;
  if(mask<.002)return vec3(0.);
  float wake=smoothstep(1.25,5.4,x);
  // Keep a continuous world-space frequency. Parcel-lag shifts individual
  // billows, but never stretches a temporal frequency into crosswise bands.
  float u=x+(tracer.b-.5)*2.1*mix(.85,.4,wake)-phase;
  float h=mix(y,tracer.g*2.4,.30*(1.-wake));
  float t=age*.16;
  vec3 q=vec3(u*1.15,h*3.2,z*3.0);
  vec3 warp=vec3(n(q*.63+vec3(t,0.,-t)),n(q.yzx*.63+vec3(9.,t,-t)),n(q.zxy*.63+vec3(21.,0.,t)));
  q+=(1.35+.60*wake)*warp;
  float broad=n(q*.73+vec3(3.,-t*.52,t));
  float medium=n(q*1.91+vec3(.72*t,broad*.9,0.));
  float billow=.76*broad+.39*medium;
  float fill=smoothstep(.25,4.,density);
  // Irregular but continuous soft cross-section; this outlines a fog
  // plume, not a rectangular sheet or cylinders glued to the camera.
  float ceiling=1.07+.28*wake+.19*fill+.40*warp.y;
  float body=1.-smoothstep(ceiling-.32,ceiling+.35,y);
  if(band<0.)body*=1.-smoothstep(.56+.10*wake,1.1+.11*wake,abs(z+.22*warp.z));
  else body*=1.-smoothstep(.065,.24,abs(z-band*.405+.026*warp.z));
  float cloud=smoothstep(-.16,.18,billow+.018*fill);
  float wisps=.09*cloud+.88*cloud*cloud;
  float light=clamp(.68+.67*broad+.31*medium+.12*y,.42,.99);
  return vec3(mask*body*wisps,light,wake);
}
void main(){
  if(opacity<=.001){gl_FragColor=vec4(0.);return;}
  vec4 farP=inverseProjection*vec4(vUv*2.-1.,1.,1.);
  vec3 ray=normalize((worldMatrix*vec4(farP.xyz/farP.w,0.)).xyz);
  float zCenter=band<0.?0.:band*.405;
  float zRadius=band<0.?1.43:.26;
  vec3 low=vec3(-${cloudExtent.toFixed(1)},.01,zCenter-zRadius);
  vec3 high=vec3(${cloudExtent.toFixed(1)},2.2,zCenter+zRadius);
  vec3 inv=1./(sign(ray)*max(abs(ray),vec3(.00001))+vec3(equal(ray,vec3(0.)))*.00001);
  vec3 a=(low-eye)*inv,b=(high-eye)*inv;
  vec3 first=min(a,b),last=max(a,b);
  float nearT=max(.035,max(max(first.x,first.y),first.z));
  float farT=min(min(last.x,last.y),last.z);
  float z=texture2D(depthMap,vUv).r;
  // Unproject actual scene depth rather than guessing from the voxel shape.
  if(z<.999999){
    vec4 clip=inverseProjection*vec4(vUv*2.-1.,z*2.-1.,1.);
    farT=min(farT,length(clip.xyz/clip.w)-.015);
  }
  if(farT<=nearT){gl_FragColor=vec4(0.);return;}
  float axial=smoothstep(.28,.96,abs(ray.x));
  float densityGain=density/(1.+.25*density);
  float sigma=mix(band<0.?2.55:4.8,band<0.?.31:.64,axial);
  float dt=(farT-nearT)/steps;
  vec4 accum=vec4(0.);
  // Small, fixed spatial jitter avoids a banded ray integral. It does not
  // flicker while the fan is paused or when the camera sits still.
  float seed=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
  for(int i=0;i<48;i++){
    if(float(i)>=steps||accum.a>.90)break;
    float offset=.07+.86*fract(seed+float(i)*.61803399);
    float dist=nearT+(float(i)+offset)*dt;
    vec3 p=eye+dist*ray;
    vec3 d=densityAt(p);
    float outside=smoothstep(0.,3.,max(0.,abs(p.x)-4.78));
    float extension=mix(1.,mix(.77,.30,axial),outside);
    float lensFade=smoothstep(.18,1.0,dist);
    float aStep=1.-exp(-d.x*opacity*densityGain*sigma*dt*extension*lensFade);
    vec3 tint=vec3(.91,.95,1.)*d.y;
    accum.rgb+=(1.-accum.a)*tint*aStep;
    accum.a+=(1.-accum.a)*aStep;
  }
  // Premultiplied colour is filtered correctly by the composite pass.
  gl_FragColor=accum;
}`

export class CloudVolume{
  readonly mesh:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private depthTarget=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  private fogTarget=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  private depthMaterial=new T.MeshDepthMaterial({side:T.DoubleSide})
  private quad:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  private port=new T.Vector4()
  private uniforms
  constructor(parcels:{value:T.Texture|null},band:number,uniforms:SmokeInputs,turbulence:T.Data3DTexture,inspectWing:{value:number}){
    this.uniforms={...uniforms,inspectWing,parcels,turbulence:{value:turbulence},band:{value:band},
      depthMap:{value:this.depthTarget.depthTexture},inverseProjection:{value:new T.Matrix4()},worldMatrix:{value:new T.Matrix4()},
      eye:{value:new T.Vector3()},steps:{value:40}}
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
      uniforms:this.uniforms,depthWrite:false,depthTest:false,toneMapped:false}))
    this.quad.frustumCulled=false
    this.mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      vertexShader:vertex,
      fragmentShader:'varying vec2 vUv;uniform sampler2D fog;void main(){vec4 c=texture2D(fog,vUv);if(c.a<.001)discard;gl_FragColor=vec4(c.rgb/max(c.a,.001),c.a);}',
      uniforms:{fog:{value:this.fogTarget.texture}},depthTest:false,depthWrite:false,transparent:true,toneMapped:false}))
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=8
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,tier:number,omit:T.Object3D[]){
    if(!this.mesh.visible||this.uniforms.opacity.value<=.001||!this.uniforms.parcels.value)return
    const old=renderer.getRenderTarget(),port=renderer.getViewport(this.port)
    // Full projected depth at a capped CSS resolution; the fog raymarch runs
    // below it. The expensive samples are budgeted independently from DPR.
    const area=port.z*port.w,scale=Math.min([.55,.47,.39][tier],Math.sqrt([170000,112000,72000][tier]/Math.max(1,area)))
    const w=Math.max(1,Math.round(port.z*scale)),h=Math.max(1,Math.round(port.w*scale))
    this.depthTarget.setSize(w,h);this.fogTarget.setSize(w,h)
    this.uniforms.eye.value.copy(camera.position)
    this.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
    this.uniforms.worldMatrix.value.copy(camera.matrixWorld)
    this.uniforms.steps.value=[48,40,32][tier]
    const visible=omit.map(o=>o.visible)
    const override=scene.overrideMaterial
    try{
      this.mesh.visible=false
      omit.forEach(o=>o.visible=false)
      scene.overrideMaterial=this.depthMaterial
      renderer.setRenderTarget(this.depthTarget)
      renderer.render(scene,camera)
      scene.overrideMaterial=override
      renderer.setRenderTarget(this.fogTarget)
      renderer.render(this.quad,this.camera)
    }finally{
      scene.overrideMaterial=override
      omit.forEach((o,i)=>o.visible=visible[i])
      this.mesh.visible=true
      renderer.setRenderTarget(old)
      renderer.setViewport(port)
    }
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose();this.mesh.material.dispose()
    this.quad.geometry.dispose();this.quad.material.dispose();this.depthMaterial.dispose()
    this.depthTarget.dispose();this.fogTarget.dispose()
  }
}