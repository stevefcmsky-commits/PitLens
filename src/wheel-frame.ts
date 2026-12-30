// Measurements in the imported wheel's local XY plane, centred on its bearing.
// Some meshes already contain camber and non-uniform scaling. The direction
// along the spindle and the normal to the rim need not be identical after scale.
export type WheelFrame={slope:number,axis:number,scale:number}
type Point=readonly [number,number,number]
function span(points:Point[],a:0|1|2,b:1|2,k:number){
  let lo=Infinity,hi=-Infinity
  for(const p of points){
    const v=p[a]-k*p[b]
    if(v<lo)lo=v
    if(v>hi)hi=v
  }
  return hi-lo
}
// A projected width is a convex function of shear. Minimise the sidewall
// width first, then the rim diameter, to locate the two axes independently.
function narrowest(points:Point[],a:1|2,b:1|2){
  let lo=-.1,hi=.1
  for(let i=0;i<20;i++){
    const third=(hi-lo)/3
    if(span(points,a,b,lo+third)>span(points,a,b,hi-third))lo+=third
    else hi-=third
  }
  return (lo+hi)/2
}
export function wheelFrame(points:Point[],radius:number):WheelFrame{
  const flat={slope:0,axis:0,scale:1}
  const tyre:Point[]=[],rim:Point[]=[]
  const cut=(.74*radius)**2
  for(const p of points)(p[0]**2+p[1]**2>cut?tyre:rim).push(p)
  if(!tyre.length||!rim.length)return flat
  const slope=narrowest(tyre,2,1)
  if(Math.abs(slope)<.002)return flat
  const measured=narrowest(rim,1,2)
  const axis=Math.abs(slope+measured)<.012?measured:-slope
  const scale=span(tyre,1,2,axis)/span(tyre,0,2,0)
  return {slope,axis,scale:Math.abs(scale-1)<.02?scale:1}
}
