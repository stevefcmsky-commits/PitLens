import * as T from 'three'
import type {Car} from './car'

export type TrackLight={hour:number;day:number;dusk:number;wet:number;rain:number;snow?:number}
export const trackLightState='apexformTrackLight'
export function sunVector(hour:number,target=new T.Vector3()){
  const t=(hour-6)*Math.PI/12,alt=Math.max(.055,Math.sin(t)*.68),az=t*.84-.65
  return target.set(-Math.cos(az)*Math.sqrt(1-alt*alt),alt,Math.sin(az)*Math.sqrt(1-alt*alt)).normalize()
}
// Continuous high-dynamic-range outdoor radiance. Keep reflections coherent
// with the sun and weather: no showroom ceiling strips on the racetrack.
const blend=(a:number,b:number,t:number)=>a+(b-a)*t
const saturate=(x:number)=>Math.max(0,Math.min(1,x))
export function skyRadiance(ray:T.Vector3,sun:T.Vector3,state:TrackLight,target=new T.Color()){
  const {day,dusk,rain,wet}=state,cloud=saturate(Math.max(rain*.94,wet*.25,(state.snow??0)*.42))
  const h=Math.max(ray.y,0),horizon=Math.exp(-h*5.1),solar=Math.max(0,ray.dot(sun))
  if(ray.y<0){
    const bounce=(.055+.16*day)*(1-.38*wet)*(1+.8*(state.snow??0))
    return target.setRGB(bounce*.89,bounce,bounce*.79,T.LinearSRGBColorSpace)
  }
  const warm=day*.22+dusk*.55,glare=Math.exp(-28*(1-solar))*(day+.44*dusk)*(1-cloud*.94)
  const core=Math.exp(-Math.pow((1-solar)*4400,2))*(10+12*day)*(day+.25*dusk)*(1-cloud)
  const rr=blend(.019+.094*horizon,.17+.48*horizon,day),gg=blend(.029+.10*horizon,.34+.30*horizon,day),bb=blend(.062+.12*horizon,.66+.10*horizon,day)
  const gray=blend(.038,.53,day)*(.84+.18*horizon)
  // Floodlit circuit: opposing overhead fixtures produce narrow reflected
  // highlights, even after dark. The probe is a local lighting approximation,
  // not a sky image or a painted bright band on the car.
  const floodMask=(1-day)*(1-dusk*.88),lamp1=Math.max(0,ray.x*.45+ray.y*.78-ray.z*.43),lamp2=Math.max(0,-ray.x*.45+ray.y*.78+ray.z*.43)
  const flood=floodMask*(3.0*Math.pow(lamp1,72)+2.4*Math.pow(lamp2,85)+.11*Math.pow(Math.max(ray.y,0),2))
  return target.setRGB(blend(rr*(1+.45*warm)+.18*dusk*horizon,gray,cloud*.80)+glare*.80+core+flood*.99,blend(gg*(1-.12*warm),gray*1.05,cloud*.80)+glare*.43+core*.80+flood,blend(bb*(1-.31*warm),gray*1.16,cloud*.80)+glare*.20+core*.56+flood*1.05,T.LinearSRGBColorSpace)
}
function outdoorEnvironment(renderer:T.WebGLRenderer,state:TrackLight,sun:T.Vector3){
  const width=128,height=64,data=new Float32Array(width*height*4),ray=new T.Vector3(),c=new T.Color()
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const lon=((x+.5)/width-.5)*Math.PI*2,lat=((y+.5)/height-.5)*Math.PI
    ray.set(Math.cos(lon)*Math.cos(lat),Math.sin(lat),Math.sin(lon)*Math.cos(lat));skyRadiance(ray,sun,state,c)
    const i=4*(y*width+x);data.set([c.r,c.g,c.b,1],i)
  }
  const source=new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType)
  source.colorSpace=T.LinearSRGBColorSpace;source.mapping=T.EquirectangularReflectionMapping;source.needsUpdate=true
  const pm=new T.PMREMGenerator(renderer),probe=pm.fromEquirectangular(source);source.dispose();pm.dispose();return probe
}
// Dynamic, local PCF shadow map: actual wheel/body/wing silhouettes, with
// a small filtered contact layer in addition at cloudy times. The 24 m
// receiver uses the world ground plane and is independent of showroom rigs.
export class CircuitLighting{
  private previous?:{environment:T.Scene['environment'];envIntensity:number;rotation:T.Euler;key:T.Color;rim:T.Color;ki:number;ri:number;kp:T.Vector3;rp:T.Vector3;target:T.Vector3;enabled:boolean;type:T.ShadowMapType;cast:boolean;auto:boolean;radius:number;bias:number;normalBias:number;size:T.Vector2;bounds:number[];exposure:number}
  private sun=new T.Vector3()
  private last=''
  private probe?:T.WebGLRenderTarget
  private root?:T.Group
  private nearby=new Map<T.Object3D,{mesh:T.Mesh;cast:boolean;receive:boolean}[]>()
  private flags:{mesh:T.Mesh;cast:boolean;receive:boolean}[]=[]
  private contact=new T.Mesh(new T.PlaneGeometry(24,24),new T.ShadowMaterial({opacity:.58,depthWrite:false,transparent:true}))
  private lightCenter=new T.Vector3()
  constructor(private scene:T.Scene,private renderer:T.WebGLRenderer,private lights:{key:T.DirectionalLight;rim:T.DirectionalLight}){
    this.contact.rotation.x=-Math.PI/2;this.contact.position.y=-.006;this.contact.receiveShadow=true;this.contact.renderOrder=-4
  }
  private clearCar(){for(const f of this.flags){f.mesh.castShadow=f.cast;f.mesh.receiveShadow=f.receive}this.flags=[];this.root=undefined;for(const flags of this.nearby.values())for(const f of flags){f.mesh.castShadow=f.cast;f.mesh.receiveShadow=f.receive}this.nearby.clear()}
  restore(){
    const old=this.previous
    if(!old)return
    const {scene,renderer,lights:{key,rim}}=this,s=key.shadow,c=s.camera
    this.clearCar();this.contact.removeFromParent();key.target.removeFromParent()
    scene.environment=old.environment;scene.environmentIntensity=old.envIntensity;scene.environmentRotation.copy(old.rotation)
    this.probe?.dispose();this.probe=undefined
    key.color.copy(old.key);rim.color.copy(old.rim);key.intensity=old.ki;rim.intensity=old.ri;key.position.copy(old.kp);rim.position.copy(old.rp);key.target.position.copy(old.target)
    key.castShadow=old.cast;s.autoUpdate=old.auto;s.radius=old.radius;s.bias=old.bias;s.normalBias=old.normalBias;s.mapSize.copy(old.size);s.dispose();s.map=null
    const [left,right,top,bottom,near,far]=old.bounds;Object.assign(c,{left,right,top,bottom,near,far});c.updateProjectionMatrix()
    renderer.shadowMap.enabled=old.enabled;renderer.shadowMap.type=old.type;renderer.toneMappingExposure=old.exposure
    this.previous=undefined;this.last=''
  }
  apply(state:TrackLight,root:T.Group,width:number){
    const {scene,renderer,lights:{key,rim}}=this,s=key.shadow,c=s.camera
    if(!this.previous){
      this.previous={environment:scene.environment,envIntensity:scene.environmentIntensity,rotation:scene.environmentRotation.clone(),key:key.color.clone(),rim:rim.color.clone(),ki:key.intensity,ri:rim.intensity,kp:key.position.clone(),rp:rim.position.clone(),target:key.target.position.clone(),enabled:renderer.shadowMap.enabled,type:renderer.shadowMap.type,cast:key.castShadow,auto:s.autoUpdate,radius:s.radius,bias:s.bias,normalBias:s.normalBias,size:s.mapSize.clone(),bounds:[c.left,c.right,c.top,c.bottom,c.near,c.far],exposure:renderer.toneMappingExposure}
      scene.add(this.contact,key.target);scene.environmentRotation.set(0,0,0)
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;key.castShadow=true;s.autoUpdate=true;s.radius=3;s.bias=-.000075;s.normalBias=.009
      renderer.toneMappingExposure=1.03
      Object.assign(c,{left:-9,right:9,top:9,bottom:-9,near:2,far:34});c.updateProjectionMatrix()
    }
    const size=width<800?768:1536
    if(s.mapSize.x!==size){s.mapSize.set(size,size);s.dispose();s.map=null;s.needsUpdate=true}
    if(this.root!==root){this.clearCar();this.root=root;root.traverse(o=>{if(o instanceof T.Mesh){this.flags.push({mesh:o,cast:o.castShadow,receive:o.receiveShadow});o.castShadow=o.receiveShadow=true}})}
    // The closest grid cars share the same real sunlight. Keep this bounded:
    // far cars retain their own cheap contact shadows, not a 22-car depth pass.
    const candidates=scene.children.filter(o=>o!==root&&o.visible&&o.children.some(c=>Number.isInteger(c.userData.wheelIndex)))
      .map(o=>({o,d:o.position.distanceToSquared(root.position)})).filter(x=>x.d<81).sort((a,b)=>a.d-b.d).slice(0,width<800?1:3).map(x=>x.o)
    for(const [o,flags] of this.nearby)if(!candidates.includes(o)){for(const f of flags){f.mesh.castShadow=f.cast;f.mesh.receiveShadow=f.receive}this.nearby.delete(o)}
    for(const o of candidates)if(!this.nearby.has(o)){const flags:{mesh:T.Mesh;cast:boolean;receive:boolean}[]=[];o.traverse(m=>{if(m instanceof T.Mesh){flags.push({mesh:m,cast:m.castShadow,receive:m.receiveShadow});m.castShadow=m.receiveShadow=true}});this.nearby.set(o,flags)}
    // The car is in a floating-origin world. Quantizing the light centre to
    // shadow texels prevents shimmering while steering and driving.
    const grid=18/size,pos=root.position
    this.lightCenter.set(Math.round(pos.x/grid)*grid,.28,Math.round(pos.z/grid)*grid)
    this.contact.position.x=pos.x;this.contact.position.z=pos.z
    const cloud=saturate(Math.max(state.wet*.32,state.rain*.93,(state.snow??0)*.55)),{day,dusk}=state
    const k=[state.hour,Math.round(state.wet*10),Math.round(state.rain*10),Math.round((state.snow??0)*5)].join('/')
    sunVector(state.hour,this.sun)
    if(day<.02&&dusk<.10)this.sun.set(.45,.78,-.43).normalize()
    key.target.position.copy(this.lightCenter);key.position.copy(this.lightCenter).addScaledVector(this.sun,15)
    this.contact.material.opacity=(.20+.32*day+.12*dusk)*(1-.84*cloud)
    if(this.last===k)return
    this.last=k
    key.color.set('#fff4d7').lerp(new T.Color('#ffb06a'),dusk*.78).lerp(new T.Color('#dbe8f5'),cloud*.78)
    key.intensity=Math.max(.18,(3.0*day+1.10*dusk)*(1-.88*cloud))
    const nightFill=(1-day)*(1-dusk*.9)
    key.color.lerp(new T.Color('#ecf2ff'),nightFill)
    key.intensity+=1.25*nightFill
    // Floodlights on both sides of the road illuminate the car and grass
    // independently of the dark sky. Keep both lights continuous through dusk.
    rim.color.set(day>.2?'#c2d9f6':'#e0edff');rim.position.set(4,8,-5);rim.intensity=.22+.22*day+.46*cloud+.92*nightFill
    scene.environmentIntensity=.93+.14*cloud+.24*nightFill
    this.probe?.dispose();this.probe=outdoorEnvironment(renderer,state,this.sun);scene.environment=this.probe.texture
  }
}
// Texture fragments use world-stable hashes, not gl_FragCoord noise. Filtering
// out subpixel aggregate prevents flickering asphalt and grass at race speed.
export const landGLSL=`
 float tvHash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
 float tvNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tvHash(i),tvHash(i+vec2(1,0)),f.x),mix(tvHash(i+vec2(0,1)),tvHash(i+vec2(1)),f.x),f.y);}
 float tvGrain(vec2 p,float frequency){vec2 k=p*frequency;float pixel=max(fwidth(k.x),fwidth(k.y));return mix(tvHash(floor(k)),.5,smoothstep(.45,1.5,pixel));}
 vec3 tvHaze(float day,float dusk,float wet){return mix(mix(vec3(.051,.070,.105),vec3(.50,.59,.61),day),vec3(.44,.29,.20),dusk*.34)*(1.-wet*.40);}
 vec3 tvGrass(vec2 p,float day,float dusk,float wet){
   float stripes=.5+.5*sin(p.x*.17+p.y*.034);
   float growth=tvNoise(p*.045)*.70+tvNoise(p*.19)*.30;
   float grain=tvGrain(p,29.);
   vec3 grass=mix(vec3(.035,.048,.029),vec3(.105,.151,.061),growth);
   grass*=.94+.12*stripes+.12*(grain-.5);
   return grass*(.39+.94*day+.22*dusk)*(1.-.27*wet);
 }
`
export function raceFollowCamera(car:Car){
  const eye=new T.Vector3(),target=new T.Vector3(),heading0=car.root.rotation.y
  let heading=heading0,time=performance.now()
  return (cam:T.PerspectiveCamera,aspect:number)=>{
    const now=performance.now(),dt=Math.min(.10,Math.max(.001,(now-time)/1000));time=now
    const current=car.root.rotation.y,delta=Math.atan2(Math.sin(current-heading),Math.cos(current-heading))
    // A critically restrained follow heading; no accumulating positional lag.
    heading+=delta*(1-Math.exp(-dt*10))
    const p=car.root.position,c=Math.cos(heading),s=Math.sin(heading),distance=7.2
    eye.set(p.x+distance*c,p.y+2.55,p.z-distance*s)
    target.set(p.x-16*c,p.y+.74,p.z+16*s)
    cam.position.copy(eye);cam.lookAt(target);cam.fov=Math.max(46,Math.min(70,50/aspect));cam.near=.04;cam.far=880
  }
}
