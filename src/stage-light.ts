import * as T from 'three'
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import studio from '../assets/studio.hdr'

export function lighting(scene:T.Scene,renderer:T.WebGLRenderer){
  const {data,width,height,type}=new HDRLoader().parse(studio.buffer)
  // Long ceiling strips add grazing highlights without extra per-frame lights.
  for(let j=0;j<height;j++){
    const y=j/height
    if(y>.49)break
    for(let i=0;i<width;i++){
      const x=i/width
      const strip=Math.abs(y-.295-.093*Math.cos(2*Math.PI*(x-.38)))
      const strip2=Math.abs(y-.418-.025*Math.sin(4*Math.PI*(x-.11)))
      const value=6.4*Math.exp(-Math.pow(strip*132,2))+3.8*Math.exp(-Math.pow(strip2*220,2))
      if(value<.01)continue
      for(let c=0;c<3;c++){
        const k=(j*width+i)*4+c
        const v=value*(.9+c*.05)
        if(type===T.HalfFloatType)data[k]=T.DataUtils.toHalfFloat(T.DataUtils.fromHalfFloat(data[k])+v)
        else data[k]+=v
      }
    }
  }
  const hdr=new T.DataTexture(data,width,height,T.RGBAFormat,type)
  hdr.colorSpace=T.LinearSRGBColorSpace
  hdr.mapping=T.EquirectangularReflectionMapping
  hdr.flipY=true
  hdr.needsUpdate=true
  const pm=new T.PMREMGenerator(renderer)
  scene.environment=pm.fromEquirectangular(hdr).texture
  scene.environmentRotation.set(-.07,2.38,.025)
  scene.environmentIntensity=.365
  pm.dispose();hdr.dispose()
  const key=new T.DirectionalLight('#fff5eb',1.21)
  key.position.set(-5,4,4)
  const rim=new T.DirectionalLight('#e2efff',1.95)
  rim.position.set(.6,5.8,-4.7)
  scene.add(key,rim)
  return {key,rim}
}
// The wind tunnel uses a matte belt. A live mirror would redraw the entire
// car, including a second pass through every layer of fog, on every frame.
export function tunnelFloor(){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 belt;
      void main(){
        belt=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 belt;
      void main(){
        float r=length(belt*vec2(.63,1.));
        float lane=1.-smoothstep(1.35,1.37,abs(belt.y));
        float strip=1.-smoothstep(.01,.045,abs(abs(belt.y)-1.41));
        float light=exp(-.095*r*r);
        vec2 grid=abs(fract(belt*2.+.5)-.5)/max(fwidth(belt*2.),vec2(.001));
        float rule=(1.-smoothstep(.5,1.6,min(grid.x,grid.y)))*(1.-lane*.68);
        vec3 surface=mix(vec3(.035,.036,.041),vec3(.018,.022,.027),lane);
        vec3 grey=surface*(.42+.92*light)+rule*vec3(.035,.045,.05)*light;
        grey+=strip*vec3(.20,.103,.023)*(.5+.5*light);
        gl_FragColor=vec4(grey,1.-smoothstep(4.0,7.5,r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const floor=new T.Mesh(new T.PlaneGeometry(18,16),material)
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.009
  floor.renderOrder=-5
  floor.visible=false
  return floor
}
export function platform(){
  const floor=new Reflector(new T.PlaneGeometry(120,120),{
    textureWidth:640,textureHeight:360,multisample:0,
    shader:{
      name:'BrushedFloor',uniforms:{textureMatrix:{value:null},tDiffuse:{value:null},color:{value:null},showroom:{value:0},studioWater:{value:0},studioSnow:{value:0},studioRain:{value:0},studioTime:{value:0}},
      vertexShader:`
        uniform mat4 textureMatrix;
        varying vec4 proj;
        varying vec2 pos;
        void main(){
          proj=textureMatrix*vec4(position,1.);
          pos=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D tDiffuse;
        uniform vec3 color;
        uniform float showroom,studioWater,studioSnow,studioRain,studioTime;
        varying vec4 proj;
        varying vec2 pos;
        float hash(vec2 xy){return fract(52.982*fract(dot(xy,vec2(.06711056,.00583715))));}
        float terrain(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float radius=length(pos *vec2(.72,1.));
          float brightness=exp(-.118*radius*radius);
          float noise=hash(gl_FragCoord.xy);
          vec2 uv=proj.xy/proj.w;
          vec3 light=vec3(0.);
          for(int i=0;i<15;i++){
            float k=float(i);
            float phase=k*2.4+noise*mix(1.,.6,showroom);
            vec2 n=vec2(sin(phase),cos(phase))*sqrt((k+noise)/15.);
            light+=min(texture2D(tDiffuse,uv+n*mix(vec2(.005,.028),vec2(.0039,.0205),showroom)).rgb,vec3(1.5));
          }
          vec3 base=vec3(.016,.018,.022)*mix(.21+brightness*.85,.18+brightness*.72,showroom);
          vec2 grainUV=floor(pos*vec2(280.,820.));
          base+=vec3((hash(grainUV)-.5)*.004+(noise-.5)*.003);
          float band=mix(pos.y-1.87+.19*pos.x,pos.y-1.47-.43*pos.x,showroom);
          float sweep=exp(-2.9*pow(abs(band),2.)-.12*pos.x*pos.x);
          base+=light/15.*mix(.187,.19,showroom)*brightness;
          base+=(mix(vec3(.026,.030,.035),vec3(.024,.027,.032),showroom)+color*mix(.008,.002,showroom))*sweep;
          base+=color*mix(.012,.004,showroom)*exp(-.61*pow(abs(pos.y-2.1),2.)-.09*pos.x*pos.x);
          // Local pools follow the irregular ground relief from every angle.
          // Their boundaries expand as water accumulates; only submerged
          // patches get sharp reflections and impact waves.
          if(studioWater>0.||studioSnow>0.){
            vec2 p=pos;
            float relief=.64*terrain(p*1.28)+.27*terrain(p*3.15)+.09*terrain(p*8.);
            float waterLevel=studioWater*.73+.065;
            float pool=smoothstep(relief-.035,relief+.025,waterLevel)*smoothstep(.06,.32,studioWater);
            float shore=(1.-smoothstep(.008,.042,abs(waterLevel-relief)))*smoothstep(.06,.22,studioWater);
            float sheen=smoothstep(0.,.28,studioWater);
            vec2 tile=floor(p*3.2);
            vec2 centre=vec2(hash(tile+4.7),hash(tile+vec2(17.4,8.)))*.68+.16;
            float speed=1.2+hash(tile+8.2)*.6;
            float phase=fract(studioTime*speed+hash(tile+10.));
            float r=length(fract(p*3.2)-centre);
            float ripple=sin((r-phase*.52)*106.)*exp(-128.*pow(r-phase*.52,2.))*(1.-phase)*studioRain;
            vec3 mirror=texture2D(tDiffuse,uv+vec2(.0005,.0013)*ripple).rgb;
            // Water darkens porous ground but has glossy reflections and
            // small bright ripples at the air/water interface.
            vec3 wet=base*.56+mirror*.44*brightness+vec3(.014,.019,.024)*sweep;
            wet+=vec3(.025,.040,.052)*abs(ripple)*brightness;
            base+=vec3(.015,.022,.029)*shore*brightness;
            base=mix(base,base*.66,sheen*.56);
            base=mix(base,wet,pool);
            // Snow grows as a continuous thin dusting first, then becomes an
            // opaque blanket. Multi-scale grain and diffuse height shading
            // prevent stark white islands or glossy black gaps in fresh snow.
            float drift=.55*terrain(p*.72+7.)+.30*terrain(p*2.25+11.)+.15*terrain(p*6.5);
            float mass=studioSnow*(.79+.42*drift);
            float fine=terrain(p*64.);
            float micro=terrain(p*145.);
            float footprint=min(1.,max(length(dFdx(p)),length(dFdy(p)))*130.);
            float frost=mix(fine*.62+micro*.38,.5,footprint);
            float dust=smoothstep(.015,.45,mass)*.32;
            float blanket=smoothstep(.20,.77,mass)*.72;
            float snow=clamp(dust+blanket,0.,1.);
            // Thin cover still exposes underlying ground, but the ice/black
            // surface loses most of its mirror response as crystals arrive.
            float snowTexture=(frost-.5)*.17;
            float xSlope=terrain((p+vec2(.029,0.))*6.5)-terrain((p-vec2(.029,0.))*6.5);
            float ySlope=terrain((p+vec2(0.,.029))*6.5)-terrain((p-vec2(0.,.029))*6.5);
            float reliefShade=clamp(.97+xSlope*.085-ySlope*.075,.88,1.06);
            float lightLevel=mix(.48,1.02,brightness)+sweep*.14;
            vec3 snowColor=(vec3(.63,.65,.665)+(drift-.5)*.045+snowTexture)*reliefShade*lightLevel;
            float grainCover=smoothstep(.02,.42,mass)*(.83+.17*frost);
            vec3 frostBase=mix(base,base*.50+vec3(.046,.054,.059),grainCover);
            base=mix(frostBase,snowColor,snow);
          }
          float fade=1.-smoothstep(2.7,8.,radius);
          gl_FragColor=vec4(base,fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }
  })
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.009
  const material=floor.material as T.ShaderMaterial
  material.transparent=true
  material.depthWrite=false
  floor.renderOrder=-5
  return floor
}


// The approved showroom lighting is isolated from the factory, the photo
// studio and the track. Keep the two baseline lights in those modes.
export class ShowroomLighting{
  private fill=new T.DirectionalLight('#fff8f5',.59)
  private ground=new T.Mesh(new T.PlaneGeometry(11,10),new T.ShadowMaterial({opacity:.30,depthWrite:false}))
  private root?:T.Group
  private other?:T.Group
  private flags:{mesh:T.Mesh,cast:boolean,receive:boolean}[]=[]
  private lastPose=''
  private previous?:{
    enabled:boolean,type:T.ShadowMapType,exposure:number,env:number,angle:number,
    lights:{light:T.DirectionalLight,color:T.Color,intensity:number,position:T.Vector3,castShadow:boolean,autoUpdate:boolean}[]
  }
  constructor(private scene:T.Scene,private renderer:T.WebGLRenderer,private floor:Reflector,private keys:{key:T.DirectionalLight,rim:T.DirectionalLight}){
    this.fill.position.set(-.4,1.2,5.6)
    this.ground.rotation.x=-Math.PI/2
    this.ground.position.y=-.006
    this.ground.receiveShadow=true
    this.ground.renderOrder=-4
    this.ground.visible=false
  }
  private unmarkCar(){
    for(const {mesh,cast,receive} of this.flags){mesh.castShadow=cast;mesh.receiveShadow=receive}
    this.flags=[];this.root=undefined;this.other=undefined
  }
  clear(){
    const old=this.previous
    if(!old)return
    this.unmarkCar()
    const {renderer,scene,floor}=this
    this.fill.removeFromParent();this.ground.removeFromParent()
    this.ground.visible=false
    for(const s of old.lights){
      const l=s.light
      l.castShadow=s.castShadow;l.shadow.autoUpdate=s.autoUpdate
      l.color.copy(s.color);l.intensity=s.intensity;l.position.copy(s.position)
      // Releasing the maps lets the factory allocate its own shadow map.
      l.shadow.dispose();l.shadow.map=null
    }
    renderer.shadowMap.enabled=old.enabled
    renderer.shadowMap.type=old.type
    renderer.toneMappingExposure=old.exposure
    scene.environmentIntensity=old.env;scene.environmentRotation.y=old.angle
    ;(floor.material as T.ShaderMaterial).uniforms.showroom.value=0
    floor.getRenderTarget().setSize(640,360)
    this.previous=undefined;this.lastPose=''
  }
  apply(root:T.Group,visible:boolean,pose:string,width:number,other?:T.Group){
    const {renderer,scene,floor,keys:{key,rim}}=this
    const lights=[key,rim]
    if(!this.previous){
      this.previous={enabled:renderer.shadowMap.enabled,type:renderer.shadowMap.type,
        exposure:renderer.toneMappingExposure,env:scene.environmentIntensity,angle:scene.environmentRotation.y,
        lights:lights.map(light=>({light,color:light.color.clone(),intensity:light.intensity,position:light.position.clone(),
          castShadow:light.castShadow,autoUpdate:light.shadow.autoUpdate}))}
      renderer.shadowMap.enabled=true
      renderer.shadowMap.type=T.PCFShadowMap
      key.color.set('#fff6ec');key.intensity=1.54;key.position.set(-2.15,6,3.75)
      rim.color.set('#d7e6ff');rim.intensity=2.36;rim.position.set(2.6,3.8,-4.5)
      scene.environmentIntensity=.388;scene.environmentRotation.y=2.35
      renderer.toneMappingExposure=1.077
      scene.add(this.fill,this.ground)
      ;(floor.material as T.ShaderMaterial).uniforms.showroom.value=1
      for(const l of lights){
        l.castShadow=true
        const s=l.shadow
        s.autoUpdate=false;s.radius=4
        Object.assign(s.camera,{left:-3.45,right:3.45,top:2.4,bottom:-2.4,near:1,far:14})
        s.camera.updateProjectionMatrix();s.bias=-.00015;s.normalBias=.003
      }
    }
    // Full desktop maps reproduce the approved still. Use a smaller map
    // and the original reflection budget on narrow displays.
    const narrow=width<700,size=narrow?1024:1536
    for(const l of lights)if(l.shadow.mapSize.x!==size){
      l.shadow.mapSize.set(size,size);l.shadow.dispose();l.shadow.map=null
      l.shadow.needsUpdate=true
    }
    const target=floor.getRenderTarget(),w=narrow?640:896,h=narrow?360:504
    if(target.width!==w||target.height!==h)target.setSize(w,h)
    if(root!==this.root||other!==this.other){
      this.unmarkCar()
      this.root=root;this.other=other
      for(const car of other?[root,other]:[root])car.traverse(o=>{
        if(o instanceof T.Mesh){
          this.flags.push({mesh:o,cast:o.castShadow,receive:o.receiveShadow})
          o.castShadow=o.receiveShadow=true
        }
      })
      this.lastPose=''
    }
    if(this.lastPose!==pose){
      // Shadow maps do not depend on the camera. Refresh only when the
      // car or its pose changes, not during every frame of an orbit.
      for(const l of lights)l.shadow.needsUpdate=true
      this.lastPose=pose
    }
    this.ground.visible=visible
  }
}
