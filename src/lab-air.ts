import * as T from 'three'
import type {Grid} from './grid'
import {trace,fieldSampler,type VectorField,type Point} from './field-sample'
import {noiseTexture} from './smoke'

// Two precomputed wing positions share inlet seeds and a travel clock.
// The narrow tracer core and the wider haze are shaded in one pass.
const vertex=`
attribute vec3 other,dir0,dir1;
attribute vec4 info;
uniform float mixWing,phase;
varying vec4 v;
varying vec3 loc;
void main(){
  vec3 p=mix(position,other,mixWing);
  vec3 dir=mix(dir0,dir1,mixWing);
  float seed=info.z;
  float u=info.x-phase;
  float wake=smoothstep(1.25,4.,p.x);
  float n=sin(u*4.+seed*73.)+.37*sin(u*13.+seed*33.);
  p.y+=n*(.002+.018*wake);
  p.z+=cos(u*3.+seed*9.)*(.002+.026*wake);
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vec3 axis=mat3(modelViewMatrix)*dir;
  vec2 side=normalize(vec2(-axis.y,axis.x)+vec2(.000001,0.));
  float width=(.049+.044*seed+.086*wake);
  eye.xy+=side*info.y*width;
  gl_Position=projectionMatrix*eye;
  v=vec4(u,info.y,seed,info.w);
  loc=p;
}`
const fragment=`
uniform sampler2D noiseMap;
uniform float density;
varying vec4 v;
varying vec3 loc;
float grain(vec2 p){return texture2D(noiseMap,p/256.).r;}
void main(){
  float u=v.x;
  float y=v.y;
  float seed=v.z*151.;
  vec2 p=vec2(u*3.1,seed+y*1.6);
  float h=grain(p)+grain(p*3.2)*.4+grain(p*8.7)*.19;
  float a=abs(y+.21*(h-.81));
  float core=.25*exp(-a*a*77.)+.37*exp(-a*a*6.1);
  float r=grain(vec2(u*1.4,seed));
  float tip=exp(-38.*pow(abs(fract(u*.49+seed)-.5),2.));
  float moving=.23+.5*r+.24*h+.4*tip;
  float alpha=core*(1.-smoothstep(.6,.99,abs(y)))*moving*v.w*density;
  vec3 tint=mix(vec3(.66,.81,.96),vec3(.97,.986,1.),smoothstep(.01,.8,loc.y));
  gl_FragColor=vec4(tint,clamp(alpha,0.,.85));
}`
export class Tracers{
  private uniforms={phase:{value:0},mixWing:{value:0},density:{value:.34},noiseMap:{value:noiseTexture()}}
  private material=new T.ShaderMaterial({uniforms:this.uniforms,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,side:T.DoubleSide})
  mesh=new T.Mesh(new T.BufferGeometry(),this.material)
  constructor(scene:T.Scene){
    this.material.forceSinglePass=true
    this.mesh.frustumCulled=false;this.mesh.renderOrder=5
    scene.add(this.mesh)
  }
  car(grid:Grid){
    this.build(fieldSampler(grid[0]),fieldSampler(grid[1]),-4.65,4.76)
  }
  build(a:VectorField,b:VectorField,start:number,end:number,seeds?:Point[]){
    const pos:number[]=[],other:number[]=[],dir0:number[]=[],dir1:number[]=[],info:number[]=[],indices:number[]=[]
    const step=.0625
    if(!seeds){
      seeds=[]
      for(let i=0;i<11;i++)for(let j=0;j<13;j++){
        const z=(i-5)*.197
        const y=.065+j*.093+.027*Math.sin(i*27+j*43)
        seeds.push([start,y,z])
      }
    }
    for(const [n,seed] of seeds.entries()){
      const first=trace(a,seed,end,step),last=a===b?first:trace(b,seed,end,step)
      const len=Math.max(first.length,last.length)
      const id=((n+1)*.61803398875)%1
      for(let i=0;i<len;i++){
        const base=pos.length/3
        for(const [path,verts,dirs] of [[first,pos,dir0],[last,other,dir1]] as const){
          const k=Math.min(i,path.length-1)
          const p=path[k],l=path[Math.max(k-1,0)],r=path[Math.min(k+1,path.length-1)]
          for(let j=0;j<2;j++){
            verts.push(...p)
            dirs.push(r[0]-l[0],r[1]-l[1],r[2]-l[2])
          }
        }
        const fade=Math.min(1,i*.06,(len-1-i)*.061)
        for(const sign of [-1,1])info.push(i*step,sign,id,fade)
        if(i)indices.push(base-2,base-1,base,base,base-1,base+1)
      }
    }
    const g=new T.BufferGeometry()
    for(const [k,data] of Object.entries({position:pos,other,dir0,dir1,info}))g.setAttribute(k,new T.Float32BufferAttribute(data,k==='info'?4:3))
    g.setIndex(indices)
    this.mesh.geometry.dispose();this.mesh.geometry=g
  }
  update(distance:number,wing:number,visible:boolean,density=.34){
    this.mesh.visible=visible
    this.uniforms.phase.value=distance
    this.uniforms.mixWing.value=wing
    this.uniforms.density.value=density
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose();this.uniforms.noiseMap.value.dispose();this.material.dispose()
  }
}

export class MovingGround{
  private markers={value:new T.Vector4()}
  lane(station:number,surface:number,toZone:number,margin:number){
    this.markers.value.set(station,surface,toZone,margin)
  }
  private travel={value:0}
  private followX={value:0}
  private surface=new T.Mesh(new T.PlaneGeometry(90,22),new T.ShaderMaterial({
    uniforms:{travel:this.travel,markers:this.markers,followX:this.followX},transparent:true,depthWrite:false,
    vertexShader:`varying vec2 uvRoad;void main(){uvRoad=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 uvRoad;
    uniform float travel,followX;
    uniform vec4 markers;
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00583))));}
    void main(){
      float worldX=uvRoad.x+followX;
      float x=worldX-travel,z=abs(uvRoad.y);
      float f=1.-smoothstep(1.5,6.5,z);
      float light=exp(-pow((z-1.7)*(z-1.7),.85));
      float grain=hash(floor(vec2(x*103.,uvRoad.y*148.)));
      float dash=step(.72,fract(x/4.));
      float r=mod(x,2.);
      vec3 road=vec3(.022,.028,.036)*(.64+.26*grain+.44*light);
      road+=vec3(.11,.139,.16)*exp(-abs(z-2.13)*22.)*(.5+dash*.6);
      road+=vec3(.031,.047,.062)*exp(-pow(abs(z-.86)*5.,2.))*(.35+.15*cos(2.*x));
      if(z>2.23&&z<2.29)road=vec3(.38,.42,.5);
      if(z>2.37&&z<2.85)road=(r<1.?vec3(.55,.035,.042):vec3(.22,.28,.33))*(.48+.11*grain);
      float at=markers.x-worldX;
      float water=markers.y>1.5?smoothstep(46.,52.,at)*(1.-smoothstep(89.,96.,at))*smoothstep(-.12,.30,uvRoad.y):markers.y;
      road+=water*vec3(.04,.092,.134)*(.45+.22*grain+.43*light+.18*sin(x*5.));
      if(markers.w>0.&&z<2.15){
        float edge=abs(markers.z+worldX)-markers.w;
        if(edge<0.)road+=vec3(.003,.09,.054);
        if(abs(edge)<.13||(edge<0.&&z>2.))road=vec3(.17,.89,.57);
      }
      if(z>3.15)road*=.35;
      gl_FragColor=vec4(road,f*(1.-smoothstep(5.,14.,abs(uvRoad.x))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  constructor(scene:T.Scene){
    this.surface.rotation.x=-Math.PI/2;this.surface.position.y=-.01
    this.surface.renderOrder=-6;scene.add(this.surface)
  }
  width(scale:number){this.surface.scale.y=scale}
  shift(z:number){this.surface.position.z=z}
  // Pan only the drawn patch; physical markings keep their road station.
  follow(x:number){this.followX.value=x;this.surface.position.x=x}
  update(distance:number,visible=true){
    this.travel.value=distance%400
    this.surface.visible=visible
  }
  dispose(){
    this.surface.removeFromParent();this.surface.geometry.dispose();this.surface.material.dispose()
  }
}
