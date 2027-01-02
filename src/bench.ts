import {Dynamics} from './dynamics.ts'
import {clamp,rubberCondition,surfaceWeatherGrip} from './contact.ts'
import type {DrivePath} from './drive-path.ts'
import {automaticStraight} from './active-aero.ts'
import ratios from '../data/transmission.json' with {type:'json'}

export const limit=12000
// A deliberately limited parking/recovery gear, not team reverse-gear data.
export const reverseLimit=18
export const reverseDelay=.34
// Illustrative pit-lane target; actual event speed limits vary.
export const pitSpeedLimit=80
export const gearLabel=(gear:number)=>gear<0?'R':gear===0?'N':String(gear)
// Symmetric lock-to-lock range for this simulation. The road wheels have
// their own Ackermann geometry (roadAngle), independent of handwheel travel.
export const lock=Math.PI

// Explicit driver aid, upstream of wheel dynamics. Open-loop pressure
// scheduling imitates a progressive squeeze, falling aero load, and
// brake release before turn-in, with coarse known tyre condition.
// It never reads slip, lock flags, rotational speeds or friction feedback,
// changes bias or pulses pressure. Disabling it retains a raw brake pedal.
const smooth=(x:number)=>x*x*(3-2*x)
export function releaseCurve(pedal:number,kmh:number,rack:number,condition=1){
  if(pedal<=.42)return pedal
  const t=clamp((kmh-50)/170)
  const straight=.755+.245*smooth(t)
  // Lateral acceleration demand rises with speed squared. Estimate the
  // fraction of a generic dry car's lateral capacity used by the command.
  // Use the rack, not the wheel-speed/tyre-force state.
  const speed=kmh/3.6
  const lateral=speed*speed*Math.abs(Math.tan(rack*.30))/(3.4*9.81)
  const turn=clamp(lateral/(1.25+.00043*speed*speed))
  // Extra fixed margin on badly degraded rubber accounts for uncertain grip.
  const available=clamp(condition-.055*clamp((.90-condition)/.15),.56,1)
  const peak=Math.max(.46,(straight-.32*smooth(turn))*available)
  return .42+(pedal-.42)*(peak-.42)/.58
}
export type Input='gas'|'brake'|'left'|'right'
export class Bench {
  rates:number[]
  private readonly team:keyof typeof ratios
  performance=1
  setPerformance(equal:boolean,factor=1){this.rates=equal?ratios.fer.rate:ratios[this.team].rate;this.performance=factor}
  speed=0
  rpm=3500
  gear=1
  auto=true
  pitLimiter=false
  displayPage=0
  boost=false
  steer=0
  travel=0
  straight=false
  aeroAuto=true
  // Manual X is always an explicit override; return to auto deliberately.
  toggleAero(){this.aeroAuto=false;this.straight=!this.straight;return this.straight}
  setAeroAuto(on:boolean){this.aeroAuto=on;if(on){this.straight=false;this.boost=false}}
  updateAero(gas:number,brake:number,steer:number,blocked=false){
    if(!this.aeroAuto)return false
    const next=automaticStraight({path:this.dynamics.path,speed:this.speed,gear:this.gear,gas,brake,steer,water:Math.max(this.dynamics.water,this.dynamics.snow),blocked:blocked||this.pitLimiter,open:this.straight})
    if(next===this.straight)return false
    this.straight=next;return true
  }
  readonly dynamics:Dynamics
  throttle=0
  brake=0
  brakeAssist=true
  energy=4
  electricKW=0
  private hold=0
  private reverseHold=0
  constructor(id:keyof typeof ratios,path?:DrivePath){
    this.team=id
    this.rates=ratios[id].rate
    this.dynamics=new Dynamics(path)
  }
  grid(fresh=true){
    this.speed=this.steer=this.travel=this.throttle=this.brake=this.electricKW=0
    this.rpm=3500
    this.gear=1
    this.pitLimiter=false
    this.displayPage=0;this.boost=false
    this.energy=4
    this.hold=this.reverseHold=0
    this.dynamics.reset(fresh)
  }
  shift(direction:number,manual=true){
    if(this.gear<0||this.gear===0&&direction<1)return false
    const gear=this.gear+direction
    if(gear<1||gear>8||Math.max(this.speed,this.dynamics.drivenSpeed*3.6)*this.rates[gear-1]>limit)return false
    this.gear=gear
    this.hold=.155
    if(manual)this.auto=false
    return true
  }
  // The teaching rig permits neutral selection at parking speed only.
  neutral(){
    if(this.speed>3||this.gear<0)return false
    if(this.gear===0)return this.shift(1)
    this.gear=0;this.auto=false;this.hold=0;this.reverseHold=0
    return true
  }
  // Reduce sensitivity of keys and short sticks at high speed. A dragged
  // steering wheel directly commands rack travel, independent of this assist.
  assisted(input:number){
    const ratio=this.speed/73
    const blend=Math.max(0,Math.min(1,(this.speed-25)/48))
    return input*(1-blend*blend*(3-2*blend)*.917*(1-1/(1+ratio**1.88)))
  }
  drive(dt:number,pedal:number,stop:number,direction:number,analog=false,reverseInput=false){
    this.step(dt,pedal,stop,direction,analog,this.brakeAssist,reverseInput)
  }
  step(dt:number,pedal:boolean|number,stop:boolean|number,direction:number,analog=false,taper=false,reverseInput=false){
    const gas=Math.max(0,Math.min(1,+pedal)),brake=Math.max(0,Math.min(1,+stop))
    // Keep AI, timed demos and reaction tests on the forward-only path; only
    // deliberate, continuous driver input opts into brake-to-reverse.
    const requestReverse=reverseInput&&this.gear!==0&&!gas&&(brake>=.5||this.gear<0&&brake>.05)
    const rack=Math.max(-1,Math.min(1,direction))
    const d=this.dynamics
    d.clearOdometer()
    if(!(dt>0))return
    // Short bounded substeps keep tyre and yaw dynamics stable when a frame is late.
    const iterations=Math.ceil(dt*240),h=dt/iterations
    for(let i=0;i<iterations;i++){
      this.hold=Math.max(0,this.hold-h)
      this.steer+=(rack-this.steer)*(1-Math.exp(-h*(analog?24:10)))
      if(Math.abs(this.steer-rack)<.0005)this.steer=rack
      // Engage only after the parking-speed dwell, never while still braking
      // at speed. Releasing the pedal or asking for forward torque brakes to
      // rest before changing direction. Keep the driver's AUTO/MAN choice.
      const stopped=this.speed<=.12
      if(this.gear<0){
        if(!requestReverse&&stopped){this.gear=1;this.hold=.155;this.reverseHold=0}
      }else{
        this.reverseHold=requestReverse&&stopped?this.reverseHold+h:0
        if(this.reverseHold>=reverseDelay){this.gear=-1;this.hold=.115;this.reverseHold=0}
      }
      const reversing=this.gear<0,neutral=this.gear===0
      const reverseDrive=reversing&&requestReverse
      const stopPressure=reversing?(reverseDrive?0:Math.max(brake,.72)):brake
      // Keyboard pressure ramps; analogue controls retain their exact endpoint.
      const limiter=this.pitLimiter&&!reversing&&!neutral?Math.max(0,Math.min(1,(pitSpeedLimit-this.speed)/4)):1
      const target=reverseDrive?brake:stopPressure?0:gas*limiter
      // Average static condition per axle, keeping the more conservative
      // axle. The limited runway/kerb allowance is imperfect intentionally:
      // split-grip and excessive pressure still produce an actual lock.
      let condition=1
      if(taper&&stopPressure>.42){
        const tyres=d.tyres,base=rubberCondition('soft',75,0)
        const tyreFactor=(i:number)=>{
          const w=tyres[i]
          return rubberCondition(d.compound,w.temperature,w.wear)/base*surfaceWeatherGrip(d.compound,d.water,this.speed/3.6,d.snow)*(1-.18*w.runoff-.06*w.kerb)
        }
        condition=Math.min(1,(tyreFactor(0)+tyreFactor(1))*.5,(tyreFactor(2)+tyreFactor(3))*.5)
      }
      const anticipate=Math.abs(rack)>Math.abs(this.steer)?rack:this.steer
      const pressure=taper?releaseCurve(stopPressure,this.speed,anticipate,condition):stopPressure
      if(analog){
        this.throttle=target;this.brake=pressure
      }else{
        this.throttle+=Math.max(-h*12,Math.min(h*5.4,target-this.throttle))
        this.brake+=Math.max(-h*(taper?13:10),Math.min(h*(taper?5.3:8.5),pressure-this.brake))
      }
      const prev=this.speed,u=prev/3.6
      const rate=neutral?0:reversing?395:this.rates[this.gear-1]
      const rim=d.ready?Math.max(0,d.drivenSpeed*(reversing?-1:1)):u
      const coupled=3.6*rim*rate
      const rpm=Math.max(3500+2280*this.throttle,coupled)
      // Power is limited by gear, clutch pickup, electrical energy and traction.
      // This is an illustrative hybrid map, not an ECU or qualifying lap model.
      const combustion=397000*Math.min(1,rpm/10500)*(1-.07*Math.max(0,(rpm-10900)/1100))
      const assist=reversing||neutral?0:Math.min(this.straight||this.boost?350000:250000,350000*Math.max(0,(345-prev)/55),this.energy*1e6/h)
      const driveable=!neutral&&!stopPressure&&this.hold<.094&&coupled<limit
      const pedalForce=driveable?this.throttle**1.28:0
      const total=(combustion+assist)*.95
      const clutch=8350+Math.min(19500,2.75*u*u)
      const demand=(reversing?
        -2200*pedalForce*Math.min(1,Math.max(0,(reverseLimit-prev)/4))*Math.max(0,1-this.brake*10):
        pedalForce*Math.min(clutch,total*rate*3.6/rpm)*Math.min(1,Math.max(0,(limit-coupled)/380)))*this.performance
      const overrun=reversing||neutral?0:Math.min(1,u/9)*(1-this.throttle)*(500+720*coupled/limit)
      const next=d.step(h,u,this.steer,demand,overrun,this.brake,this.straight&&!reversing)
      const power=reversing||neutral?0:Math.min(assist,d.driveForce*rim*assist/total)
      const regen=reversing||neutral?0:Math.min(350000,d.rearBrake*rim*.72,(4-this.energy)*1e6/h)
      this.electricKW=(power-regen)/1000
      this.energy=Math.min(4,Math.max(0,this.energy-this.electricKW*h/1000))
      this.speed=3.6*next
      this.travel+=(reversing?-1:1)*(u+next)*.5*h
      if(!reversing&&!neutral&&this.auto&&!this.hold){
        if(gas&&!brake&&this.speed*rate>10100&&d.drivenSpeed*3.6*rate>11450)this.shift(1,false)
        else if(this.gear>1&&this.speed*this.rates[this.gear-2]<9700)this.shift(-1,false)
      }
      const targetRPM=neutral?3500+8500*this.throttle:Math.min(limit,Math.max(3500+2280*this.throttle,(reversing?-d.drivenSpeed*395:d.drivenSpeed*rate)*3.6))
      this.rpm+=(targetRPM-this.rpm)*(1-Math.exp(-h*22))
      if(Math.abs(targetRPM-this.rpm)<.5)this.rpm=targetRPM
    }
  }
}

export {roadAngle} from './drive-path.ts'

// Use the frame that actually switches the lights off as the time origin.
// A late animation frame must never count as a driver's reaction delay.
export class StartLights{
  private out?:number
  count=0
  private start:number
  private delay:number
  constructor(start:number,delay=700+Math.random()*1900){
    this.start=start;this.delay=delay
  }
  postpone(ms:number){this.start+=Math.max(0,ms);if(this.out!==undefined)this.out+=Math.max(0,ms)}
  frame(now:number){
    const elapsed=now-this.start
    if(this.out===undefined&&elapsed>=2600+this.delay)this.out=now
    this.count=this.out===undefined?Math.min(5,1+Math.floor(elapsed/520)):0
    return this.count
  }
  reaction(now:number){
    if(this.out===undefined||now<this.out)return -1
    return Math.round(now-this.out)
  }
}
