import * as T from 'three'

// The depth texture stores non-linear camera depth. Convert it to metres before
// calculating a thin-lens circle of confusion on the 36 mm film gate.
const fragment=`
uniform sampler2D colorMap,depthMap;
uniform vec3 topLight,horizon;
uniform vec2 planes;
uniform float focus,aperture,focal,ratio,gate,grain;
varying vec2 vUv;
float distanceAt(vec2 p){
  float z=texture2D(depthMap,p).x;
  return planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
}
float blur(float z){
  float d=abs(z-focus)*focal*focal/(z*max(.002,focus-focal)*aperture);
  return min(.034,.5*d/gate);
}
vec3 sampleLight(vec2 p){
  vec4 src=texture2D(colorMap,p);
  float grad=exp(-abs(p.y-.46)*4.);
  float sweep=exp(-4.*pow(abs(p.x-.71),2.)-9.*pow(abs(p.y-.58),2.));
  vec3 back=topLight*(.21+sweep*.88)+horizon*grad;
  return src.rgb+(1.-src.a)*back;
}
void main(){
  vec2 uv=vUv;
  float z=distanceAt(uv),size=blur(z);
  vec3 rgb=sampleLight(uv);
  if(size>.00025){
    const int N=28;
    float count=1.;
    vec2 spiral=vec2(.9,.44);
    for(int i=0;i<N;i++){
      spiral=mat2(-.73737,.67549,-.67549,-.73737)*spiral;
      vec2 q=uv+vec2(1./ratio,1.)*size*spiral*sqrt((float(i)+.5)/float(N));
      float sz=distanceAt(q);
      float wt=sz<z-.05?clamp(blur(sz)/size,0.,1.):1.;
      rgb+=wt*sampleLight(q);
      count+=wt;
    }
    rgb/=count;
  }
  vec2 corner=uv-.5;
  float vignette=1.-.64*dot(corner,corner);
  gl_FragColor=vec4(rgb*vignette,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))-.5)*grain;
}`

export class Lens{
  private target:T.WebGLRenderTarget
  private uniforms
  private camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  private quad:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  constructor(private r:T.WebGLRenderer){
    const type=r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
    this.target=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
    this.uniforms={colorMap:{value:this.target.texture},depthMap:{value:this.target.depthTexture},
      topLight:{value:new T.Color()},horizon:{value:new T.Color()},grain:{value:.014},
      planes:{value:new T.Vector2()},focus:{value:9},aperture:{value:4},focal:{value:.05},ratio:{value:1},gate:{value:.024}}
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:this.uniforms,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:fragment,depthWrite:false,depthTest:false}))
    this.quad.frustumCulled=false
  }
  render(scene:T.Scene,cam:T.PerspectiveCamera,focus:number,aperture:number,top:string,horizon:string,grain:number){
    const u=this.uniforms,r=this.r
    const port=r.getViewport(new T.Vector4()),scale=r.getPixelRatio()
    this.target.setSize(Math.max(1,Math.round(port.z*scale)),Math.max(1,Math.round(port.w*scale)))
    u.topLight.value.set(top);u.horizon.value.set(horizon);u.grain.value=grain
    u.planes.value.set(cam.near,cam.far);u.focus.value=focus
    u.aperture.value=aperture;u.focal.value=cam.getFocalLength()*.001
    u.gate.value=cam.getFilmHeight()*.001;u.ratio.value=cam.aspect
    r.setRenderTarget(this.target)
    try{r.render(scene,cam)}finally{r.setRenderTarget(null);r.setViewport(port)}
    r.render(this.quad,this.camera)
  }
  dispose(){
    this.target.dispose();this.quad.geometry.dispose();this.quad.material.dispose()
  }
}

export class Rain{
  private time={value:0}
  readonly mesh:T.LineSegments<T.BufferGeometry,T.ShaderMaterial>
  constructor(scene:T.Scene){
    const pos:number[]=[],ids:number[]=[]
    const random=(i:number)=>{const f=Math.sin(i*365.73)*614.294;return f-Math.floor(f)}
    for(let i=0;i<3400;i++){
      const x=random(i+1)*17-8.5,z=random(i+4061)*14-7,y=random(i+8364)*6
      pos.push(x,y,z,x,y,z);ids.push(0,1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('end',new T.Float32BufferAttribute(ids,1))
    const mat=new T.ShaderMaterial({
      uniforms:{time:this.time},transparent:true,depthWrite:false,
      vertexShader:`attribute float end;uniform float time;varying float alpha;
      void main(){
        vec3 p=position;
        float size=fract(p.x*32.+p.z*17.);
        p.y=mod(p.y-time*(5.8+size*2.3),6.)+end*(.055+.107*size);
        p.x+=.29*p.y;
        vec4 v=modelViewMatrix*vec4(p,1.);
        alpha=(1.-end)*(.065+.19*size)*smoothstep(.15,.9,-v.z);
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader:'varying float alpha;void main(){gl_FragColor=vec4(.44,.56,.65,alpha);}'})
    this.mesh=new T.LineSegments(g,mat)
    this.mesh.frustumCulled=false;this.mesh.renderOrder=9
    scene.add(this.mesh)
  }
  tick(dt:number){this.time.value+=dt}
  dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose()}
}

/** Small soft flakes in scene coordinates rather than a screen overlay. */
export class Snow{
  private time={value:0}
  readonly mesh:T.Points<T.BufferGeometry,T.ShaderMaterial>
  constructor(scene:T.Scene){
    const pos:number[]=[],sizes:number[]=[]
    const random=(i:number)=>{const f=Math.sin(i*187.39)*631.587;return f-Math.floor(f)}
    for(let i=0;i<1900;i++){
      pos.push(random(i+11)*17-8.5,random(i+2414)*6,random(i+4913)*14-7)
      sizes.push(random(i+8005))
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
    const mat=new T.ShaderMaterial({
      uniforms:{time:this.time},transparent:true,depthWrite:false,
      vertexShader:`
        attribute float size;uniform float time;varying float alpha;
        void main(){
          vec3 p=position;
          p.y=mod(p.y-time*(.65+.9*size),6.);
          p.x+=sin(time*(.4+.5*size)+position.x*1.8)*(.17+.25*size)+.25*p.y;
          p.z+=cos(time*.7+position.z*.9)*.2;
          vec4 v=modelViewMatrix*vec4(p,1.);
          alpha=(.30+.52*size)*smoothstep(.12,.60,-v.z)*smoothstep(.02,.22,p.y);
          gl_PointSize=clamp((15.+37.*size)/max(.8,-v.z),1.3,12.);
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`varying float alpha;
        void main(){
          float r=length(gl_PointCoord-.5);
          float edge=1.-smoothstep(.12,.5,r);
          gl_FragColor=vec4(.90,.95,1.,edge*alpha);
        }`})
    this.mesh=new T.Points(g,mat)
    this.mesh.frustumCulled=false;this.mesh.renderOrder=9
    scene.add(this.mesh)
  }
  tick(dt:number){this.time.value+=dt}
  dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose()}
}
