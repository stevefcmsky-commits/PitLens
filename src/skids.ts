import * as T from 'three'
import type {Bench} from './bench'
import {clamp} from './contact'

// Each quad uses the same two attributes. The meshed trail lies on the road,
// while smoke quads expand in the camera plane. Reuse the oldest slot.
function batch(capacity:number,material:T.ShaderMaterial,order:number){
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage)
  const data=new T.BufferAttribute(new Float32Array(capacity*16),4).setUsage(T.DynamicDrawUsage)
  const uv=[],index=[]
  for(let i=0;i<capacity;i++){
    const k=i*4
    index.push(k,k+1,k+2,k+1,k+2,k+3)
    uv.push(-1,-1,1,-1,-1,1,1,1)
  }
  geo.setIndex(index);geo.setDrawRange(0,0)
  geo.setAttribute('position',pos);geo.setAttribute('sampleData',data)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const mesh=new T.Mesh(geo,material)
  mesh.renderOrder=order;mesh.frustumCulled=false
  let head=0
  function next(){
    const k=head++%capacity
    geo.setDrawRange(0,Math.min(head,capacity)*6)
    pos.needsUpdate=data.needsUpdate=true
    return k*4
  }
  return {mesh,pos,data,next,reset(){head=0;geo.setDrawRange(0,0)}}
}

export class Skids {
  private clock={value:0}
  private until=0
  private originX=0
  private originZ=0
  private last=Array.from({length:4},()=>({x:0,z:0,tx:0,tz:0,ink:0,next:0}))
  private marks=batch(768,new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`attribute vec4 sampleData; varying vec2 tread;
      void main(){
        tread=vec2(uv.x,sampleData.x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 tread;
      void main(){
        float edge=1.-smoothstep(.64,1.,abs(tread.x));
        float grooves=.82+.08*cos(tread.x*35.)+.10*cos(tread.x*78.);
        gl_FragColor=vec4(.004,.005,.006,tread.y*edge*grooves);
      }`
  }),-4)
  private smoke=batch(512,new T.ShaderMaterial({
    uniforms:{clock:this.clock},side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`attribute vec4 sampleData; uniform float clock;
      varying vec2 coord; varying vec3 life;
      void main(){
        float age=clock-sampleData.x,heat=sampleData.y;
        if(age>1.68){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p=position;
        p.xz+=sampleData.zw*(1.-exp(-age*2.7))*.28;
        p.y+=age*(.63+.21*heat);
        float r=.31+age*(.6+.35*heat);
        vec4 centre=modelViewMatrix*vec4(p,1.);
        // Stretch the young wake along the footprint's projected motion.
        vec2 sweep=(modelViewMatrix*vec4(sampleData.z,0.,sampleData.w,0.)).xy;
        vec2 tangent=sweep/max(.001,length(sweep));
        centre.xy+=uv*r+tangent*(dot(tangent,uv)*.24*length(sweep));
        coord=uv;life=vec3(age,heat,sampleData.x*11.);
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`varying vec2 coord; varying vec3 life;
      float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float d=dot(coord,coord);
        if(d>1.)discard;
        vec2 p=coord*2.4+vec2(life.z,-life.x*.56);
        float curl=noise(p)*.55+noise(p*2.2+life.x)*.3+noise(p*5.)*.15;
        float soft=1.-smoothstep(.05,1.,d+.52*(.5-curl));
        float fade=(.48+.52*smoothstep(0.,.08,life.x))*exp(-1.8*life.x)*(1.-smoothstep(.7,1.68,life.x));
        gl_FragColor=vec4(vec3(.52,.56,.61)+curl*.4,soft*fade*life.y*(.115+curl*.26));
      }`
  }),3)
  constructor(parent:T.Object3D){
    parent.add(this.marks.mesh,this.smoke.mesh)
  }
  get fading(){return this.clock.value<this.until}
  show(visible:boolean){this.marks.mesh.visible=this.smoke.mesh.visible=visible}
  update(b:Bench,dt:number){
    const d=b.dynamics,{x,z,heading,halfTrack,rearOffset,wheelbase}=d.path
    const now=this.clock.value+=dt
    const c=Math.cos(heading),s=Math.sin(heading)
    if(Math.abs(x-this.originX)>1024||Math.abs(z-this.originZ)>1024){
      // Keep tyre marks stable on very long runs without large GPU coordinates.
      for(const layer of [this.marks,this.smoke]){
        const pos=layer.pos
        for(let i=0;i<pos.count;i++)pos.setXYZ(i,pos.getX(i)+this.originX-x,pos.getY(i),pos.getZ(i)+this.originZ-z)
        pos.needsUpdate=true
      }
      this.originX=x;this.originZ=z
    }
    for(const layer of [this.marks,this.smoke])layer.mesh.position.set(this.originX-x,0,this.originZ-z)
    for(let i=0;i<4;i++){
      const w=d.tyres[i],prev=this.last[i],side=w.side
      const a=rearOffset-(w.front?wheelbase:0),y=halfTrack[w.front?0:1]*side
      const px=x+a*c+y*s,pz=z-a*s+y*c
      const dx=px-prev.x,dz=pz-prev.z,len=Math.hypot(dx,dz)
      const ink=clamp((Math.max(w.skid,w.scrub*.86)-.15)*1.22)
      if(ink&&prev.ink&&len>.015&&len<12){
        const r=w.front?.15:.19
        const tx=-dz*r/len,tz=dx*r/len
        const {pos,data,next}=this.marks,k=next()
        for(let j=0;j<4;j++){
          const sign=j%2?1:-1,begin=j<2
          pos.setXYZ(k+j,(begin?prev.x+sign*prev.tx:px+sign*tx)-this.originX,-.004,
            (begin?prev.z+sign*prev.tz:pz+sign*tz)-this.originZ)
          data.setX(k+j,begin?prev.ink:ink)
        }
        prev.tx=tx;prev.tz=tz
      }else if(!prev.ink){prev.tx=s*.12;prev.tz=c*.12}
      if(ink>.22&&w.slipWork>6000&&len<12){
        // Interpolate along the driven arc even when a render frame spans
        // several metres. Preserve the age of each individual emission.
        const step=clamp(.24/Math.max(1,b.speed/3.6),.009,.041)
        const heat=ink*clamp((w.temperature-45)/40,.48,1)
        for(let time=Math.max(prev.next,now-dt);time<=now;time+=step){
          const {pos,data,next}=this.smoke,k=next()
          const f=dt>0?(now-time)/dt:0
          const wake=(1.15+Math.random()*.84)*side
          const along=clamp(b.speed/64)*(.8+Math.random()*.55)
          for(let j=0;j<4;j++){
            pos.setXYZ(k+j,px-this.originX-dx*f,.15,pz-this.originZ-dz*f)
            data.setXYZW(k+j,time,heat,c*along+s*wake,-s*along+c*wake)
          }
          prev.next=time+step
          this.until=time+1.78
        }
      }
      prev.x=px;prev.z=pz;prev.ink=ink
    }
  }
  reset(){
    for(const p of this.last)p.ink=p.next=0
    this.until=this.clock.value=0
    this.marks.reset();this.smoke.reset()
  }
  dispose(){
    for(const {mesh} of [this.marks,this.smoke]){
      mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose()
    }
  }
}
