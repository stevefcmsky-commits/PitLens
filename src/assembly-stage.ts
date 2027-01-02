import {Cutaway} from './cutaway'
import * as T from 'three'
import {fitting,smooth,workshopTiming} from './fitting'
import type {Studio} from './studio'
import type {Part} from './car'

// A physical datum plane under the assembly, with a centreline at Z=0.
// All guides are depth tested and share the car's world coordinates.
export class AssemblyStage{
  private cut:Cutaway
  private stands=new T.Group()
  private floor=new T.Mesh(new T.PlaneGeometry(18,14),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{pulse:{value:0},accent:{value:new T.Color()}},
    vertexShader:`varying vec2 pos;
    void main(){pos=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 pos;
    uniform float pulse;uniform vec3 accent;
    void main(){
      vec2 cell=abs(fract(pos*2.+.5)-.5)/max(fwidth(pos*2.),vec2(.0001));
      float grid=1.-smoothstep(0.,1.,min(cell.x,cell.y));
      vec2 p=abs(pos);
      float dotMark=(1.-smoothstep(.7,1.6,max(cell.x,cell.y)));
      float rail=1.-smoothstep(.005,.014,abs(p.y-1.26));
      float fade=1.-smoothstep(.64,1.4,length(p*vec2(.22,.37)));
      float shadow=exp(-pos.x*pos.x*.25-pos.y*pos.y*2.5);
      vec3 c=vec3(.037,.045,.056)*(1.-shadow*.96)+vec3(.025)*grid+vec3(.1)*dotMark;
      c+=rail*(vec3(.048)+accent*(.06+pulse*.24));
      gl_FragColor=vec4(c,fade*.74);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  private guides=new T.LineSegments(new T.BufferGeometry(),new T.LineDashedMaterial({
    color:0xd9ecff,dashSize:.027,gapSize:.022,opacity:.48,transparent:true,depthWrite:false
  }))
  private points=new T.BufferAttribute(new Float32Array(48*3),3)
  private lengths=new T.BufferAttribute(new Float32Array(48),1)
  private tmp=new T.Vector3()
  private lit=new Set<T.Material>()
  private selected?:{part:Part,layer?:string}
  private selectionTint=new T.Color(.005,.017,.030)
  inspect(part?:Part,layer?:string){this.selected=part?{part,layer}:undefined}
  constructor(private s:Studio){
    this.cut=new Cutaway(s)
    this.floor.rotation.x=-Math.PI/2;this.floor.position.y=-.022;this.floor.renderOrder=-6
    this.floor.material.uniforms.accent.value.set(s.car.team.accent)
    this.guides.geometry.setAttribute('position',this.points)
    this.guides.geometry.setAttribute('lineDistance',this.lengths)
    this.guides.frustumCulled=false
    const box=new T.BoxGeometry(),leg=new T.CylinderGeometry(1,1,1,20)
    const graphite=new T.MeshStandardMaterial({color:0x292d32,metalness:.7,roughness:.43})
    const steel=new T.MeshStandardMaterial({color:0x81858a,metalness:.91,roughness:.31})
    const grip=new T.MeshStandardMaterial({color:0x17191d,roughness:.72})
    const ferrule=new T.MeshStandardMaterial({color:0x987b54,metalness:.72,roughness:.38})
    const hex=new T.CylinderGeometry(1,1,1,6)
    for(const x of [-.82,.18]){
      const add=(shape:T.BufferGeometry,mat:T.Material,y:number,z:number,a:number,b:number,c:number)=>{
        const piece=new T.Mesh(shape,mat)
        piece.scale.set(a,b,c);piece.position.set(x,y,z);this.stands.add(piece)
      }
      for(const z of [-.21,.21]){
        add(box,graphite,.019,z,.31,.034,.126)
        add(box,steel,.041,z,.237,.009,.094)
        add(leg,graphite,.067,z,.048,.046,.048)
        add(leg,steel,.149,z,.027,.245,.027)
        add(leg,graphite,.097,z,.043,.143,.043)
        add(leg,ferrule,.173,z,.044,.014,.044)
        for(let j=0;j<8;j++)add(leg,steel,.186+j*.010,z,.029,.004,.029)
        for(const side of [-1,1]){
          const bolt=new T.Mesh(hex,steel)
          bolt.position.set(x+side*.106,.049,z);bolt.scale.set(.009,.008,.009)
          this.stands.add(bolt)
        }
      }
      add(box,graphite,.286,0,.114,.049,.55)
      add(box,grip,.318,0,.101,.015,.51)
      for(const z of [-.185,.185]){
        add(box,graphite,.315,z,.138,.031,.116)
        add(box,grip,.339,z,.121,.016,.095)
        const lock=new T.Mesh(hex,steel);lock.position.set(x,.306,z);lock.scale.set(.027,.014,.027)
        this.stands.add(lock)
      }
    }
    s.scene.add(this.floor,this.guides,this.stands)
  }
  draw(installed:Set<Part>,active:Part[],progress:number,enter:number,step:number){
    const motion=workshopTiming(step,progress),u=motion.fit
    const wheel=active.includes('front-wheels')
    const lift=installed.has('front-wheels')?0:.29*(wheel?1-smooth((u-.84)/.16):1)
    // Retract the battery carrier before raising the floor. The exterior
    // chassis envelope closes only when the surrounding panels are seated.
    const shell=installed.has('engine-cover')?1:active.includes('engine-cover')?smooth((u-.67)/.17):0
    this.s.car.assemblies.workshop(active,installed,motion.phase,shell,u)
    const pack=installed.has('battery')?1:active.includes('battery')?smooth((u-.69)/.15):0
    this.cut.section(.17+2*shell,lift+.26-.31*pack)
    const tray=active.includes('floor')?fitting('floor',1,u).y:0
    this.stands.visible=lift>.001&&!active.includes('battery')
    this.stands.scale.y=Math.max(.01,(lift+tray+.036)/.326)
    let n=0
    for(const {key,side,group:g,center} of this.s.car.pieces){
      const loose=active.includes(key)
      g.visible=loose||installed.has(key)
      // Internal geometry is occluded when the outer envelope closes.
      if(shell===1&&['v6','battery','electric','turbo','gearbox'].includes(key))g.visible=false
      g.rotation.set(0,0,0)
      g.position.set(0,lift,0)
      if(!loose)continue
      const v=fitting(key,side||1,u,this.s.car.team.id)
      if(key==='battery')v.z+=1.04*motion.transfer
      // Rotate about the piece itself, then seat it. Rotating the parent
      // around the car origin would make the wheels and endplates wobble.
      g.rotation.set(0,v.yaw,v.pitch)
      this.tmp.copy(center).applyQuaternion(g.quaternion)
      g.position.add(center).sub(this.tmp)
      const reach=key==='floor'||key==='boards'&&this.s.car.team.id!=='rbr'||key==='battery'?1:1+.19*(1-enter)
      g.position.x+=v.x*reach;g.position.y+=v.y*reach;g.position.z+=v.z*reach
      const d=Math.hypot(v.x,v.y,v.z)*reach
      if(d<.07||n>=this.points.count-1)continue
      this.points.setXYZ(n,center.x,center.y+lift,center.z)
      this.lengths.setX(n++,0)
      this.points.setXYZ(n,center.x+v.x*reach,center.y+lift+v.y*reach,center.z+v.z*reach)
      this.lengths.setX(n++,d)
    }
    this.guides.geometry.setDrawRange(0,n)
    this.guides.visible=n>0
    this.points.needsUpdate=this.lengths.needsUpdate=true
    this.guides.material.opacity=.5*enter*(1-smooth(u/.76))
    this.floor.visible=this.s.rig.elevation>.01
    const flash=Math.exp(-(((u-.84)/.09)**2))
    this.floor.material.uniforms.pulse.value=flash
    this.s.shadow.material.opacity=.14+.79*installed.size/this.s.car.pieces.length
    this.lit.clear()
    for(const m of this.s.car.meshes){
      if(!active.includes(m.userData.part))continue
      const mat=m.material
      if(this.lit.has(mat))continue
      this.lit.add(mat)
      // Inspectable hardware is present from the start rather than fading into existence.
      mat.emissive.addScalar(flash*.085)
    }
    this.highlight()
  }
  private highlight(){
    const item=this.selected
    if(!item)return
    this.lit.clear()
    for(const mesh of this.s.car.meshes){
      if(mesh.userData.part!==item.part||item.layer&&mesh.userData.layer!==item.layer)continue
      let visible=true
      for(let node:T.Object3D|null=mesh;node;node=node.parent)if(!node.visible){visible=false;break}
      if(!visible||this.lit.has(mesh.material))continue
      this.lit.add(mesh.material);mesh.material.emissive.add(this.selectionTint)
    }
  }
  dispose(){
    this.cut.dispose()
    this.stands.removeFromParent()
    const meshes=this.stands.children as T.Mesh<T.BufferGeometry,T.Material>[]
    for(const g of new Set(meshes.map(m=>m.geometry)))g.dispose()
    for(const m of new Set(meshes.map(m=>m.material)))m.dispose()
    for(const o of [this.floor,this.guides]){
      o.removeFromParent();o.material.dispose();o.geometry.dispose()
    }
    for(const {group} of this.s.car.pieces)group.rotation.set(0,0,0)
  }
}
