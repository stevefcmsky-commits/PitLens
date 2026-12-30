import {Service,type Compound} from './service.ts'

export type WheelState={stage:number,progress:number,running:boolean}
export type StopStatus={phase:Service['phase'],auto:boolean,seconds:number,wheels:WheelState[]}
export type StopCommand={op:'finish'|'release'|'wheel',index?:number,stage?:number}

export function statusOf(s:Service):StopStatus{
  return {phase:s.phase,auto:s.auto,seconds:Math.round(s.seconds*100)/100,
    wheels:s.tyres.map(w=>({...w,progress:Math.round(w.progress*100)/100}))}
}
export function validStatus(data:unknown):data is StopStatus{
  const s=data as StopStatus
  return ['approach','ready','up','work','down','done'].includes(s?.phase)&&
    typeof s.auto==='boolean'&&Number.isFinite(s.seconds)&&Array.isArray(s.wheels)&&s.wheels.length===4&&
    s.wheels.every(w=>Number.isInteger(w?.stage)&&w.stage>=0&&w.stage<=3&&Number.isFinite(w.progress)&&w.progress>=0&&w.progress<=1&&typeof w.running==='boolean')
}

// The stage number makes a delayed tap from the other screen harmless.
export class CrewService extends Service{
  constructor(tyre:Compound,manual:boolean){
    super()
    this.compound=tyre
    this.auto=!manual
  }
  override tick(dt:number,speed:number){
    super.tick(dt,speed)
    if(this.phase==='ready')this.start(this.auto)
  }
  command(message:unknown){
    const m=message as StopCommand
    if(this.auto||this.phase==='down'||this.phase==='done')return false
    if(m?.op==='finish'){this.auto=true;return true}
    if(this.phase!=='work')return false
    if(m?.op==='release'&&this.ready){this.lower();return true}
    if(m?.op!=='wheel'||typeof m.index!=='number'||!Number.isInteger(m.index)||m.index<0||m.index>=4)return false
    if(this.tyres[m.index].stage!==m.stage)return false
    return this.operate(m.index)
  }
}

// A driver who stayed on the gas through a stop must release it before launch.
export class PedalLatch{
  private held=false
  step(pedal:boolean,inPit:boolean){
    if(inPit||!pedal)this.held=pedal
    return pedal&&!this.held&&!inPit
  }
  get waiting(){return this.held}
}
