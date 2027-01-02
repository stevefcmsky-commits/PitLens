import * as T from 'three'
import type {CoursePoint} from './course'

// Procedural, seeded landscaping; keep every roadside object behind the
// physical rail and clear of unrelated sections of the generated circuit.
type Item={x:number;y:number;z:number;sx:number;sy:number;sz:number;angle:number;color:number}
export class TrackScenery{
  private root=new T.Group()
  private mat=new T.MeshStandardMaterial({roughness:.94,metalness:0})
  private treeGeo=new T.IcosahedronGeometry(1,1)
  private stemGeo=new T.CylinderGeometry(.46,1,1,5)
  private blockGeo=new T.BoxGeometry(1,1,1)
  private batches:T.InstancedMesh[]=[]
  private machine=new T.Object3D()
  constructor(parent:T.Object3D){parent.add(this.root)}
  replace(points:CoursePoint[],origin:number,closed:boolean){
    for(const b of this.batches)b.removeFromParent()
    this.batches=[]
    const crowns:Item[]=[],trunks:Item[]=[],blocks:Item[]=[]
    const add=(list:Item[],x:number,y:number,z:number,sx:number,sy:number,sz:number,color:number,angle=0)=>list.push({x:x-origin,y,z,sx,sy,sz,color,angle})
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
        add(crowns,x,h*.84,z,r,h*.60,r*.87,c,rand(n+3)*6.28)
        add(crowns,x+r*.45,h*.72,z+r*.31,r*.66,r*.72,r*.65,c,rand(n+4)*6.28)
      }
    }
    // Main straight: give existing facade ribbons depth, piers, real roof
    // overhangs and a pit apron. Every block is behind the collision barrier.
    if(closed){
      const start=points.filter(p=>Math.abs(p.z)<.01&&Math.abs(p.x)<230&&!p.curve&&Math.abs(Math.sin(p.heading))<1e-7&&Math.cos(p.heading)>.99999)
      const min=Math.min(...start.map(p=>p.x)),max=Math.max(...start.map(p=>p.x))
      if(Number.isFinite(min)&&max-min>35){
        for(let x=Math.ceil(min/10)*10+5;x<max-5;x+=10){
          add(blocks,x,4.2,-25,9.98,8.4,13.6,0xa9aa9d)
          add(blocks,x,8.68,-23,10,0.46,15.3,0x858d92)
          add(blocks,x,2.2,-17.45,.27,4.4,.34,0xd9d6c9)
          add(blocks,x,4.65,-16.9,10,.42,1.4,0xbdbdb1)
          add(blocks,x,6.6,-18.08,9.2,2.25,.10,0x344451)
          add(blocks,x,3.0,31,9.98,6,3.7,0x797e73)
          add(blocks,x,11.7,25,10,.31,20.4,0xbcc0be,-.00)
          add(blocks,x,11.92,25,10,.12,20.4,0x6a7375)
          add(blocks,x,11.45,14.9,10,.45,.24,0x8a2521)
          add(blocks,x-4.9,5.7,30.4,.21,11.3,.21,0x8b9190)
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
  }
  dispose(){this.root.removeFromParent();for(const b of this.batches)b.dispose();this.treeGeo.dispose();this.stemGeo.dispose();this.blockGeo.dispose();this.mat.dispose()}
}
