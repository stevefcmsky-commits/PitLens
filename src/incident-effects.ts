import * as T from 'three'
import {atTime,faultTime,sampleMs,type Fault,type PathSample} from './handling'
import type {Studio} from './studio'
import type {Car} from './car'
import {DebrisBody,DebrisFlight,type DebrisObstacle,type DebrisState} from './debris-physics'

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const clip=(value:number)=>Math.max(0,Math.min(1,value))
const g=9.81

// Geometry remains in car coordinates until release. Integrate the extracted
// mesh's rigid body in road coordinates and subtract the car path for display.
// The clip planes cut the original wing and its detached copy at the same
// material boundary; the rear-wing case separates the whole assembly.
// Sparse convex support points sampled from the actual visible mesh and
// plane-cut edges, not the eight empty corners of its bounding box. This
// prevents a curved, thin carbon element hovering on an invisible corner.
function supportHull(points:T.Vector3[],centre:T.Vector3){
  const directions:T.Vector3[]=[]
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])
    if(x||y||z)directions.push(vec(x,y,z).normalize())
  for(let i=0;i<48;i++){
    const y=1-2*(i+.5)/48,r=Math.sqrt(1-y*y),a=i*Math.PI*(3-Math.sqrt(5))
    directions.push(vec(r*Math.cos(a),y,r*Math.sin(a)))
  }
  const selected=new Set<T.Vector3>()
  for(const direction of directions){
    let score=-Infinity,best:T.Vector3|undefined
    for(const p of points){
      const n=p.dot(direction)
      if(n>score){score=n;best=p}
    }
    if(best)selected.add(best)
  }
  return [...selected].map(p=>p.clone().sub(centre))
}
class DetachedWing{
  private root=new T.Group()
  private shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    uniforms:{alpha:{value:0}},transparent:true,depthWrite:false,
    vertexShader:'varying vec2 loc;void main(){loc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float alpha;varying vec2 loc;void main(){gl_FragColor=vec4(.005,.006,.009,alpha*(1.-smoothstep(.12,.5,length(loc-.5))));}'
  }))
  private fixed=new T.Plane()
  private loose=new T.Plane()
  private centre=vec()
  private size=vec()
  private attached:T.Group
  private oldClip:boolean
  private original=new Map<T.Material,T.Plane[]|null>()
  private copies:T.Material[]=[]
  private hidden:T.Group[]=[]
  private plane=new T.Plane(vec(0,0,1),.59)
  private flight:DebrisFlight
  private start:PathSample
  private rot=new T.Quaternion()
  private carPosition=vec()
  private proxyPieces:{centre:T.Vector3,half:T.Vector3,wheel:boolean}[]=[]
  state?:DebrisState
  separation=0

  constructor(private s:Studio,private frames:PathSample[],private rear:boolean){
    const {car,renderer,scene}=s
    this.start=atTime(frames,faultTime)
    this.oldClip=renderer.localClippingEnabled
    renderer.localClippingEnabled=true
    this.attached=car.specimen(rear?'rear-wing':'front-wing')!.group
    const inside=new T.Group(),box=new T.Box3(),p=vec(),points:T.Vector3[]=[]
    const add=(p:T.Vector3)=>{box.expandByPoint(p);points.push(p.clone())}
    for(const {key,group,side} of car.pieces){
      if(rear?(key!=='rear-wing'&&key!=='rear-plates'):(key!=='front-wing'&&!(key==='front-plates'&&side<=0)))continue
      if(rear)this.hidden.push(group)
      group.updateWorldMatrix(true,true)
      group.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        const mat=mesh.material as T.MeshStandardMaterial
        if(!rear){
          if(!this.original.has(mat))this.original.set(mat,mat.clippingPlanes)
          mat.clippingPlanes=[this.fixed];mat.needsUpdate=true
        }
        const geometry=mesh.geometry,positions=geometry.getAttribute('position')
        const local=new T.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld)
        for(let i=0;i<positions.count;i++){
          p.fromBufferAttribute(positions,i).applyMatrix4(local)
          if(rear||p.z<=-.59)add(p)
        }
        if(!rear){
          const index=geometry.index,count=index?.count??positions.count,triangle=[vec(),vec(),vec()]
          for(let i=0;i+2<count;i+=3){
            for(let k=0;k<3;k++)triangle[k].fromBufferAttribute(positions,index?index.getX(i+k):i+k).applyMatrix4(local)
            for(let k=0;k<3;k++){
              const a=triangle[k],b=triangle[(k+1)%3]
              if((a.z<-.59)===(b.z<-.59))continue
              add(p.copy(a).lerp(b,(-.59-a.z)/(b.z-a.z)))
            }
          }
        }
        const loose=mat.clone()
        loose.clippingPlanes=rear?null:[this.loose];loose.side=T.DoubleSide
        this.copies.push(loose)
        const copy=new T.Mesh(geometry,loose)
        copy.applyMatrix4(local)
        inside.add(copy)
      })
    }
    box.getCenter(this.centre);box.getSize(this.size)
    // Avoid zero-thickness inertia tensors on exceptionally thin elements.
    this.size.max(vec(.055,.055,.055))
    inside.position.copy(this.centre).negate()
    this.root.add(inside);scene.add(this.root);this.root.visible=false
    this.shadow.rotation.x=-Math.PI/2;this.shadow.renderOrder=-3;this.shadow.visible=false;scene.add(this.shadow)
    for(const part of car.pieces){
      if(!['nose','chassis','sidepods','front-wheels','rear-wheels'].includes(part.key))continue
      this.proxyPieces.push({centre:part.center.clone(),half:part.size.clone().multiplyScalar(.44),wheel:part.key.endsWith('-wheels')})
    }
    const start=this.start
    const rotation=new T.Quaternion().setFromAxisAngle(vec(0,1,0),start.yaw)
    const position=this.centre.clone().applyQuaternion(rotation).add(vec(0,-start.compression*.00078,0))
    const velocity=this.carVelocity(start)
    const kick=rear?vec(.75,.85,-.85):vec(.5,1.1,-(3.5+.026*start.v))
    // Offset contact produces angular momentum from the structural release.
    const kickPoint=rear?vec(-this.size.x*.35,0,this.size.z*.24):vec(this.size.x*.26,-this.size.y*.33,this.size.z*.29)
    const body=new DebrisBody({size:this.size,mass:rear?4.6:1.15,cd:rear?1.05:1.22,
      restitution:.26,friction:.54,pressureOffset:vec(-.013,.017,.009),support:supportHull(points,this.centre)},position,rotation,velocity,kick,kickPoint)
    this.flight=new DebrisFlight(body,t=>vec(0,0,atTime(frames,faultTime+t*1000).crosswind),
      t=>this.carProxies(t))
  }
  private carVelocity(f:PathSample){
    const c=Math.cos(f.yaw),s=Math.sin(f.yaw),v=Math.sqrt(Math.max(0,f.v*f.v-f.side*f.side))
    return vec(-v*c+f.side*s,0,v*s+f.side*c)
  }
  private carProxies(t:number):DebrisObstacle[]{
    const f=atTime(this.frames,faultTime+t*1000),start=this.start
    const rot=new T.Quaternion().setFromAxisAngle(vec(0,1,0),f.yaw)
    const at=vec(start.x-f.x,0,f.z-start.z),velocity=this.carVelocity(f)
    return this.proxyPieces.map(p=>{
      const centre=p.centre.clone().applyQuaternion(rot).add(at)
      if(!p.wheel)centre.y-=f.compression*.00078
      return {centre,half:p.half,rotation:rot,velocity}
    })
  }
  update(f:PathSample,active:boolean){
    this.root.visible=active;this.shadow.visible=active
    if(this.rear)for(const group of this.hidden)group.visible=!active
    else if(active)this.fixed.copy(this.plane).applyMatrix4(this.attached.matrixWorld)
    else this.fixed.set(vec(0,0,1),10)
    if(!active){this.state=undefined;this.separation=0;return}
    const state=this.state=this.flight.at(f.a),start=this.start
    this.carPosition.set(start.x-f.x,0,f.z-start.z)
    this.root.position.copy(state.position).sub(this.carPosition)
    this.root.quaternion.copy(state.rotation)
    const height=Math.max(0,state.position.y-this.size.y*.5)
    this.shadow.position.set(this.root.position.x,.001,this.root.position.z)
    this.shadow.scale.setScalar(Math.max(this.size.x,this.size.z)*1.5+.56*height)
    this.shadow.material.uniforms.alpha.value=.48*Math.exp(-height*1.35)
    this.root.updateMatrixWorld(true)
    if(!this.rear)this.loose.copy(this.plane).negate().applyMatrix4(this.root.children[0].matrixWorld)
    // Distance from the nominal mount, in the moving car frame.
    this.rot.setFromAxisAngle(vec(0,1,0),f.yaw)
    this.separation=this.root.position.distanceTo(this.centre.clone().applyQuaternion(this.rot))
  }
  position(f:PathSample){
    const state=this.flight.at(f.a),start=this.start
    return state.position.clone().sub(vec(start.x-f.x,0,f.z-start.z))
  }
  dispose(){
    this.shadow.removeFromParent();this.shadow.geometry.dispose();this.shadow.material.dispose()
    this.s.renderer.localClippingEnabled=this.oldClip
    this.root.removeFromParent()
    for(const group of this.hidden)group.visible=true
    for(const [m,planes] of this.original){m.clippingPlanes=planes;m.needsUpdate=true}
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
  const capacity=5502*8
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
  private tip?:DetachedWing
  private restore?:()=>void
  private mark?:ReturnType<typeof skid>
  private value={value:0}
  private dust:T.InstancedMesh<T.BoxGeometry,T.MeshBasicMaterial>
  private hub:T.Vector3
  private piece=new T.Object3D()
  constructor(s:Studio,private fault:Fault,private frames:PathSample[]){
    this.hub=s.car.pieces.find(p=>p.key==='front-wheels'&&p.side<0)!.center
    if(fault==='wing'||fault==='rear-wing')this.tip=new DetachedWing(s,frames,fault==='rear-wing')
    else if(fault==='tyre'||fault==='floor')this.restore=flex(s.car,fault==='tyre',this.value)
    this.mark=skid(s.car,fault)
    s.scene.add(this.mark.mark)
    const sparks=fault==='floor'||fault==='suspension'
    this.dust=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
      color:sparks?0xffb342:0x15161a,toneMapped:false,transparent:sparks,blending:sparks?T.AdditiveBlending:T.NormalBlending
    }),sparks?112:46)
    this.dust.frustumCulled=false
    this.dust.count=0
    s.scene.add(this.dust)
  }
  update(f:PathSample,ms:number){
    const {fault,dust,piece,hub}=this
    const sparks=fault==='floor'||fault==='suspension',flat=fault==='tyre'
    if(this.mark){
      this.mark.mark.position.set(f.x,0,-f.z)
      this.mark.update(this.frames,ms)
    }
    this.value.value=f.loss*(sparks?1+.24*Math.sin(f.a*61)*Math.min(1,f.v/20):1)
    this.tip?.update(f,ms>faultTime)
    let count=0
    if(f.a>0&&(fault==='wing'||fault==='rear-wing'||fault==='tyre'||fault==='floor'||fault==='suspension')){
      const life=sparks?.29:.56,interval=sparks?.003:flat?.022:.006
      const end=Math.floor(Math.min(f.a,sparks?6:flat?.85:.21)/interval)
      const start=Math.max(0,Math.ceil((f.a-life)/interval))
      for(let n=start;n<=end;n++){
        const since=n*interval,time=f.a-since
        const origin=atTime(this.frames,faultTime+since*1000)
        if(origin.v<5||time<0)continue
        const q=random(n),r=random(157+n),v=origin.v
        const spread=(random(n+1111)-.5)
        const x=fault==='suspension'?hub.x:sparks?.3+q*1.15:flat?hub.x:fault==='rear-wing'?2.25+.38*q:-2.58+.38*q
        const z=fault==='suspension'||flat?hub.z:sparks?-.46-.28*r:fault==='rear-wing'?(q-.5)*1.1:-.72
        const decay=clip(1-time/life)
        const strength=Math.min(1,v/46)*decay
        const y0=sparks?0:flat?.06:fault==='rear-wing'?.84:.16
        const vy=(sparks?.18:.7)+q*(sparks?.84:1.65)
        const y=Math.max(.003,y0+vy*time-.5*g*time*time)
        if(sparks&&time>2*vy/g)continue
        // Small fragments share the car velocity at the release, then rapidly
        // shed forward momentum under illustrative quadratic drag.
        const k=sparks?.52+.66*r:.23+.45*r,flight=Math.log1p(v*time*k)/k
        const cs=Math.cos(origin.yaw),sn=Math.sin(origin.yaw)
        const behind=f.x-origin.x-flight*cs
        piece.position.set(x*cs+z*sn+behind,y,z*cs-x*sn+flight*sn+origin.z-f.z+time*spread*3.8)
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
  debrisPosition(f:PathSample){return this.tip?.position(f)}
  get debris(){
    const state=this.tip?.state
    return state?{speed:state.velocity.length()*3.6,spin:state.omega.length()*60/(2*Math.PI),hits:state.groundHits+state.carHits,impact:state.impactSpeed,separation:this.tip!.separation,grounded:state.grounded,carHits:state.carHits}:undefined
  }
  dispose(){
    this.tip?.dispose()
    this.restore?.()
    this.mark?.mark.removeFromParent()
    this.mark?.mark.geometry.dispose();this.mark?.mark.material.dispose()
    this.dust.removeFromParent();this.dust.dispose();this.dust.material.dispose();this.dust.geometry.dispose()
  }
}
