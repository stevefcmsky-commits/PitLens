import type {Object3D} from 'three'
import {roadAngle} from './drive-path.ts'
import type {GridDriver} from './grid-race.ts'

type Wheel={pivot:Object3D,spin:Object3D,radius:number,index:number}
export type GridModel={root:Object3D,wheels:Wheel[],wheelbase:number}
export function gridModel(root:Object3D):GridModel{
  // glTF loader makes node names globally unique, so use wheelIndex metadata
  // rather than assuming the exact same four display names on every team.
  const wheels:Wheel[]=root.children.flatMap(pivot=>{
    const {wheelIndex:index,radius}=pivot.userData
    const spin=pivot.children.find(c=>c.name.startsWith('axle-spin'))
    return Number.isInteger(index)&&index>=0&&index<4&&Number.isFinite(radius)&&radius>.25&&spin?[{pivot,spin,radius,index}]:[]
  })
  if(wheels.length!==4||new Set(wheels.map(w=>w.index)).size!==4)throw Error('Grid car needs four rolling wheel pivots')
  const centre=(start:number)=>wheels.filter(w=>w.index>=start&&w.index<start+2).reduce((sum,w)=>sum+w.pivot.position.x,0)*.5
  return {root,wheels,wheelbase:centre(2)-centre(0)}
}
export function rollGrid(model:GridModel,driver:Pick<GridDriver,'wheelTravel'|'steer'>){
  let changed=0
  for(const {pivot,spin,radius,index} of model.wheels){
    const turn=driver.wheelTravel[index]/radius%(Math.PI*2)
    if(Math.abs(turn-spin.rotation.z)>1e-7)changed++
    spin.rotation.z=turn
    if(index<2)pivot.rotation.y=roadAngle(driver.steer,Math.sign(pivot.position.z),model.wheelbase,2*Math.abs(pivot.position.z))
  }
  return changed
}
