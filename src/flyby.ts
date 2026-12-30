import {CatmullRomCurve3,Vector3,MathUtils} from 'three'

export const duration=7.55
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)

// Integrate a smooth velocity ramp at both ends. The camera only slows at
// the beginning and the hand-off, never at the individual control points.
function distance(t:number){
  const span=.13
  const u=Math.min(t,1-t)/span
  const s=(u<1?span*u*u*u*(1-u*.5):Math.min(t,1-t)-span*.5)/(1-span)
  return t<.5?s:1-s
}

// One sweep from a wide grid portrait, past the front axle and cockpit,
// around the rear wing and back to the actual showroom framing.
export class Flyby {
  private position=new CatmullRomCurve3([
    v(-4.55,1.51,-6.88),v(-3.05,1.13,-6.55),v(-.9,.82,-5.9),
    v(-.08,.7,-4.56),v(-.93,.93,-2.74),v(-1.09,1.29,-1.48),
    v(-.39,1.55,-.86),v(.85,1.44,-1.33),v(2.44,1.09,-1.67),
    v(3.73,.77,-.98),v(4.53,.74,.5),v(4.08,1.07,2.82),
    v(1.24,1.63,5.66),v(-2.48,2.17,6.12),v(-4.4,2.6,6.1)
  ],false,'catmullrom',.45)
  private aim=new CatmullRomCurve3([
    v(-.28,.51,0),v(-.14,.5,0),v(-.08,.5,0),
    v(-.4,.48,0),v(-1.06,.44,-.15),v(-.83,.57,-.11),
    v(-.33,.68,0),v(.31,.56,0),v(1.38,.49,-.19),
    v(1.89,.54,-.06),v(1.13,.53,0),v(.5,.5,0),
    v(.14,.47,0),v(0,.46,0),v(0,.46,0)
  ],false,'catmullrom',.45)
  private eye=new Vector3()
  private target=new Vector3()
  sample(t:number,aspect:number){
    const p=distance(MathUtils.clamp(t,0,1))
    const eye=this.position.getPoint(p,this.eye),target=this.aim.getPoint(p,this.target)
    const portrait=MathUtils.clamp((1.78-aspect)/1.23,0,1)
    const wide=MathUtils.smoothstep(p,.62,1)
    const blend=MathUtils.smootherstep(t,.666,1)
    // Keep the close passes at the same physical distance on narrow screens.
    const start=MathUtils.clamp(2*Math.atan((.53-.125*portrait)/aspect)*180/Math.PI,18,97)
    const fov=MathUtils.lerp(start,47+portrait*22+7*Math.sin(Math.PI*p)**2-14*wide,MathUtils.smootherstep(p,.02,.34))
    const bank=Math.sin(2*Math.PI*p)*.042*(1-wide)
    return {eye,target,fov,bank,blend}
  }
}
