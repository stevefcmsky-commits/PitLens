export type Compound='soft'|'medium'|'hard'|'intermediate'|'wet'|'snow'
export const compounds:Record<Compound,string>={soft:'#ff3449',medium:'#ffcf30',hard:'#f3f5f8',intermediate:'#51d078',wet:'#53a4ff',snow:'#bce8f4'}
export const tyreOptions=Object.keys(compounds) as Compound[]
export const isCompound=(v:unknown):v is Compound=>typeof v==='string'&&tyreOptions.includes(v as Compound)
export const compoundNames={soft:'软胎',medium:'中性胎',hard:'硬胎',intermediate:'半雨胎',wet:'全雨胎',snow:'带钉雪胎'}
export const corners=['FL','FR','RL','RR'] as const
export type Corner=typeof corners[number]
export function corner(front:boolean,side:number):Corner{
  return front?side>0?'FL':'FR':side>0?'RL':'RR'
}
export const ease=(x:number)=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}

// Manual and automatic service use identical wheel state transitions.
export class Service {
  phase:'approach'|'ready'|'up'|'work'|'down'|'done'='approach'
  tyres=Array.from(corners,()=>({stage:0,progress:0,running:false}))
  compound:Compound='medium'
  auto=false
  seconds=0
  lift=0
  get ready(){return this.tyres.every(w=>w.stage===3)}
  start(auto:boolean){
    if(this.phase!=='ready')return
    this.auto=auto
    this.phase='up'
  }
  operate(index:number){
    const w=this.tyres[index]
    if(!w||this.phase!=='work'||w.stage===3||w.running)return false
    w.running=true
    return true
  }
  lower(){
    if(this.ready&&this.phase==='work')this.phase='down'
  }
  tick(dt:number,speed:number){
    if(this.phase==='approach'&&!speed)this.phase='ready'
    if(this.phase==='ready'||this.phase==='approach'||this.phase==='done')return
    this.seconds+=dt
    if(this.phase==='up'){
      this.lift=Math.min(1,this.lift+dt/.42)
      if(this.lift===1)this.phase='work'
    }else if(this.phase==='down'){
      this.lift=Math.max(0,this.lift-dt/.34)
      if(!this.lift)this.phase='done'
    }else{
      for(const [i,w] of this.tyres.entries()){
        if(this.auto&&this.seconds>.44+i*.053)this.operate(i)
        if(!w.running)continue
        w.progress+=dt/[.79,.64,.38][w.stage]
        if(w.progress>=1){w.progress=0;w.stage++;w.running=false}
      }
      if(this.auto)this.lower()
    }
  }
}

// Generalised body motion in metres. Positive compression lowers the sprung mass.
// Wheel contact patches stay on the floor. Roll and pitch use actual model spans.
export class Suspension{
  heave=0
  pitch=0
  roll=0
  private velocities=[0,0,0]
  get moving(){return !!(this.heave||this.pitch||this.roll||this.velocities.some(Boolean))}
  step(dt:number,prev:number,speed:number,steer:number,straight:boolean,lateral?:number){
    if(!dt)return
    const accel=(speed-prev)/dt/3.6
    const load=Math.min(1,(speed/325)**2)
    const dive=Math.max(-.011,Math.min(.017,-accel*.00048))
    const side=lateral===undefined?steer*Math.min(1,(speed/117)**2)*.009:Math.max(-.012,Math.min(.012,-lateral*.00034))
    const targets=[load*(straight?.012:.018),dive,side]
    const n=Math.ceil(dt*120),h=dt/n
    for(const [i,key] of (['heave','pitch','roll'] as const).entries()){
      let x=this[key],v=this.velocities[i]
      const frequency=[23,20,18][i]
      for(let j=0;j<n;j++){
        v+=((targets[i]-x)*frequency**2-1.38*frequency*v)*h
        x+=v*h
      }
      if(Math.abs(x-targets[i])<.000001&&Math.abs(v)<.00001){x=targets[i];v=0}
      this.velocities[i]=v
      this[key]=x
    }
  }
}
