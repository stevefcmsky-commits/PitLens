import * as T from 'three'
import type {Car} from './car'
import {footprint,hull,type FootPiece,type FootPoint,type Footprint} from './pursuit-collision.ts'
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
// Extract geometry, not the nominal FIA width. Clip triangles across shared
// 14 cm height slices so over/under combinations do not collide merely
// because their plan-view silhouettes touch. Build once for each loaded model.
export function modelFootprint(car:Car):Footprint{
  const previous=cache.get(car)
  if(previous)return previous
  car.root.updateWorldMatrix(true,true)
  const inverse=car.root.matrixWorld.clone().invert(),matrix=new T.Matrix4(),v=new T.Vector3()
  const pieces:FootPiece[]=[]
  for(const piece of car.pieces){
    if(!external.has(piece.key))continue
    const bins=new Map<number,{points:FootPoint[],low:number,high:number}>()
    piece.group.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const positions=o.geometry.getAttribute('position'),index=o.geometry.index
      if(!positions)return
      matrix.multiplyMatrices(inverse,o.matrixWorld)
      const vertices:Point[]=[]
      for(let i=0;i<positions.count;i++){
        v.fromBufferAttribute(positions,i).applyMatrix4(matrix)
        vertices.push([v.x,v.y,v.z])
      }
      const count=index?.count??vertices.length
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
  cache.set(car,result)
  return result
}
