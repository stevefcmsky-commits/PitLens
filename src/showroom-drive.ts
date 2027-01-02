import {Box3,Vector3,type PerspectiveCamera} from 'three'

// The car's local nose is at -X. Move both cars along that same ground
// lane at an equal distance: no screen-space slide and no intersection.
export function convoyTravel(progress:number,distance:number){
  const t=Math.max(0,Math.min(1,progress))
  const travel=t*t*(3-2*t)*distance
  return {out:-travel,in:distance-travel,travel}
}

function edge(box:Box3,camera:PerspectiveCamera,x:number,right:boolean){
  let extremum=right?Infinity:-Infinity
  for(const a of [box.min.x,box.max.x])for(const b of [box.min.y,box.max.y])for(const c of [box.min.z,box.max.z]){
    const p=new Vector3(a+x,b,c)
    const depth=-p.clone().applyMatrix4(camera.matrixWorldInverse).z
    // A vertex behind the near plane cannot by itself prove a clean exit.
    if(depth<=camera.near)return false
    const ndc=p.project(camera).x
    extremum=right?Math.min(extremum,ndc):Math.max(extremum,ndc)
  }
  return right?extremum>1.035:extremum< -1.035
}

// Find the sweep distance from the actual hero-camera framing, including
// portrait layouts and asymmetric bodywork. At either end the other car is
// beyond the viewport. Keep the bumpers apart throughout.
export function garageDistance(camera:PerspectiveCamera,outgoing:Box3,incoming:Box3){
  let d=Math.max(6.2,outgoing.max.x-incoming.min.x+.45)
  while(d<18&&!edge(incoming,camera,d,true))d+=.25
  while(d<18&&!edge(outgoing,camera,-d,false)){
    // Once the outgoing car is entirely outside the left edge the same
    // camera ray continues to exclude it, even after crossing the near plane.
    // Test a smaller distance first to avoid treating a behind-camera point
    // as an on-screen one at the larger incoming distance.
    let left=false
    for(let x=5;x<d;x+=.25)if(edge(outgoing,camera,-x,false)){left=true;break}
    if(left)break
    d+=.25
  }
  return d
}