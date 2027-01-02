// Screen-relative roll from the DeviceOrientation gravity vector. The
// W3C axes are fixed to the device, so raw gamma is not landscape-safe.
// Alpha/compass is unnecessary: we use gravity, not an absolute heading.
const rad=Math.PI/180,deg=1/rad
const finite=(n:number|null):n is number=>typeof n==='number'&&Number.isFinite(n)
export function screenRoll(beta:number|null,gamma:number|null,screenAngle:number){
  if(!finite(beta)||!finite(gamma)||!Number.isFinite(screenAngle))return undefined
  const b=beta*rad,g=gamma*rad,a=screenAngle*rad
  const x=-Math.cos(b)*Math.sin(g),y=Math.sin(b)
  const sx=Math.cos(a)*x-Math.sin(a)*y,sy=Math.sin(a)*x+Math.cos(a)*y
  // If the phone lies almost flat, rotating it like a steering wheel
  // cannot be distinguished from compass yaw with gravity alone.
  if(Math.hypot(sx,sy)<.22)return undefined
  return Math.atan2(-sx,sy)*deg
}
export const turnDifference=(a:number,b:number)=>Math.atan2(Math.sin((a-b)*rad),Math.cos((a-b)*rad))*deg
export function tiltCommand(degrees:number,dead=2.5,full=35){
  const x=Math.min(1,Math.max(0,(Math.abs(degrees)-dead)/(full-dead)))
  return Math.sign(degrees)*(.35*x+.65*x**1.4)
}
export class TiltFilter{
  private neutral?:number
  private target=0
  private angle?:number
  value=0
  get calibrated(){return this.neutral!==undefined}
  get demanded(){return this.target}
  reset(){this.neutral=undefined;this.target=this.value=0;this.angle=undefined}
  read(beta:number|null,gamma:number|null,angle:number){
    if(this.angle!==angle)this.reset()
    this.angle=angle
    const roll=screenRoll(beta,gamma,angle)
    if(roll===undefined){this.reset();return false}
    this.neutral??=roll
    this.target=tiltCommand(turnDifference(roll,this.neutral))
    return true
  }
  step(dt:number){
    this.value+=(this.target-this.value)*(1-Math.exp(-Math.max(0,dt)/.095))
    if(Math.abs(this.target-this.value)<.002)this.value=this.target
    return this.value
  }
}

export type InputMode='touch'|'desktop'
export type InputPreference='auto'|InputMode
export type InputCapabilities={coarse:boolean,fine:boolean,hover:boolean,touchPoints:number,shortSide:number}
export function autoInputMode(c:InputCapabilities,recentTouch=false):InputMode{
  // Touch-capable laptops with a fine/hover primary pointer are PCs
  // unless the player actually chooses to use touch controls.
  if(recentTouch)return 'touch'
  return c.coarse||!c.hover&&!c.fine&&c.touchPoints>0&&c.shortSide<=1024?'touch':'desktop'
}
