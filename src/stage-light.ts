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
        float light=exp(-.21*r*r);
        vec3 grey=vec3(.011,.014,.019)*(.38+light*(.65+lane*.63)+strip*.95);
        gl_FragColor=vec4(grey,1.-smoothstep(2.2,7.,r));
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
      name:'BrushedFloor',uniforms:{textureMatrix:{value:null},tDiffuse:{value:null},color:{value:null}},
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
        varying vec4 proj;
        varying vec2 pos;
        float hash(vec2 xy){return fract(52.982*fract(dot(xy,vec2(.06711056,.00583715))));}
        void main(){
          float radius=length(pos *vec2(.72,1.));
          float brightness=exp(-.118*radius*radius);
          float noise=hash(gl_FragCoord.xy);
          vec2 uv=proj.xy/proj.w;
          vec3 light=vec3(0.);
          for(int i=0;i<15;i++){
            float k=float(i);
            vec2 n=vec2(sin(k*2.4+noise),cos(k*2.4+noise))*sqrt((k+noise)/15.);
            light+=min(texture2D(tDiffuse,uv+n*vec2(.005,.028)).rgb,vec3(1.5));
          }
          vec3 base=vec3(.016,.018,.022)*(.21+brightness*.85);
          vec2 grainUV=floor(pos*vec2(280.,820.));
          base+=vec3((hash(grainUV)-.5)*.004+(noise-.5)*.003);
          float sweep=exp(-2.9*pow(abs(pos.y-1.87+.19*pos.x),2.)-.12*pos.x*pos.x);
          base+=light/15.*.187*brightness;
          base+=(vec3(.026,.030,.035)+color*.008)*sweep;
          base+=color*.012*exp(-.61*pow(abs(pos.y-2.1),2.)-.09*pos.x*pos.x);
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
