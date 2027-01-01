import * as T from 'three'
import {pursuitRailCenter,pursuitRailDepth} from './barrier'

// Straight-line proving ground for the slipstream challenges. The player
// and rival stay close to the render origin, while the road texture,
// barriers and marker boards follow their real accumulated distance.
export class PursuitRoad{
  private root=new T.Group()
  private station={value:0}
  private finish={value:800}
  private ground:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private sky:T.Mesh<T.SphereGeometry,T.ShaderMaterial>
  private posts:T.InstancedMesh
  private boards:{mesh:T.Mesh,remaining:number}[]=[]
  private geometry=new T.BoxGeometry(.13,.95,.17)
  private barrier=new T.MeshBasicMaterial({color:0x738391})
  private transform=new T.Object3D()
  constructor(scene:T.Scene){
    this.ground=new T.Mesh(new T.PlaneGeometry(620,180),new T.ShaderMaterial({
      uniforms:{station:this.station,finish:this.finish},
      vertexShader:`varying vec2 road;void main(){road=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        varying vec2 road;uniform float station,finish;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          float at=station-road.x,z=abs(road.y);
          float grain=hash(floor(vec2(at,road.y)*vec2(94.,104.)));
          vec3 asphalt=vec3(.070,.074,.081)*(.79+grain*.28);
          float tyreA=(z-.82)/.42,tyreB=(z-2.4)/.68;
          float rubber=exp(-tyreA*tyreA)+exp(-tyreB*tyreB);
          asphalt*=1.-.14*rubber;
          vec3 grass=vec3(.065,.115,.043)*(.66+.46*grain);
          float edge=1.-smoothstep(5.05,5.12,z);
          vec3 color=mix(grass,asphalt,edge);
          if(z>4.91&&z<5.04)color=vec3(.75,.76,.71);
          if(z>5.12&&z<5.57)color=mod(floor(at/1.5),2.)<1.?vec3(.54,.047,.055):vec3(.66,.67,.64);
          if(z>5.57&&z<6.8)color=asphalt*.69;
          if(abs(at-finish)<.55&&z<4.91){
            color=mod(floor(road.y/.48)+floor(at/.55),2.)<1.?vec3(.9):vec3(.028);
          }
          float haze=smoothstep(70.,304.,length(road*vec2(1.,.8)));
          color=mix(color,vec3(.27,.35,.40),haze);
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }))
    this.ground.rotation.x=-Math.PI/2
    this.ground.position.y=-.018
    this.sky=new T.Mesh(new T.SphereGeometry(480,20,12),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,
      vertexShader:`varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        varying vec3 direction;
        void main(){
          vec3 ray=normalize(direction);
          float above=clamp(ray.y,0.,1.);
          float az=atan(ray.z,ray.x);
          vec3 horizon=vec3(.32,.42,.50);
          vec3 zenith=vec3(.09,.23,.43);
          vec3 color=mix(horizon,zenith,pow(above,.54));
          float crest=.015+.009*sin(az*7.)+.005*sin(az*19.)+.003*sin(az*43.);
          float hills=1.-smoothstep(crest-.003,crest+.004,ray.y);
          color=mix(color,vec3(.21,.28,.30),hills);
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }))
    this.sky.renderOrder=-100
    this.root.add(this.sky,this.ground)
    this.posts=new T.InstancedMesh(this.geometry,this.barrier,308)
    this.root.add(this.posts)
    const railGeometry=new T.BoxGeometry(612,.16,pursuitRailDepth)
    for(const z of [-pursuitRailCenter,pursuitRailCenter])for(const y of [.31,.57,.83]){
      const rail=new T.Mesh(railGeometry,this.barrier)
      rail.position.set(0,y,z);this.root.add(rail)
    }
    for(const remaining of [200,150,100,50,0]){
      for(const side of [-1,1]){
        const canvas=document.createElement('canvas')
        canvas.width=192;canvas.height=120
        const ctx=canvas.getContext('2d')!
        ctx.fillStyle=remaining?'#eaf0ed':'#18303c';ctx.fillRect(0,0,192,120)
        ctx.strokeStyle='#111821';ctx.lineWidth=5;ctx.strokeRect(2,2,188,116)
        ctx.fillStyle=remaining?'#111821':'#f4fafb'
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=remaining?'bold 80px sans-serif':'bold 37px sans-serif'
        ctx.fillText(remaining?String(remaining):'LINE',96,60)
        const map=new T.CanvasTexture(canvas)
        map.colorSpace=T.SRGBColorSpace
        const mesh=new T.Mesh(new T.PlaneGeometry(.95,.59),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
        mesh.rotation.y=Math.PI/2
        mesh.position.set(0,.94,side*6.2)
        this.root.add(mesh);this.boards.push({mesh,remaining})
      }
    }
    this.root.visible=false;scene.add(this.root)
  }
  show(visible:boolean){this.root.visible=visible}
  update(origin:number,length:number){
    this.station.value=origin;this.finish.value=length
    const phase=origin%4
    for(let i=0;i<154;i++)for(let side=0;side<2;side++){
      this.transform.position.set((i-76)*4+phase,.475,(side?1:-1)*(pursuitRailCenter+.11))
      this.transform.updateMatrix()
      this.posts.setMatrixAt(i*2+side,this.transform.matrix)
    }
    this.posts.instanceMatrix.needsUpdate=true
    for(const {mesh,remaining} of this.boards){
      mesh.position.x=origin-(length-remaining)
      mesh.visible=Math.abs(mesh.position.x)<302
    }
  }
  dispose(){
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>()
    this.root.traverse(o=>{
      if(o instanceof T.Mesh){
        geometries.add(o.geometry);materials.add(o.material as T.Material)
      }
    })
    for(const m of materials){
      if(m instanceof T.MeshBasicMaterial)m.map?.dispose()
      m.dispose()
    }
    for(const g of geometries)g.dispose()
    this.posts.dispose()
    this.root.removeFromParent()
  }
}
