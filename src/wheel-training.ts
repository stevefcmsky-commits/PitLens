import {pitSpeedLimit,type Bench} from './bench.ts'

export const missions=['pit','shift','brake','energy'] as const
export type WheelMission=typeof missions[number]
export type TrainingSample={status:'ready'|'running'|'passed'|'retry',phase:string,progress:number,value:number,secondary:number,locked:number}

// All assessment inputs come from the same Bench as the steering wheel and
// pedals. No prerecorded animation or invented team ECU/calibration.
export class WheelTraining{
  mission:WheelMission='pit'
  status:TrainingSample['status']='ready'
  private lastRpm=0
  private lastGear=1
  private held=0
  private brakeStart:number|undefined
  private brakeSpeed=0
  private locked=0
  private distance=0
  private elapsed=0
  private phase='ready'
  private result?:TrainingSample
  select(m:WheelMission){
    this.mission=m;this.status='ready';this.phase='ready';this.result=undefined
    this.held=this.brakeSpeed=this.locked=this.distance=this.elapsed=0
    this.brakeStart=undefined
  }
  start(b:Bench){
    b.grid(false);b.auto=true;b.straight=false;b.brakeAssist=true;this.result=undefined
    b.dynamics.brakeBias=.60
    this.status='running';this.phase='running';this.lastGear=b.gear;this.lastRpm=b.rpm
    this.held=this.locked=this.distance=this.elapsed=this.brakeSpeed=0
    this.brakeStart=undefined
  }
  update(b:Bench,dt:number):TrainingSample{
    if(this.result)return this.result
    const m=this.mission,active=this.status==='running'
    if(active){
      dt=Math.max(0,Math.min(.12,dt))
      this.elapsed+=dt
      if(m==='pit'){
        const safe=b.pitLimiter&&b.speed>=74&&b.speed<=pitSpeedLimit+.5&&b.throttle>.03
        // A long continuous hold is required; briefly passing 80 is not success.
        this.held=safe?this.held+dt:0
        this.phase=!b.pitLimiter?'arm':b.speed<74?'accelerate':b.speed>pitSpeedLimit+.5?'slow':'hold'
        if(this.held>=.9){this.status='passed';this.phase='passed'}
      }else if(m==='shift'){
        if(!b.auto&&b.gear>this.lastGear&&this.lastGear>0&&this.lastRpm>=9000&&this.lastRpm<=12000&&b.speed>12){
          this.status='passed';this.phase='passed'
        }else this.phase=b.auto?'manual':b.rpm<9000?'accelerate':'shift'
      }else if(m==='brake'){
        const bias=b.dynamics.brakeBias*100
        if(this.brakeStart===undefined){
          this.phase=Math.abs(bias-57.5)>.26?'bias':b.speed<100?'accelerate':'brake'
          if(Math.abs(bias-57.5)<=.26&&b.speed>=100&&b.brake>.12){this.brakeStart=b.travel;this.brakeSpeed=b.speed;this.phase='stopping'}
        }else{
          this.distance=Math.max(0,b.travel-this.brakeStart);this.phase='stopping'
          if(b.dynamics.tyres.some(w=>w.locked))this.locked+=dt
          if(b.speed<=8){
            // The distance target depends on the real starting speed
            // (typical kinematic distance scale) rather than a scripted time.
            const limit=55*(this.brakeSpeed/100)**2
            this.status=this.distance<=limit&&this.locked<=.45?'passed':'retry'
            this.phase=this.status
          }
        }
      }else{
        const safe=b.boost&&b.electricKW>=100&&b.energy>0
        this.held=safe?this.held+dt:0
        this.phase=!b.boost?'boost':!safe?'accelerate':'hold'
        if(this.held>=.7){this.status='passed';this.phase='passed'}
      }
      if(this.status==='running'&&this.elapsed>38){this.status='retry';this.phase='timeout'}
      this.lastRpm=b.rpm;this.lastGear=b.gear
    }
    const progress=m==='pit'?this.held/.9:m==='shift'?b.rpm/12000:m==='brake'?this.brakeStart!==undefined?1:Math.min(1,b.speed/100):this.held/.7
    const value=m==='pit'?b.speed:m==='shift'?b.rpm:m==='brake'?this.brakeStart===undefined?b.dynamics.brakeBias*100:this.distance:b.electricKW
    const secondary=m==='pit'?this.held:m==='shift'?b.gear:m==='brake'?this.brakeSpeed:b.energy
    const result={status:this.status,phase:this.phase,progress:Math.min(1,progress),value,secondary,locked:this.locked}
    if(this.status==='passed'||this.status==='retry')this.result=result
    return result
  }
}