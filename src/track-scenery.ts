import * as T from 'three'
import type {CoursePoint} from './course'

// Procedural, seeded landscaping; keep every roadside object behind the
// physical rail and clear of unrelated sections of the generated circuit.
type Item={x:number;y:number;z:number;sx:number;sy:number;sz:number;angle:number;color:number}
export class TrackScenery{
  private root=new T.Group()
  private mat=new T.MeshStandardMaterial({roughness:.94,metalness:0})
  private treeGeo=new T.IcosahedronGeometry(1,2)
  private stemGeo=new T.CylinderGeometry(.46,1,1,5)
  private blockGeo=new T.BoxGeometry(1,1,1)
  private batches:T.InstancedMesh[]=[]
  private blockers:Item[]=[]
  private shadow=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({uniforms:{density:{value:.28}},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`attribute float rounded;varying vec2 shadowUV;varying float circular;void main(){shadowUV=uv;circular=rounded;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 shadowUV;varying float circular;uniform float density;void main(){float d=1.-length((shadowUV-.5)*2.);float ellipse=smoothstep(0.,.40,d);float roof=smoothstep(0.,.025,shadowUV.x)*smoothstep(0.,.025,1.-shadowUV.x)*smoothstep(0.,.11,shadowUV.y)*smoothstep(0.,.11,1.-shadowUV.y);gl_FragColor=vec4(.018,.022,.029,density*mix(roof,ellipse,circular));#include <colorspace_fragment>}`.replace(';#include',';\n#include').replace('<colorspace_fragment>}','<colorspace_fragment>\n}')}))
  private lightKey=''
  private light=new T.Vector3(1,1,1)
  private machine=new T.Object3D()
  constructor(parent:T.Object3D){parent.add(this.root);this.shadow.renderOrder=-4;this.shadow.position.y=.004;this.root.add(this.shadow)}
  replace(points:CoursePoint[],origin:number,closed:boolean){
    for(const b of this.batches){b.removeFromParent();b.dispose()}
    this.batches=[];this.blockers=[]
    const crowns:Item[]=[],trunks:Item[]=[],blocks:Item[]=[]
    const add=(list:Item[],x:number,y:number,z:number,sx:number,sy:number,sz:number,color:number,angle=0,casts=false)=>{
      const item={x:x-origin,y,z,sx,sy,sz,color,angle};list.push(item);if(casts)this.blockers.push(item)
    }
    let last=-200
    const rand=(v:number)=>{const a=Math.sin(v*78.233+12.9898)*43758.5453;return a-Math.floor(a)}
    const clear=(x:number,z:number)=>{
      for(let j=0;j<points.length;j+=3)if((points[j].x-x)**2+(points[j].z-z)**2<21**2)return false
      return true
    }
    for(const p of points){
      if(p.at-last<22)continue;last=p.at
      if(closed&&Math.abs(p.x)<245&&Math.abs(p.z)<.02&&!p.curve)continue
      for(const side of [-1,1]){
        const n=Math.round(p.x*2)+Math.round(p.z*3)+side*31,off=side*(25+rand(n)*28),x=p.x+off*Math.sin(p.heading),z=p.z+off*Math.cos(p.heading)
        if(!clear(x,z))continue
        const r=2.1+rand(n+1)*2.7,h=4.5+rand(n+7)*3.3,c=[0x435f32,0x5f7138,0x38563b,0x536b3c][Math.floor(rand(n+5)*4)]
        add(trunks,x,h*.43,z,.22,h*.86,.22,0x5c5548)
        add(crowns,x,h*.90,z,r*.90,h*.41,r*.83,c,rand(n+3)*6.28,true)
        for(let k=0;k<3;k++){
          const a=rand(n+17+k*5)*6.28,rad=r*(.46+rand(n+23+k)*.23)
          add(crowns,x+Math.cos(a)*r*.60,h*(.69+.16*rand(n+41+k)),z+Math.sin(a)*r*.60,rad,rad*1.1,rad*.83,c,rand(n+4+k)*6.28)
        }
        const bx=x+side*Math.sin(p.heading)*11, bz=z+side*Math.cos(p.heading)*11
        if(rand(n+9)>.55&&clear(bx,bz)){
          add(trunks,bx,h*.26,bz,.17,h*.52,.17,0x656052)
          add(crowns,bx,h*.57,bz,r*.67,h*.35,r*.72,0x3e5940,rand(n+6)*6.28)
        }
      }
    }
    // Main straight: give existing facade ribbons depth, piers, real roof
    // overhangs and a pit apron. Every block is behind the collision barrier.
    if(closed){
      const start=points.filter(p=>Math.abs(p.z)<.01&&Math.abs(p.x)<230&&!p.curve&&Math.abs(Math.sin(p.heading))<1e-7&&Math.cos(p.heading)>.99999)
      const min=Math.min(...start.map(p=>p.x)),max=Math.max(...start.map(p=>p.x))
      if(Number.isFinite(min)&&max-min>35){
        const startX=Math.ceil(min/10)*10,stopX=Math.floor(max/10)*10
        this.blockers.push({x:(startX+stopX)*.5-origin,y:8.68,z:-23,sx:stopX-startX,sy:.42,sz:15.3,angle:0,color:0})
        this.blockers.push({x:(startX+stopX)*.5-origin,y:11.9,z:24.5,sx:stopX-startX,sy:.35,sz:20.4,angle:0,color:0})
        for(let x=startX+5;x<max-5;x+=10){
          // Recessed pit garages, upper hospitality glazing, roof slab and
          // articulated pillars. Front faces use real geometry, not UV stripes.
          add(blocks,x,4.2,-25,9.98,8.4,13.6,0xa7a89e)
          add(blocks,x,8.68,-23,10,.42,15.3,0x9b9d95)
          add(blocks,x,2.2,-17.98,8.9,3.72,.12,0x343633)
          add(blocks,x-4.85,2.3,-17.65,.3,4.6,.72,0xc4c4b7)
          add(blocks,x,4.5,-17.6,10,.38,1.3,0xc1bfb4)
          add(blocks,x,4.12,-17.77,8.8,.23,.24,0x575e59)
          add(blocks,x,6.55,-18.08,9.32,2.65,.10,0x3d5665)
          for(let j=-3;j<=3;j++)add(blocks,x+j*1.31,6.55,-17.99,.075,2.66,.16,0xa1aaa6)
          add(blocks,x,5.13,-18.01,9.4,.14,.15,0x949a94)
          add(blocks,x,1.3,-14.0,9.8,.45,.24,[0xa2a39a,0xa7b4b3,0x6a7d77,0xa1a096][Math.abs(Math.round(x/10))%4])
          // Eight physical stepped concrete terraces, with shaded front
          // rail, muted seating and individual low-poly standing spectators.
          for(let row=0;row<9;row++){
            const z=16.8+row*1.65,y=1.10+row*.86
            add(blocks,x,y-.43,z,9.98,.88,1.65,0x929592)
            add(blocks,x,y+.07,z+.43,9.82,.14,.68,row%3===0?0x7d4439:row%3===1?0x4a5b6c:0x747b74)
            const colours=[0x4a677f,0x798271,0x96413b,0xa5aaa5,0x544c4e,0x8e7860,0x424f4f]
            for(let seat=0;seat<12;seat++){
              const id=x*3+row*11+seat*59,k=rand(id),px=x-4.6+seat*.82
              if(k<.32||seat===0)continue
              const c=colours[Math.floor(rand(id+4)*colours.length)]
              add(blocks,px,y+.4,z+.47,.34,.57,.31,c)
              add(blocks,px,y+.78,z+.47,.20,.19,.20,[0x95735b,0xd1ab90,0x604d42][Math.floor(rand(id+7)*3)])
            }
          }
          add(blocks,x,.53,16,9.98,1.06,.54,0xb2b1a7)
          add(blocks,x,11.9,24.5,10,.35,20.4,0xb4b1a4)
          add(blocks,x,11.62,14.4,10,.48,.26,0x6f2c29)
          add(blocks,x-4.6,5.7,30.4,.24,11.3,.26,0x788580)
          add(blocks,x-4.6,5.7,15.8,.18,11.3,.18,0x888d85)
        }
      }
    }
    for(const [geometry,items] of [[this.treeGeo,crowns],[this.stemGeo,trunks],[this.blockGeo,blocks]] as const){
      if(!items.length)continue
      const batch=new T.InstancedMesh(geometry,this.mat,items.length)
      for(const [i,p] of items.entries()){
        this.machine.position.set(p.x,p.y,p.z);this.machine.rotation.set(0,p.angle,0);this.machine.scale.set(p.sx,p.sy,p.sz);this.machine.updateMatrix()
        batch.setMatrixAt(i,this.machine.matrix);batch.setColorAt(i,new T.Color(p.color))
      }
      batch.computeBoundingSphere();this.root.add(batch);this.batches.push(batch)
    }
    this.lightKey='';this.weather(this.light,1,0)
  }
  weather(sun:T.Vector3,day:number,wet:number){
    this.shadow.visible=day>.08&&wet<.9
    this.shadow.material.uniforms.density.value=day*.37*(1.-wet*.78)
    const k=sun.toArray().map(x=>x.toFixed(3)).join('/');if(k===this.lightKey)return
    this.lightKey=k;this.light.copy(sun)
    const pos:number[]=[],uv:number[]=[],rounded:number[]=[],reach=Math.min(3.8,1/Math.max(.19,sun.y))
    for(const p of this.blockers){
      const x=p.x-sun.x*p.y*reach,z=p.z-sun.z*p.y*reach,rx=p.sx*.5,rz=p.sz*.5
      pos.push(x-rx,0,z-rz,x+rx,0,z-rz,x+rx,0,z+rz,x-rx,0,z-rz,x+rx,0,z+rz,x-rx,0,z+rz)
      uv.push(0,0,1,0,1,1,0,0,1,1,0,1)
      for(let i=0;i<6;i++)rounded.push(p.sy>1?1:0)
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('rounded',new T.Float32BufferAttribute(rounded,1));this.shadow.geometry.dispose();this.shadow.geometry=g
  }
  dispose(){this.root.removeFromParent();this.shadow.geometry.dispose();this.shadow.material.dispose();for(const b of this.batches)b.dispose();this.treeGeo.dispose();this.stemGeo.dispose();this.blockGeo.dispose();this.mat.dispose()}
}
