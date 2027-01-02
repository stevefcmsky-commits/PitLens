import * as T from 'three'
import type {Studio} from './studio'

// One low-cost silhouette from the overhead rail. Keep the same material
// programs on the painted car in both the factory and the waiting view.
export class IntroStage {
  private map=new T.WebGLRenderTarget(384,256)
  private eye=new T.OrthographicCamera(-3.6,3.6,2.4,-2.4,.1,9)
  private depth=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})
  private ground=new T.Mesh(new T.PlaneGeometry(16,12),new T.ShaderMaterial({
    uniforms:{mask:{value:this.map.texture},blend:{value:1},bar:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 floorXY;
     void main(){
       floorXY=position.xy;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader:`varying vec2 floorXY;
      uniform sampler2D mask;
      uniform float blend;
      uniform float bar;
      void main(){
        vec2 q=floorXY*vec2(.65,1.);
        float r2=dot(q,q);
        float vignette=exp(-.155*r2);
        vec2 uv=floorXY/vec2(7.2,4.8)+.5;
        float occ=0.;
        for(int i=0;i<16;i++){
          float j=float(i)+.5;
          vec2 d=vec2(cos(j*2.4),sin(j*2.4))*sqrt(j);
          occ+=texture2D(mask,uv+d*vec2(.007,.0105)).r;
        }
        float line=floorXY.x-bar+.48*floorXY.y;
        float strip=exp(-.68*line*line);
        float contact=texture2D(mask,uv).r;
        float shadow=min(1.,.76*occ/16.+.24*contact);
        float brush=.5+.5*sin(floorXY.x*150.+sin(floorXY.y*7.));
        float brushed=mix(.98,1.02,brush);
        vec3 c=vec3(.041,.046,.055)*(.65+.99*strip)*vignette*(1.-.95*shadow)*brushed;
        gl_FragColor=vec4(c,blend*(1.-smoothstep(4.,23.,r2)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  constructor(private s:Studio){
    this.eye.position.set(0,6,0)
    this.eye.up.set(0,0,-1)
    this.eye.lookAt(0,0,0)
    this.ground.rotation.x=-Math.PI/2
    this.ground.position.y=-.006
    this.ground.renderOrder=-4
    this.s.scene.add(this.ground)
  }
  apply(x:number,blend:number){
    const {scene,renderer:r,floor,shadow}=this.s
    const {uniforms}=this.ground.material
    this.ground.visible=false
    if(blend>=1)return
    const reflect=floor.visible,old=r.getRenderTarget(),override=scene.overrideMaterial
    floor.visible=shadow.visible=false
    scene.overrideMaterial=this.depth
    r.setRenderTarget(this.map)
    r.render(scene,this.eye)
    r.setRenderTarget(old)
    scene.overrideMaterial=override
    this.ground.visible=true
    uniforms.blend.value=1-blend
    uniforms.bar.value=x
    floor.visible=reflect&&blend>0
    shadow.visible=blend>0
    shadow.material.opacity=blend
  }
  dispose(){
    this.ground.removeFromParent()
    this.ground.geometry.dispose();this.ground.material.dispose()
    this.depth.dispose()
    this.map.dispose()
  }
}
