import * as T from 'three'
import {width,height,depth,type Grid} from './grid.ts'
import type {Atmosphere} from './atmosphere'

// Packed slices allow one render pass for an entire 3D advection step in
// WebGL 2. Hardware filters within a slice, then we interpolate across z.
export const atlas=`
uniform sampler2D parcels;
vec4 parcel(vec3 p){
  vec3 c=clamp((p+vec3(4.8,0.,1.44))/.06-.5,vec3(0.),vec3(159.,39.,47.));
  float k=floor(c.z);
  vec2 uv=(c.xy+.5)/vec2(160.,40.);
  vec2 lo=vec2(mod(k,8.),floor(k/8.));
  vec2 hi=vec2(mod(k+1.,8.),floor((k+1.)/8.));
  return mix(texture2D(parcels,(uv+lo)/vec2(8.,6.)),
             texture2D(parcels,(uv+hi)/vec2(8.,6.)),fract(c.z));
}`
export const velocity=`
precision highp sampler3D;
uniform sampler3D cornerGrid,straightGrid;
uniform float blend;
vec4 flowAt(vec3 p){
  vec3 uv=vec3(p.x+4.96,p.y,abs(p.z))/vec3(10.24,2.88,2.24);
  vec4 g=mix(texture(cornerGrid,uv),texture(straightGrid,uv),blend);
  vec3 v=(g.xyz*255.-128.)/80.;
  v.z*=clamp(p.z/.04,-1.,1.);
  return vec4(v,g.w);
}`
const advect=`
${atlas}
${velocity}
uniform float age,distanceStep,seconds,inject,initial,still,coast;
void main(){
  vec2 pix=gl_FragCoord.xy;
  vec2 tile=floor(pix/vec2(160.,40.));
  vec3 p=vec3(mod(pix,vec2(160.,40.)),tile.x+8.*tile.y+.5)*.06-vec3(4.8,0.,1.44);
  vec4 f=flowAt(p);
  if(initial>.5){
    gl_FragColor=vec4(inject,p.y/2.4,.5,f.w);
    return;
  }
  // Midpoint characteristic with the moving wing's interpolated field.
  vec3 mid=p-.5*distanceStep*f.xyz;
  vec4 vm=flowAt(mid);
  vec3 back=p-distanceStep*vm.xyz*smoothstep(.12,.70,vm.w);
  // Weak recirculating motion in still air. This is a visual subgrid term.
  vec3 eddy=vec3(sin(5.*p.y+age*.68)*cos(3.*p.z),
    .65*cos(3.*p.x-age*.44)*cos(2.*p.z),.6*sin(5.*p.y+2.*p.x+age*.4));
  back-=seconds*eddy*(.012+.037*coast);
  vec4 old=parcel(back);
  float lag=(old.b-.5)*3.+back.x-p.x+distanceStep;
  // Avoid unbounded stretching of fine texture coordinates in recirculation.
  lag*=exp(-.45*distanceStep);
  float h=mix(old.g,p.y/2.4,1.-exp(-.12*distanceStep));
  float smoke=old.r;
  if(back.x< -4.68){
    float upstream=age*.35+distanceStep;
    smoke=inject*(.81+.19*sin(upstream*3.+p.y*4.+sin(5.*p.z+upstream)));
    lag=0.;
    h=p.y/2.4;
  }
  // Fade trapped pockets when their surrounding air is flushed. With
  // the fan off, a separate still-air source can keep the fog present.
  smoke*=exp(-(1.-inject)*((.06+.22*(1.-smoothstep(.03,.72,length(vm.xyz))))*distanceStep+seconds*(.09+.62*coast)));
  smoke=mix(smoke,inject,1.-exp(-still*seconds*1.4));
  float fluid=smoothstep(.06,.56,f.w);
  gl_FragColor=vec4(smoke*fluid,mix(p.y/2.4,h,fluid),
                   .5+clamp(lag/3.,-.49,.49)*fluid,f.w);
}`

function texture(data:Uint8Array){
  const grid=new T.Data3DTexture(data,width,height,depth)
  grid.minFilter=grid.magFilter=T.LinearFilter
  grid.needsUpdate=true
  return grid
}
export class Transport{
  parcels={value:null as T.Texture|null}
  private read:T.WebGLRenderTarget
  private write:T.WebGLRenderTarget
  strength=1
  private elapsed=0
  private distance=0
  private camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  private plane:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private initial={value:1}
  private interval={value:0}
  private stride={value:0}
  private coast={value:0}
  private still={value:0}
  private inject={value:1}
  readonly cornerGrid:{value:T.Data3DTexture}
  readonly straightGrid:{value:T.Data3DTexture}
  constructor(private renderer:T.WebGLRenderer,grid:Grid,blend:{value:number},private flow:Atmosphere){
    const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
    this.read=new T.WebGLRenderTarget(1280,240,{type,depthBuffer:false})
    this.write=this.read.clone()
    this.cornerGrid={value:texture(grid[0])}
    this.straightGrid={value:texture(grid[1])}
    this.plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{blend,cornerGrid:this.cornerGrid,straightGrid:this.straightGrid,parcels:this.parcels,
        seconds:this.interval,distanceStep:this.stride,age:flow.age,coast:this.coast,still:this.still,
        initial:this.initial,inject:this.inject},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:advect,depthWrite:false,depthTest:false
    }))
    this.plane.frustumCulled=false
  }
  reset(){
    this.initial.value=1
    this.elapsed=this.distance=0
    this.strength=Number(this.flow.fog)
  }
  step(dt:number,travel:number){
    const f=this.flow,r=this.renderer
    if(!f.paused){
      this.elapsed+=dt;this.distance+=travel
      // Let the tail of the volume fade beyond the 1D trace outlet.
      const previous=this.strength
      this.strength=f.opacity.value?1:Math.max(0,this.strength-dt*1.75)
      if(!this.strength&&!f.fog){
        this.elapsed=this.distance=0
        if(previous>0)this.initial.value=1
        if(!this.initial.value)return
      }
    }
    if(!this.initial.value&&(f.paused||this.elapsed<1/64&&this.distance<.09))return
    this.inject.value=Number(f.fog)
    this.coast.value=f.fan?0:1/(1+f.speed*.08)
    this.still.value=f.fan?0:Math.max(0,1-f.speed/7)
    const count=Math.max(1,Math.ceil(this.distance/.135))
    this.stride.value=this.distance/count
    this.interval.value=this.elapsed/count
    const previous=r.getRenderTarget()
    for(let i=0;i<count;i++){
      this.parcels.value=this.read.texture
      r.setRenderTarget(this.write)
      r.render(this.plane,this.camera)
      const swap=this.read;this.read=this.write;this.write=swap
      this.initial.value=0
    }
    r.setRenderTarget(previous)
    this.parcels.value=this.read.texture
    this.elapsed=this.distance=0
  }
  dispose(){
    this.cornerGrid.value.dispose();this.straightGrid.value.dispose()
    this.read.dispose();this.write.dispose()
    this.plane.material.dispose();this.plane.geometry.dispose()
  }
}
