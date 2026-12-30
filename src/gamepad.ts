// The W3C standard layout is common to Xbox and PlayStation controllers.
// Leave unmapped devices alone: their axes may idle at full deflection.
export type PadSample=Pick<Gamepad,'mapping'|'buttons'|'axes'|'index'|'connected'|'id'>
export function axis(n:number,dead=.12){
  const mag=Math.min(1,Math.abs(n))
  if(!Number.isFinite(n)||mag<=dead)return 0
  const x=(mag-dead)/(1-dead)
  return Math.sign(n)*x
}
// Keep the physical trigger's scale above the idle noise floor.
const trigger=(n:number)=>Number.isFinite(n)&&n>.035?Math.min(1,n):0
export class DrivingPad{
  private index=-1
  private id=''
  private held=0
  private edges=0
  private blocked=true
  steer=0
  gas=0
  brake=0
  lookX=0
  lookY=0
  get connected(){return this.index>=0}
  pressed(i:number){return !!(this.edges&(1<<i))}
  guard(){this.blocked=true;this.gas=this.brake=0}
  read(pad?:PadSample,busy=false){
    this.edges=0
    this.steer=this.gas=this.brake=this.lookX=this.lookY=0
    if(!pad?.connected||pad.mapping!=='standard'){
      this.guard();this.index=-1;this.held=0
      return
    }
    let keys=0
    for(let i=0;i<16;i++)if(pad.buttons[i]?.pressed)keys|=1<<i
    const same=pad.index===this.index&&pad.id===this.id
    if(!same)this.guard()
    if(same)this.edges=keys&~this.held
    this.index=pad.index;this.id=pad.id;this.held=keys
    const gas=trigger(pad.buttons[7]?.value)
    const brake=trigger(pad.buttons[6]?.value)
    if(busy)this.guard()
    else if(!gas&&!brake)this.blocked=false
    if(!this.blocked){this.brake=brake;this.gas=brake?0:gas}
    this.steer=Number(!!(keys&32768))-Number(!!(keys&16384))||axis(pad.axes[0])
    this.lookX=axis(pad.axes[2],.16)
    this.lookY=axis(pad.axes[3],.16)
  }
  poll(busy=false){
    let pad:Gamepad|undefined
    if(!document.hidden&&document.hasFocus()){
      try{
        const pads=navigator.getGamepads?.()
        if(pads){
          const last=pads[this.index]
          pad=last?.connected?last:pads.find((p):p is Gamepad=>!!p?.connected&&p.mapping==='standard')
        }
      }catch{/* Gamepad access may be disabled by the embedding page. */}
    }
    this.read(pad,busy)
  }
  orbit(s:{desired:{yaw:number,elevation:number},rotating:boolean,changed:boolean},dt:number,minimum=.035){
    if(!this.lookX&&!this.lookY)return
    s.desired.yaw-=this.lookX*dt*1.98
    s.desired.elevation=Math.max(minimum,Math.min(1.55,s.desired.elevation+this.lookY*dt*1.36))
    s.rotating=false;s.changed=true
  }
}
