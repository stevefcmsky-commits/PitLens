import {CatmullRomCurve3,Vector3,MathUtils} from 'three'

export const duration=10.8
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)

// Integrate a smooth velocity ramp at both ends. The camera only slows at
// the beginning and the hand-off, never at the individual control points.
function distance(t:number){
  const span=.13
  const u=Math.min(t,1-t)/span
  const s=(u<1?span*u*u*u*(1-u*.5):Math.min(t,1-t)-span*.5)/(1-span)
  return t<.5?s:1-s
}

// One continuous dolly. Local -X is the nose. The path rises above the
// cockpit rim, passes the rear axle and returns on the other side.
export class Flyby {
  private position=new CatmullRomCurve3([
    v(-3.61,.256,.22),v(-3.56,.318,-.77),v(-2.9,.47,-1.46),
    v(-1.86,.81,-1.59),v(-1.05,1.32,-1.13),v(-.51,1.48,-.48),
    v(.25,1.35,-.93),v(1.36,.87,-1.57),v(2.65,.56,-1.36),
    v(3.60,.738,-.16),v(3.78,1.26,1.83),v(2.46,1.76,3.95),
    v(.23,2.04,5.35),v(-2.32,2.35,5.86),v(-4.26,2.54,5.83)
  ],false,'catmullrom',.48)
  private aim=new CatmullRomCurve3([
    v(-2.46,.225,.065),v(-2.37,.267,-.318),v(-2.06,.334,-.34),
    v(-1.38,.49,-.21),v(-.77,.67,-.07),v(-.69,.639,0),
    v(-.05,.69,-.06),v(.72,.505,-.17),v(1.82,.47,-.235),
    v(2.03,.584,0),v(1.36,.54,.06),v(.48,.5,.09),
    v(.10,.47,.04),v(0,.46,0),v(0,.46,0)
  ],false,'catmullrom',.48)
  private eye=new Vector3()
  private target=new Vector3()
  sample(t:number,aspect:number){
    const p=distance(MathUtils.clamp(t,0,1))
    const eye=this.position.getPoint(p,this.eye),target=this.aim.getPoint(p,this.target)
    const portrait=MathUtils.clamp((1.78-aspect)/1.23,0,1)
    const wide=MathUtils.smoothstep(p,.62,1)
    const blend=MathUtils.smootherstep(p,.76,1)
    // Keep the close passes at the same physical distance on narrow screens.
    const fov=47+portrait*22+7*Math.sin(Math.PI*p)**2-14*wide
    const bank=Math.sin(2*Math.PI*p)*.042*(1-wide)
    return {eye,target,fov,bank,blend}
  }
}
