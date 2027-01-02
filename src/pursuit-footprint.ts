import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {roadAngle} from './drive-path.ts'
import {flapAngle} from './wing.ts'
import type {Car} from './car'
import {footprint,hull,type FootPiece,type FootPoint,type Footprint,type RelativePose,type Surface} from './pursuit-collision.ts'
type Point=readonly [number,number,number]
const band=.14
function clip(polygon:readonly Point[],height:number,above:boolean){
  const out:Point[]=[]
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length]
    const inside=(p:Point)=>above?p[1]>=height:p[1]<=height
    if(inside(a))out.push(a)
    if(inside(a)!==inside(b)){
      const t=(height-a[1])/(b[1]-a[1])
      out.push([a[0]+t*(b[0]-a[0]),height,a[2]+t*(b[2]-a[2])])
    }
  }
  return out
}
const external=new Set(['front-wing','front-plates','nose','front-suspension','front-wheels',
  'chassis','cockpit','halo','mirrors','sidepods','floor','boards','engine-cover','cameras',
  'rear-suspension','rear-wheels','rear-wing','rear-plates','exhaust','rain-light','ftm'])
const cache=new WeakMap<Car,Footprint>()
// Narrow phase: actual exterior triangles, separated into static body,
// steering tyres and moving wing panels. Neutral vertices are cached;
// complete pose transforms are evaluated for every swept contact sample.
type Move={pivot:T.Vector3,turn:(rack:number,aero:number)=>number,axis:'y'|'z'}
type SurfaceData={vertices:number[],indices:number[],move?:Move}
class ModelSurface implements Surface{
  readonly parts
  constructor(data:SurfaceData[]){
    this.parts=data.filter(p=>p.indices.length).map(p=>{
      const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p.vertices,3)).setIndex(p.indices)
      const tree=geometry.boundsTree=new MeshBVH(geometry),bounds=tree.getBoundingBox(new T.Box3())
      return {geometry,tree,bounds,move:p.move}
    })
  }
  private place(root:T.Matrix4,rack:number,wing:number){
    return this.parts.map(p=>{
      const m=root.clone(),move=p.move
      if(move){
        const {x,y,z}=move.pivot,a=move.turn(rack,wing),rot=new T.Matrix4()
        if(move.axis==='y')rot.makeRotationY(a)
        else rot.makeRotationZ(a)
        m.multiply(new T.Matrix4().makeTranslation(x,y,z)).multiply(rot).multiply(new T.Matrix4().makeTranslation(-x,-y,-z))
      }
      return {...p,m,bounds:p.bounds.clone().applyMatrix4(m)}
    })
  }
  intersects(other:Surface,pose:RelativePose){
    if(!(other instanceof ModelSurface))return true
    const player=this.place(new T.Matrix4().makeRotationY(pose.playerYaw),pose.playerRack??0,pose.playerWing??0)
    const rival=other.place(new T.Matrix4().makeTranslation(pose.x,0,pose.z).multiply(new T.Matrix4().makeRotationY(pose.rivalYaw)),pose.rivalRack??0,pose.rivalWing??0)
    for(const a of player)for(const b of rival)if(a.bounds.intersectsBox(b.bounds)){
      if(a.tree.intersectsGeometry(b.geometry,a.m.clone().invert().multiply(b.m)))return true
    }
    return false
  }
}
// Extract geometry, not the nominal FIA width. Clip triangles across shared
// 14 cm height slices so over/under combinations do not collide merely
// because their plan-view silhouettes touch. Build once for each loaded model.
export function modelFootprint(car:Car):Footprint{
  const previous=cache.get(car)
  if(previous)return previous
  car.root.updateWorldMatrix(true,true)
  const inverse=car.root.matrixWorld.clone().invert(),matrix=new T.Matrix4(),v=new T.Vector3()
  const pieces:FootPiece[]=[],staticSurface:SurfaceData={vertices:[],indices:[]}
  const surfaces=new Map<T.Object3D,SurfaceData>()
  const front=car.pieces.find(p=>p.key==='front-wheels'&&p.center),rear=car.pieces.find(p=>p.key==='rear-wheels'&&p.center)
  if(front&&rear)for(const w of car.wheels??[])if(w.pivot.position.x<0){
    const pivot=w.pivot.position.clone(),base=rear.center.x-front.center.x
    surfaces.set(w.pivot,{vertices:[],indices:[],move:{pivot,axis:'y',turn:(rack)=>roadAngle(rack,Math.sign(pivot.z),base,Math.abs(pivot.z)*2)}})
  }
  for(const f of car.flaps??[]){
    const pivot=f.pivot.position.clone()
    surfaces.set(f.pivot,{vertices:[],indices:[],move:{pivot,axis:'z',turn:(_rack,aero)=>f.rear?flapAngle(car.team.id,aero,car.flip):-.15*aero}})
  }
  for(const piece of car.pieces){
    if(!external.has(piece.key))continue
    const bins=new Map<number,{points:FootPoint[],low:number,high:number}>()
    piece.group.traverse(o=>{
      if(!(o instanceof T.Mesh)||!o.visible)return
      const positions=o.geometry.getAttribute('position'),index=o.geometry.index
      if(!positions)return
      matrix.multiplyMatrices(inverse,o.matrixWorld)
      const vertices:Point[]=[]
      for(let i=0;i<positions.count;i++){
        v.fromBufferAttribute(positions,i).applyMatrix4(matrix)
        vertices.push([v.x,v.y,v.z])
      }
      const count=index?.count??vertices.length
      let surface=staticSurface
      for(let group:T.Object3D|null=o;group&&group!==car.root;group=group.parent){
        const moving=surfaces.get(group)
        if(moving){surface=moving;break}
      }
      const base=surface.vertices.length/3
      for(const point of vertices)surface.vertices.push(...point)
      for(let i=0;i+2<count;i+=3)for(let j=0;j<3;j++)surface.indices.push(base+(index?index.getX(i+j):i+j))
      for(let i=0;i+2<count;i+=3){
        const triangle=[0,1,2].map(j=>vertices[index?index.getX(i+j):i+j])
        const low=Math.min(...triangle.map(p=>p[1])),high=Math.max(...triangle.map(p=>p[1]))
        for(let k=Math.floor(low/band);k<=Math.floor(high/band);k++){
          const section=clip(clip(triangle,k*band,true),(k+1)*band,false)
          if(section.length<3)continue
          const item=bins.get(k)??{points:[],low:Infinity,high:-Infinity}
          for(const [x,y,z] of section){
            item.points.push([x,z]);item.low=Math.min(item.low,y);item.high=Math.max(item.high,y)
          }
          bins.set(k,item)
        }
      }
    })
    for(const {points,low,high} of bins.values()){
      const shape=hull(points)
      if(shape.length>=3)pieces.push({points:shape,low,high})
    }
  }
  const result=footprint(pieces)
  if(staticSurface.indices.length||surfaces.size)result.surface=new ModelSurface([staticSurface,...surfaces.values()])
  cache.set(car,result)
  return result
}
