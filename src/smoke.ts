import * as T from 'three'
import {cell,profileSize} from './atmosphere.ts'
import type {Field} from './potential'

// The velocity solution supplies the centreline and travel time. Small-scale
// opacity variation conveys smoke diffusion; it is not a turbulence solution.
export function noiseTexture(){
  const values=new Uint8Array(256*256)
  let state=1469
  for(let i=0;i<values.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    values[i]=state>>>24
  }
  const map=new T.DataTexture(values,256,256,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
  return map
}
// Thin traces sample inlet history in travel coordinates.
export const inlet=`
uniform sampler2D supply;
float smokeAt(float distance){
  return texture2D(supply,vec2(distance/${(cell*profileSize).toFixed(2)},.5)).r;
}`
const vertex=`
attribute vec4 plume;
attribute vec3 tangent;
attribute vec3 straight;
uniform float phase,blend;
varying vec4 v;
varying float spread;
void main(){
  float u=mix(plume.x,straight.z,blend)-phase;
  float seed=plume.z;
  float x=position.x;
  float front=smoothstep(-3.2,-1.4,x);
  float wake=smoothstep(1.3,3.8,x);
  float envelope=(.052+.026*front+.115*wake+.024*smoothstep(-3.,2.,x));
  float wobble=sin(u*6.+seed*32.)+.52*sin(13.*u+seed*12.-phase*.87)+.32*sin(u*28.+seed*9.);
  vec3 pt=position;
  pt.y=mix(pt.y,straight.x,blend);
  pt.y+=wobble*(.0015+.004*front+.019*wake);
  pt.z+=sin(3.*u+seed*17.)*(.001+.012*front+.061*wake);
  vec4 p=modelViewMatrix*vec4(pt,1.);
  vec3 axis=mat3(modelViewMatrix)*vec3(tangent.x,mix(tangent.y,straight.y,blend),0.);
  vec2 normal=normalize(vec2(-axis.y,axis.x)+vec2(.00001,0.));
  p.xy+=normal*plume.y*envelope;
  gl_Position=projectionMatrix*p;
  v=vec4(u,plume.y,seed,x);
  spread=plume.w;
}`
const fragment=`
uniform float phase;
uniform float density,opacity;
${inlet}
uniform sampler2D noiseMap;
varying vec4 v;
varying float spread;
float noise(vec2 p){return texture2D(noiseMap,(p+.5)/256.).r-.5;}
void main(){
  float x=v.w,seed=v.z,y=v.y;
  float back=smoothstep(1.2,3.6,x);
  float start=smoothstep(-4.04,-3.75,x);
  float end=1.-smoothstep(3.12,4.19,x);
  float disturbed=smoothstep(-3.8,-1.36,x);
  float t=v.x;
  vec2 p=vec2(2.9*t,seed*326.+.2*phase);
  float curl=noise(p)+.5*noise(p*2.35+vec2(-.24*phase,2.56));
  float moving=(.07+.16*disturbed+.24*back)*curl;
  float transverse=y-moving;
  vec2 uv=vec2(t*5.4,transverse*1.28+seed*133.);
  float fold=noise(uv+vec2(.6*curl,phase*.19));
  float detail=noise(uv*2.6+vec2(fold,phase*.16))+.48*noise(uv*5.7+vec2(.7*fold,curl));
  float radius=.224+.11*disturbed+.135*back+.1*fold;
  float h=(transverse+fold*.14+detail*(.024+.065*back))/radius;
  float center=exp(-h*h*3.7);
  float fine=exp(-abs(h+.37+detail*.34)*7.)+.52*exp(-abs(h-.43-curl*.32)*6.);
  float mist=exp(-h*h*.63);
  float flow=.9+noise(p*1.26)*.7+.37*fold+.22*detail;
  float alpha=(.41*center+.23*fine+.23*mist)*flow;
  alpha*=start*end*spread*density*opacity*smokeAt(v.x+phase+.57)*(1.-smoothstep(.67,.99,abs(y)))*(1.-back*.31);
  gl_FragColor=vec4(vec3(.93,.962,.996),clamp(alpha,0.,.92));
}`

export type SmokeInputs={air:{value:number},age:{value:number},opacity:{value:number},supply:{value:T.DataTexture},blend:{value:number},phase:{value:number},density:{value:number},noiseMap:{value:T.DataTexture}}
export function smoke(paths:Field['paths'],straight:Field['paths'],depth:number,which:number[],strength:number,uniforms:SmokeInputs){
  const positions:number[]=[],target:number[]=[],tangents:number[]=[],attributes:number[]=[],index:number[]=[]
  for(const j of which){
    const path=paths[j],seed=j*.317+depth*.838
    const end=straight[j]
    let travel=0,travelEnd=0
    for(let i=24;i<path.length;i++){
      const [x,y,m]=path[i],a=path[i-1],b=path[Math.min(i+1,path.length-1)]
      const [xf,yf,mf]=end[i],af=end[i-1],bf=end[Math.min(i+1,end.length-1)]
      const base=positions.length/3
      travelEnd+=Math.hypot(xf-af[0],yf-af[1])/Math.max(.25,(mf+af[2])*.5)
      travel+=Math.hypot(x-a[0],y-a[1])/Math.max(.25,(m+a[2])*.5)
      for(const side of [-1,1]){
        positions.push(x,(a[1]+2*y+b[1])*.25,depth)
        target.push((af[1]+2*yf+bf[1])*.25,bf[1]-af[1],travelEnd)
        tangents.push(b[0]-a[0],b[1]-a[1],0)
        attributes.push(travel,side,seed,strength)
      }
      if(i>24)index.push(base-2,base-1,base,base,base-1,base+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('straight',new T.Float32BufferAttribute(target,3))
  g.setAttribute('tangent',new T.Float32BufferAttribute(tangents,3))
  g.setAttribute('plume',new T.Float32BufferAttribute(attributes,4))
  g.setIndex(index)
  const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,
    side:T.DoubleSide,transparent:true,depthWrite:false})
  mat.forceSinglePass=true
  return new T.Mesh(g,mat)
}

// A smoke rake at the tunnel inlet. Each nozzle meets a simulated streamline.
export function rake(points:number[][]){
  const stems=[...new Set(points.map(p=>p[1]))]
  const rack=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,16),new T.MeshStandardMaterial({
    color:0x858b95,metalness:.78,roughness:.26}),points.length*3+stems.length*3)
  const m=new T.Matrix4()
  let i=0
  for(const [y,z] of points){
    for(const [x,r,l] of [[-4.251,.012,.45],[-4.078,.02,.055],[-4.024,.008,.06]]){
      m.makeRotationZ(Math.PI/2).scale(new T.Vector3(r,l,r)).setPosition(x,y,z)
      rack.setMatrixAt(i++,m)
    }
  }
  for(const z of stems){
    const height=Math.max(...points.filter(p=>p[1]===z).map(p=>p[0]))+.045
    for(const [y,r,len] of [[height/2,.017,height],[.017,.05,.034],[height,.023,.026]]){
      m.makeScale(r,len,r).setPosition(-4.465,y,z)
      rack.setMatrixAt(i++,m)
    }
  }
  rack.instanceMatrix.needsUpdate=true
  return rack
}
