import {Mesh,Vector3} from 'three'
import type {Car,Part} from './car.ts'

// Fractions within the assembled part. They locate a region, not a point
// in space: a pin must coincide with a vertex of the visible mesh.
export const pins:[Part,number,number,number,string][]=[
  ['front-wing',.43,.39,.82,'lead'],
  ['halo',.4,.91,.8,'middle'],
  ['rear-wing',.53,.89,.69,'tail'],
  ['sidepods',.42,.58,.93,'low'],
  ['ftm',.5,.64,.7,'tail-fin']
]

export function surfacePoint(piece:Pick<Car['pieces'][number],'group'|'size'|'center'>,x:number,y:number,z:number){
  const target=new Vector3(x-.5,y-.5,z-.5).multiply(piece.size).add(piece.center)
  const point=new Vector3()
  let anchor:Vector3|undefined
  let best=Infinity
  piece.group.traverseVisible(obj=>{
    if(!(obj instanceof Mesh))return
    const positions=obj.geometry.getAttribute('position')
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(obj.matrixWorld)
      const score=point.distanceToSquared(target)
      if(score<best){
        best=score
        anchor??=new Vector3()
        anchor.copy(point)
      }
    }
  })
  return anchor
}
