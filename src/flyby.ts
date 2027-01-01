import {Vector3,MathUtils,type PerspectiveCamera} from 'three'

const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const {clamp,lerp,smootherstep}=MathUtils

// A uniform cubic B-spline keeps both velocity and acceleration continuous,
// including the tight turn over the cockpit. Extend the first and last poses
// by reflection so the opening grid and the showroom have exact endpoints.
function rail(knots:Vector3[]){
  const end=knots.length-1
  const points=[knots[0].clone().multiplyScalar(2).sub(knots[1]),...knots,
    knots[end].clone().multiplyScalar(2).sub(knots[end-1])]
  return (s:number,out:Vector3)=>{
    const u=s*end,i=Math.min(end-1,Math.floor(u)),t=u-i,r=1-t
    return out.copy(points[i]).multiplyScalar(r*r*r/6)
      .addScaledVector(points[i+1],(4-6*t*t+3*t*t*t)/6)
      .addScaledVector(points[i+2],(4-6*r*r+3*r*r*r)/6)
      .addScaledVector(points[i+3],t*t*t/6)
  }
}

// Integral of smoothstep, with a longer coast at the end.
function distance(t:number){
  const start=.092,stop=.22
  const ramp=(x:number)=>x*x*x*(1-.5*x)
  const length=1-(start+stop)/2
  if(t<start)return start*ramp(t/start)/length
  if(t>1-stop)return 1-stop*ramp((1-t)/stop)/length
  return (t-.5*start)/length
}

const path=rail([
  v(-4.55,1.51,-6.88),v(-3.6,1.17,-6.63),v(-2.12,.86,-6.13),
  v(-.73,.64,-5.23),v(-.82,.64,-3.89),v(-1.36,.85,-2.66),
  v(-1.29,1.17,-1.79),v(-.85,1.47,-1.21),v(-.24,1.57,-.92),
  v(.51,1.38,-1.06),v(1.52,.94,-1.48),v(2.82,.68,-1.52),
  v(4.18,.61,-.74),v(4.92,.76,.76),v(4.24,1.04,2.83),
  v(1.92,1.59,4.93),v(-.86,2.06,5.88),v(-3.28,2.39,6.06),v(-4.48,2.55,5.81)
])
const aim=rail([
  v(-.28,.51,0),v(-.17,.5,0),v(-.11,.49,0),
  v(-.13,.48,0),v(-.48,.46,-.05),v(-1,.45,-.12),
  v(-.93,.54,-.11),v(-.63,.63,-.05),v(-.24,.68,0),
  v(.34,.58,0),v(.96,.51,-.1),v(1.68,.49,-.12),
  v(1.87,.52,-.04),v(1.14,.51,0),v(.46,.5,0),
  v(.12,.47,0),v(0,.46,0),v(-.14,.46,0),v(-.3,.46,0)
])

export class Flyby {
  private eye=new Vector3()
  private target=new Vector3()
  private finalAim=new Vector3()
  // The studio supplies its current projection each frame, including resize.
  apply(cam:PerspectiveCamera,progress:number,lookX=0,lookY=0){
    const t=clamp(progress,0,1),p=distance(t)
    const eye=path(p,this.eye),target=aim(p,this.target)
    const portrait=clamp((1.78-cam.aspect)/1.23,0,1)
    const start=clamp(2*Math.atan((.49-.108*portrait)/cam.aspect)*180/Math.PI,16,99)
    const close=46+portrait*24+6*Math.sin(Math.PI*p)**2
    const wide=smootherstep(p,.64,.99)
    const fov=lerp(start,close,smootherstep(p,.025,.36))-wide*(13+portrait*3)
    const blend=smootherstep(t,.745,1)
    const glance=1-smootherstep(t,0,.15)
    eye.x+=lookX*.24*glance
    eye.y+=lookY*.13*glance
    const radius=eye.distanceTo(target)
    cam.getWorldDirection(this.finalAim)
    const finalRadius=-this.finalAim.dot(cam.position)
    this.finalAim.multiplyScalar(finalRadius).add(cam.position)
    // Blend the height visible at the focus plane. Interpolating distance
    // and zoom separately makes the car shrink then lurch forward on phones.
    const height=lerp(radius*Math.tan(fov*Math.PI/360),
      finalRadius*Math.tan(cam.fov*Math.PI/360),blend)
    cam.fov=lerp(fov,cam.fov,blend)
    eye.sub(target).normalize()
    cam.position.sub(this.finalAim).normalize().lerp(eye,1-blend).normalize()
    target.lerp(this.finalAim,blend)
    cam.position.multiplyScalar(height/Math.tan(cam.fov*Math.PI/360)).add(target)
    cam.lookAt(target)
    cam.rotateZ(Math.sin(2*Math.PI*p)*.024*(1-wide))
    const offset=cam.projectionMatrix.elements[9]
    cam.near=lerp(.018,cam.near,blend)
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[9]=offset*blend
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
  }
}
