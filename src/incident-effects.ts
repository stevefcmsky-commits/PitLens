import * as T from 'three'
import {atTime,faultTime,sampleMs,type Fault,type PathSample} from './handling'
import type {Studio} from './studio'
import type {Car} from './car'

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const clip=(value:number)=>Math.max(0,Math.min(1,value))
const g=9.81

// A fragment starts with the car's inertial velocity. Quadratic drag reduces
// its forward travel. In the car-following view only the difference is shown.
function hop(t:number,rise:number){
  let v=rise
  for(let i=0;i<4;i++){
    if(t<2*v/g)return Math.max(0,t*(v-.5*g*t))
    t-=2*v/g;v*=.38
  }
  return 0
}
class WingTip{
  private root=new T.Group()
  private fixed=new T.Plane()
  private loose=new T.Plane()
  private centre=vec()
  private size=vec()
  private attached:T.Group
  private oldClip:boolean
  private original:T.Material[]=[]
  private copies:T.Material[]=[]
  private plane=new T.Plane(vec(0,0,1),.59)
  private corners:T.Vector3[]=[]
  private rot=new T.Matrix4()
  constructor(private s:Studio){
    const {car,renderer,scene}=s
    this.oldClip=renderer.localClippingEnabled
    renderer.localClippingEnabled=true
    this.attached=car.specimen('front-wing')!.group
    const inside=new T.Group(),box=new T.Box3(),p=vec()
    for(const {key,group,side} of car.pieces){
      if(key!=='front-wing'&&!(key==='front-plates'&&side<=0))continue
      group.updateWorldMatrix(true,true)
      group.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        const mat=mesh.material as T.MeshStandardMaterial
        this.original.push(mat)
        mat.clippingPlanes=[this.fixed]
        mat.needsUpdate=true
        const geometry=mesh.geometry,positions=geometry.getAttribute('position')
        const local=new T.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld)
        for(let i=0;i<positions.count;i++){
          p.fromBufferAttribute(positions,i).applyMatrix4(local)
          if(p.z<-.59)box.expandByPoint(p)
        }
        const loose=mat.clone()
        loose.clippingPlanes=[this.loose];loose.side=T.DoubleSide
        this.copies.push(loose)
        const copy=new T.Mesh(geometry,loose)
        copy.applyMatrix4(local)
        inside.add(copy)
      })
    }
    box.getCenter(this.centre);box.getSize(this.size)
    inside.position.copy(this.centre).negate()
    this.root.add(inside);scene.add(this.root)
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
      this.corners.push(vec(x,y,z).multiply(this.size))
  }
  update(f:PathSample,start:PathSample,active:boolean){
    const t=f.a
    this.root.visible=active&&t>0&&t<2.8
    if(!this.root.visible){this.fixed.set(vec(0,0,1),active&&t>0?.59:10);if(active&&t>0)this.fixed.copy(this.plane).applyMatrix4(this.attached.matrixWorld);return}
    this.fixed.copy(this.plane).applyMatrix4(this.attached.matrixWorld)
    const a=1-Math.exp(-t*2.1),turn=(1-Math.exp(-4.2*t))
    this.root.rotation.set(-.96*turn+.18*Math.sin(17*t)*a*Math.exp(-1.6*t),-2.7*a,.33*Math.sin(8*t)*Math.exp(-1.4*t))
    this.rot.makeRotationFromEuler(this.root.rotation)
    const m=this.rot.elements
    let bottom=0
    for(const p of this.corners)bottom=Math.max(bottom,-m[1]*p.x-m[5]*p.y-m[9]*p.z)
    const vx=start.v,k=.016
    const dragTravel=Math.log1p(vx*t*k)/k
    const delta=f.x-start.x-dragTravel
    const z=this.centre.z+start.z-f.z-(3.2+.049*vx)*Math.log1p(1.45*t)/1.45
    const y=Math.max(bottom-.007,this.centre.y-.015)+hop(t,1.1+vx*.016)
    this.root.position.set(this.centre.x+delta,y,z)
    this.root.updateMatrixWorld(true)
    this.loose.copy(this.plane).negate().applyMatrix4(this.root.children[0].matrixWorld)
  }
  dispose(){
    this.s.renderer.localClippingEnabled=this.oldClip
    this.root.removeFromParent()
    for(const m of this.original){m.clippingPlanes=null;m.needsUpdate=true}
    for(const m of this.copies)m.dispose()
  }
}

// Deform only rubber below the hub, in ground coordinates after wheel spin.
// The rim, nut and brake remain circular and descend with the wheel centre.
function flex(car:Car,tyre:boolean,value:{value:number}){
  const restore:(()=>void)[]=[]
  for(const p of car.pieces){
    if(tyre?p.key!=='front-wheels'||p.side>=0:p.key!=='floor')continue
    p.group.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh))return
      const mat=mesh.material as T.MeshStandardMaterial
      const previous=mat.onBeforeCompile,cache=mat.customProgramCacheKey
      const code=tyre?`
        float localZ=dot(wp.xyz,normalize(modelMatrix[2].xyz));
        float bulge=(1.-smoothstep(-.08,.09,wp.y))*damage;
        wp.z+=.018*bulge*sign(localZ+${Math.abs(p.center.z).toFixed(5)});
        wp.y=max(wp.y,-.006);
      `:`
        float flap=smoothstep(.33,.76,-wp.z)*smoothstep(-.44,1.12,wp.x);
        wp.y=max(-.007,wp.y-damage*flap*.092);
      ` 
      mat.customProgramCacheKey=()=>cache.call(mat)+(tyre?'-flat':'-floor')
      mat.onBeforeCompile=(program,renderer)=>{
        previous.call(mat,program,renderer)
        program.uniforms.damage=value
        program.vertexShader='uniform float damage;\n'+program.vertexShader.replace('#include <project_vertex>',`
          vec4 wp=modelMatrix*vec4(transformed,1.);
          if(damage>0.){${code}}
          vec4 mvPosition=viewMatrix*wp;
          gl_Position=projectionMatrix*mvPosition;`)
      }
      mat.needsUpdate=true
      restore.push(()=>{mat.onBeforeCompile=previous;mat.customProgramCacheKey=cache;mat.needsUpdate=true})
    })
  }
  return ()=>restore.forEach(r=>r())
}

// Trail and particles are reconstructed from the sampled path, so scrubbing
// backwards never leaves marks from the future or restarts random effects.
function skid(car:Car,fault:Fault){
  const hubs=car.wheels.map(w=>w.pivot.position)
  const capacity=4002*8
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage)
  const tint=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  const indices=new Uint16Array((capacity-8)*3)
  for(let i=0;i<capacity-8;i+=2)indices.set([i,i+8,i+9,i,i+9,i+1],3*i)
  geo.setAttribute('position',pos);geo.setAttribute('color',tint)
  geo.setIndex(new T.BufferAttribute(indices,1))
  const mark=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x040608,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}))
  mark.renderOrder=-4;mark.frustumCulled=false
  let count=0
  function update(frames:PathSample[],ms:number){
    const n=Math.min(frames.length,Math.floor(ms/sampleMs)+1)
    if(n>count){
      for(const attribute of [pos,tint]){
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(count*8*attribute.itemSize,(n-count)*8*attribute.itemSize)
        attribute.needsUpdate=true
      }
      for(;count<n;count++){
        const f=frames[count],c=Math.cos(f.yaw),s=Math.sin(f.yaw)
        let k=count*8
        for(const hub of hubs){
          const right=hub.z<0,front=hub.x<0
          const flat=right&&front&&fault==='tyre'?f.loss:0
          const slip=front?right?f.slip:f.markFL:right?f.markRR:f.markRL
          const opacity=clip((slip-.12)*1.6+Math.abs(f.side)/12+flat*.51)*clip(f.v/4)
          const width=front?.135:.165
          for(const dz of [-width,width]){
            pos.setXYZ(k,-f.x+c*hub.x+s*(hub.z+dz),-.006,f.z-s*hub.x+c*(hub.z+dz))
            tint.setXYZW(k++,1,1,1,opacity*.76)
          }
        }
      }
    }
    geo.setDrawRange(0,Math.max(0,n-1)*24)
  }
  return {mark,update}
}

const random=(i:number)=>{const r=Math.sin(i*235.35+72.82)*654.312;return r-Math.floor(r)}
export class IncidentEffects{
  private tip?:WingTip
  private restore?:()=>void
  private mark?:ReturnType<typeof skid>
  private value={value:0}
  private dust:T.InstancedMesh<T.BoxGeometry,T.MeshBasicMaterial>
  private hub:T.Vector3
  private piece=new T.Object3D()
  private initial:PathSample
  constructor(s:Studio,private fault:Fault,private frames:PathSample[]){
    this.initial=atTime(frames,faultTime)
    this.hub=s.car.pieces.find(p=>p.key==='front-wheels'&&p.side<0)!.center
    if(fault==='wing')this.tip=new WingTip(s)
    else if(fault!=='brake')this.restore=flex(s.car,fault==='tyre',this.value)
    this.mark=skid(s.car,fault)
    s.scene.add(this.mark.mark)
    const sparks=fault==='floor'
    this.dust=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
      color:sparks?0xffb342:0x15161a,toneMapped:false,transparent:sparks,blending:sparks?T.AdditiveBlending:T.NormalBlending
    }),sparks?112:46)
    this.dust.frustumCulled=false
    this.dust.count=0
    s.scene.add(this.dust)
  }
  update(f:PathSample,ms:number){
    const {fault,dust,piece,hub}=this
    const sparks=fault==='floor',flat=fault==='tyre'
    if(this.mark){
      this.mark.mark.position.set(f.x,0,-f.z)
      this.mark.update(this.frames,ms)
    }
    this.value.value=f.loss*(sparks?1+.24*Math.sin(f.a*61)*Math.min(1,f.v/20):1)
    this.tip?.update(f,this.initial,ms>faultTime)
    let count=0
    if(f.a>0&&fault!=='brake'){
      const life=sparks?.29:.56,interval=sparks?.003:flat?.022:.006
      const end=Math.floor(Math.min(f.a,sparks?6:flat?.85:.21)/interval)
      const start=Math.max(0,Math.ceil((f.a-life)/interval))
      for(let n=start;n<=end;n++){
        const since=n*interval,time=f.a-since
        const origin=atTime(this.frames,faultTime+since*1000)
        if(origin.v<5||time<0)continue
        const q=random(n),r=random(157+n),v=origin.v
        const spread=(random(n+1111)-.5)
        const x=sparks?.3+q*1.15:flat?hub.x:-2.58+.38*q
        const z=sparks?-.46-.28*r:flat?hub.z:-.72
        const decay=clip(1-time/life)
        const strength=Math.min(1,v/46)*decay
        const y0=sparks?0:flat?.06:.16
        const vy=(sparks?.18:.7)+q*(sparks?.84:1.65)
        const y=Math.max(.003,y0+vy*time-.5*g*time*time)
        if(sparks&&time>2*vy/g)continue
        const behind=f.x-origin.x-v*time*(sparks?.28+r*.52:.25+.45*r)
        piece.position.set(x+behind,y,z+origin.z-f.z+time*spread*3.8)
        const d=(.009+.027*q)*strength
        if(sparks){
          piece.scale.set((.024+q*.19)*strength,.002+.005*strength,.004)
          piece.rotation.set(0,spread*.11,(vy-g*time)/Math.max(3,v*.5))
        }else{
          piece.scale.set(2.6*d,.34*d,d)
          piece.rotation.set(time*(12+24*r),n*2,time*17)
        }
        piece.updateMatrix()
        dust.setMatrixAt(count++,piece.matrix)
      }
    }
    dust.count=count
    if(count)dust.instanceMatrix.needsUpdate=true
  }
  dispose(){
    this.tip?.dispose()
    this.restore?.()
    this.mark?.mark.removeFromParent()
    this.mark?.mark.geometry.dispose();this.mark?.mark.material.dispose()
    this.dust.removeFromParent();this.dust.dispose();this.dust.material.dispose();this.dust.geometry.dispose()
  }
}
