import * as T from 'three'

// The car stays at the origin. Lights and their reflections move along
// its longitudinal axis, with exposure length proportional to road speed.
export class LaunchLights {
  private motion={value:new T.Vector3()}
  private exposure=1/60
  private mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private key=new T.DirectionalLight(0xf5f8ff,0)
  constructor(private scene:T.Scene,accent:string){
    const vertices:number[]=[],uv:number[]=[],index:number[]=[],params:number[]=[]
    const strip=(x:number,y:number,z:number,length:number,width:number,kind:number)=>{
      const k=vertices.length/3
      for(const u of [-1,1])for(const v of [-1,1]){
        vertices.push(x,y,z);uv.push(u,v);params.push(length,width,kind)
      }
      index.push(k,k+1,k+2,k+1,k+2,k+3)
    }
    // Distance markers, track-edge lights and overhead reflections.
    for(const side of [-1,1]){
      // Asymmetric spacing avoids a repeating fence appearing to move
      // backwards when a slow frame covers half the marker pitch.
      for(let i=0;i<12;i++){
        const x=i*9+1.61*Math.sin(i*2.64+side*.63)
        strip(x,.007,side*1.98,1.62,.031,0)
        strip(x+.48,.011,side*2.12,.94,.019,1)
        strip(x,.018,side*2.58,2.48,.435,3)
        strip(x,.41,side*3.16,2.1,.037,1)
        strip(x+2.81,2.36,side*3.24,.89,.048,0)
        strip(x+2.81,2.38,side*3.24,1.65,.19,4)
      }
      for(let i=0;i<148;i++){
        const h=.08+((i*31)%71)/28
        strip((i*43.71)%108,h,side*(2.68+(i*7.21)%8),.13+(i%6)*.13,.003+.002*(i%4),i%4?2:1)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('shape',new T.Float32BufferAttribute(params,3));geo.setIndex(index)
    const mat=new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
      uniforms:{motion:this.motion,accent:{value:new T.Color(accent)}},
      vertexShader:`attribute vec3 shape;uniform vec3 motion;varying vec2 v;varying vec2 light;
        void main(){
          vec3 p=position;
          p.x=mod(p.x+motion.x+54.,108.)-54.;
          float strength=1.-smoothstep(16.,48.,abs(p.x));
          p.x+=uv.x*(shape.x+motion.y);
          float d=uv.y*shape.y;
          if(position.y<.05)p.z+=d;else p.y+=d;
          v=uv;light=vec2(shape.z,strength*motion.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform vec3 accent;varying vec2 v;varying vec2 light;
        void main(){
          float type=light.x;
          vec3 ink=type<.5?vec3(.65,.8,1.):type<1.5?accent:type<2.5?vec3(.44,.52,.63):type<3.5?accent*.26:vec3(.12,.17,.24);
          float soft=1.-smoothstep(.0,1.,abs(v.y));
          soft*=1.-smoothstep(.26,1.,abs(v.x));
          gl_FragColor=vec4(ink,soft*light.y*(type>3.5?.22:1.));
          #include <colorspace_fragment>
        }`
    })
    this.mesh=new T.Mesh(geo,mat);this.mesh.frustumCulled=false
    this.scene.add(this.mesh,this.key)
  }
  setAccent(accent:string){this.mesh.material.uniforms.accent.value.set(accent)}
  update(distance:number,speed:number,opacity:number,dt:number){
    const strength=Math.min(1,speed/85)*opacity
    this.exposure+=(Math.min(.06,dt)-this.exposure)*(1-Math.exp(-dt*6))
    this.motion.value.set(distance%108,speed/3.6*(.017+.5*this.exposure),strength)
    this.key.position.set(Math.sin(distance*.105)*4,3,2)
    this.key.intensity=strength*(.72+.29*Math.cos(distance*.18))
  }
  dispose(){
    this.mesh.removeFromParent();this.key.removeFromParent()
    this.mesh.geometry.dispose();this.mesh.material.dispose()
    this.key.dispose()
  }
}
