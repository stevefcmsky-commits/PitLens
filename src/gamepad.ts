// The W3C standard layout is common to Xbox and PlayStation controllers.
// Leave unmapped devices alone: their axes may idle at full deflection.
import {rigDevices,rigRead,rigSettings,type RigProfile,type RigDevices,type PadSample} from './rig-input.ts'
export type {PadSample} from './rig-input.ts'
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
  private rigMode=false
  private rigConnected=false
  private rigGeneration=-1
  private rigIdentity=''
  steer=0
  gas=0
  brake=0
  lookX=0
  lookY=0
  get connected(){return this.rigMode?this.rigConnected:this.index>=0}
  get rig(){return this.rigMode}
  get armed(){return this.connected&&!this.blocked}
  pressed(i:number){return !!(this.edges&(1<<i))}
  guard(){this.blocked=true;this.gas=this.brake=0}
  read(pad?:PadSample,busy=false){
    if(this.rigMode){this.guard();this.rigMode=false;this.index=-1;this.held=0}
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
  readRig(p:RigProfile,devices:RigDevices,generation:number,busy=false){
    this.edges=0;this.steer=this.gas=this.brake=this.lookX=this.lookY=0
    const identity=[p.steer,p.gas,p.brake,p.down,p.up,p.boost].map(s=>s?devices.get(s.device)?.index??'missing':'').join('/')
    if(!this.rigMode||!this.rigConnected||this.rigGeneration!==generation||this.rigIdentity!==identity){this.guard();this.held=0}
    this.rigMode=true;this.rigGeneration=generation;this.rigIdentity=identity
    const value=rigRead(p,devices)
    this.rigConnected=!!value
    if(!value){this.guard();this.held=0;return}
    if(busy){this.guard();this.held=value.keys;return}
    // A plugged-in wheel can report pedal endpoints as idle until calibrated.
    // After reconnecting, changing a binding, or losing focus, require neutral.
    if(this.blocked){
      this.held=value.keys
      if(value.gas>.02||value.brake>.02||Math.abs(value.steer)>.12||value.keys)return
      this.blocked=false
    }else this.edges=value.keys&~this.held
    this.held=value.keys;this.steer=value.steer
    this.brake=value.brake;this.gas=value.brake?0:value.gas
  }
  poll(busy=false){
    const modal=!!document.querySelector('dialog[open]')
    let pads:(Gamepad|null)[]=[]
    if(!document.hidden&&document.hasFocus()&&!modal){
      try{pads=Array.from(navigator.getGamepads?.()??[])}catch{/* Gamepad access may be disabled by the embedding page. */}
    }
    const {profile,generation}=rigSettings()
    if(profile?.enabled){this.readRig(profile,rigDevices(pads),generation,busy||modal);return}
    const last=pads[this.index]
    const pad=last?.connected?last:pads.find((p):p is Gamepad=>!!p?.connected&&p.mapping==='standard')
    this.read(pad,busy||modal)
  }
  orbit(s:{desired:{yaw:number,elevation:number},rotating:boolean,changed:boolean},dt:number,minimum=.035){
    if(!this.lookX&&!this.lookY)return
    s.desired.yaw-=this.lookX*dt*1.98
    s.desired.elevation=Math.max(minimum,Math.min(1.55,s.desired.elevation+this.lookY*dt*1.36))
    s.rotating=false;s.changed=true
  }
}
