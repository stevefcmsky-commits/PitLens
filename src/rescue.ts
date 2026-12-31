import {Recovery,faultTime,sampleMs} from './handling.ts'
import {clamp} from './contact.ts'

export const tasks=['save','box','release'] as const
export type Task=typeof tasks[number]
export type Result='miss'|'locked'|'early'|'outside'|'late'|'spin'|'stopped'
export class Rescue {
  readonly task:Task
  readonly target:number
  readonly tolerance:number
  readonly run:Recovery
  elapsed=0
  private onset:number
  reaction=-1
  peak=0
  lock=0
  score=0
  result?:Result
  constructor(run:Recovery,onset=1300+Math.random()*1800,task:Task='save',target=0){
    this.task=task;this.target=target;this.tolerance=Math.max(5,Math.round(target*.085))
    this.run=run;this.onset=onset
  }
  get limit(){return this.run.environment==='wet'&&this.run.fault==='brake'?20000:12500}
  get waiting(){return this.elapsed<this.onset}
  get time(){return faultTime+(this.run.frames.length-1-faultTime/sampleMs)*sampleMs}
  get distance(){return this.run.last.x-this.run.frames[faultTime/sampleMs].x}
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
      // With a puncture the broken tyre may stay locked even after release.
      const lock=this.run.fault==='tyre'&&this.task==='release'?Math.max(next.markFL,next.markRL,next.markRR):next.lock
      if(lock>.8&&next.v>4)this.lock+=sampleMs*.001
      if(Math.abs(next.yaw)>.86)this.result='spin'
      else if(!next.v){
        this.result=this.peak>1.32?'outside':this.task==='box'&&Math.abs(this.distance-this.target)>this.tolerance?'miss':
          this.task==='release'&&this.lock>.45?'locked':'stopped'
      }
      else if(this.time>=this.limit||this.peak>6)this.result=this.peak>1.32?'outside':'late'
      if(this.result){
        if(this.result==='stopped'&&this.reaction>=0){
          const speed=this.run.frames[0].v
          const reference=speed*.32+speed**2/(33+.0035*speed**2)
          const delay=clamp((this.reaction-180)/920)
          const distance=this.task==='box'?clamp(Math.abs(this.distance-this.target)/this.tolerance):clamp(this.distance/Math.max(reference,1)-1)
          this.score=Math.round(100-30*delay-35*clamp(this.peak/1.32)-25*distance-10*clamp(this.lock/3))
        }
        break
      }
    }
  }
}
