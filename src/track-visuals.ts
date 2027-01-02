import * as T from 'three'
import type {Car} from './car'

export type TrackLight={hour:number;day:number;dusk:number;wet:number;rain:number}
export const trackLightState='apexformTrackLight'
export function sunVector(hour:number,target=new T.Vector3()){
  const t=(hour-6)*Math.PI/12,alt=Math.max(.055,Math.sin(t)*.86),az=t*.84-.65
  return target.set(-Math.cos(az)*Math.sqrt(1-alt*alt),alt,Math.sin(az)*Math.sqrt(1-alt*alt)).normalize()
}
// The visible solar disc and the directional illumination share the same vector.
// Keep the original studio lights untouched when the practice scene is closed.
export class CircuitLighting{
  private previous?:{environment:number;key:T.Color;rim:T.Color;ki:number;ri:number;kp:T.Vector3;rp:T.Vector3}
  private sun=new T.Vector3()
  private last=''
  constructor(private scene:T.Scene,private lights:{key:T.DirectionalLight;rim:T.DirectionalLight}){}
  restore(){
    const old=this.previous
    if(!old)return
    const {scene,lights:{key,rim}}=this
    scene.environmentIntensity=old.environment;key.color.copy(old.key);rim.color.copy(old.rim)
    key.intensity=old.ki;rim.intensity=old.ri;key.position.copy(old.kp);rim.position.copy(old.rp)
    this.previous=undefined;this.last=''
  }
  apply(state:TrackLight){
    const {scene,lights:{key,rim}}=this
    if(!this.previous)this.previous={environment:scene.environmentIntensity,key:key.color.clone(),rim:rim.color.clone(),ki:key.intensity,ri:rim.intensity,kp:key.position.clone(),rp:rim.position.clone()}
    const k=[state.hour,Math.round(state.wet*25),Math.round(state.rain*25)].join('/')
    if(this.last===k)return
    this.last=k
    const {day,dusk,wet,rain}=state,sun=sunVector(state.hour,this.sun),cloud=Math.max(wet*.42,rain*.95)
    const direct=Math.max(.18,(2.55*day+.97*dusk)*(1-.80*cloud))
    key.color.set('#fff5df').lerp(new T.Color('#ffb47a'),dusk*.60).lerp(new T.Color('#d9e5f2'),cloud*.76)
    if(day<.08&&dusk<.1)key.color.set('#83a6db')
    key.position.copy(sun).multiplyScalar(16);key.intensity=direct
    rim.color.set('#d2e4fb');rim.position.set(4,8,-5);rim.intensity=.32+.53*day+.31*cloud
    scene.environmentIntensity=.21+.16*day+.10*cloud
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
   grass*=.89+.22*stripes+.21*(grain-.5);
   return grass*(.39+.94*day+.22*dusk)*(1.-.27*wet);
 }
`
export function raceFollowCamera(car:Car){
  const eye=new T.Vector3(),target=new T.Vector3(),heading0=car.root.rotation.y
  let heading=heading0,time=performance.now()
  return (cam:T.PerspectiveCamera,aspect:number)=>{
    const now=performance.now(),dt=Math.min(.10,Math.max(.008,(now-time)/1000));time=now
    const current=car.root.rotation.y,delta=Math.atan2(Math.sin(current-heading),Math.cos(current-heading))
    // A critically restrained follow heading; no accumulating positional lag.
    heading+=delta*(1-Math.exp(-dt*10))
    const p=car.root.position,c=Math.cos(heading),s=Math.sin(heading),distance=7.2
    eye.set(p.x+distance*c,p.y+2.55,p.z-distance*s)
    target.set(p.x-16*c,p.y+.74,p.z+16*s)
    cam.position.copy(eye);cam.lookAt(target);cam.fov=Math.max(46,Math.min(70,50/aspect));cam.near=.04;cam.far=880
  }
}
