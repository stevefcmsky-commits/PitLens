// Front of the car faces -X. The belt passes under a stationary car in +X.
// A positive Z rotation puts the bottom of the tyre in the belt direction.
const entryDistance=7.55,entryTime=1.52
export const slowFactors=[37.5,15,6] as const
export const maxSpeed=450,maxDensity=400,defaultDensity=170
export const wheelRPM=(kmh:number,radius:number)=>kmh/3.6*60/(2*Math.PI*radius)

export class RollingRoad{
  private elapsed=0
  private belt=0
  x=entryDistance
  travel=0
  get ready(){return this.elapsed>=entryTime}
  get settled(){return 1-Math.min(1,this.x/2.4)}
  constructor(skipEntry=false){
    if(skipEntry){this.elapsed=entryTime;this.x=0}
  }
  step(dt:number,target:number,slowFactor:number=slowFactors[1]){
    const previous=this.x
    this.elapsed=Math.min(entryTime,this.elapsed+dt)
    const u=this.elapsed/entryTime
    this.x=entryDistance*(1-u)**2
    // Ease the rolling road to the selected speed without resetting the tread.
    const v=target/(3.6*slowFactor)
    const next=this.belt+Math.sign(v-this.belt)*Math.min(Math.abs(v-this.belt),dt*5.6*slowFactors[0]/slowFactor)
    const delta=previous-this.x+(this.belt+next)*.5*dt*u*u*(3-2*u)
    this.belt=next
    this.travel+=delta
    return delta>0
  }
}
