import {Recovery,faultTime,sampleMs} from './handling.ts'
import {clamp} from './contact.ts'

export type Result='early'|'outside'|'late'|'spin'|'stopped'
export class Rescue {
  readonly run:Recovery
  elapsed=0
  private onset:number
  reaction=-1
  peak=0
  lock=0
  score=0
  result?:Result
  constructor(run:Recovery,onset=1300+Math.random()*1800){
    this.run=run;this.onset=onset
  }
  get waiting(){return this.elapsed<this.onset}
  get time(){return faultTime+(this.run.frames.length-1-faultTime/sampleMs)*sampleMs}
  get distance(){return this.run.last.travel-this.run.frames[faultTime/sampleMs].travel}
  advance(ms:number,brake:number,steer:number){
    if(this.result)return
    if(this.waiting&&brake>.05){this.result='early';return}
    this.elapsed+=ms
    if(this.waiting)return
    const t=this.elapsed-this.onset
    if(this.reaction<0&&brake>.05)this.reaction=Math.max(0,Math.round(t-ms))
    // Set steering sensitivity with speed, preserving the same tyre limits.
    while(this.time+sampleMs<=t+faultTime){
      const f=this.run.last
      const command=steer*(.024+.18/(1+(f.v/12)**2))
      const next=this.run.step(brake,command)
      const offset=Math.abs(next.z)+Math.abs(Math.sin(next.yaw))*this.run.car.path.wheelbase*.5
      this.peak=Math.max(this.peak,offset)
      if(next.lock>.8&&next.v>4)this.lock+=sampleMs*.001
      if(Math.abs(next.yaw)>.86)this.result='spin'
      else if(!next.v)this.result=this.peak>1.32?'outside':'stopped'
      else if(this.time>=12500||this.peak>6)this.result=this.peak>1.32?'outside':'late'
      if(this.result){
        if(this.result==='stopped'&&this.reaction>=0){
          const speed=this.run.frames[0].v
          const reference=speed*.32+speed**2/(33+.0035*speed**2)
          const delay=clamp((this.reaction-180)/920)
          const distance=clamp(this.distance/Math.max(reference,1)-1)
          this.score=Math.round(100-30*delay-35*clamp(this.peak/1.32)-25*distance-10*clamp(this.lock/3))
        }
        break
      }
    }
  }
}
