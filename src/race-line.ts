import {Course} from './course.ts'
import {Bench} from './bench.ts'
import {clamp} from './contact.ts'

export const levels=['club','sport','pro'] as const
export type Level=typeof levels[number]
export type LineProfile={lateral:number,aero:number,braking:number,brakeAero:number,cap:number}

// A backwards braking pass on the actual generated circuit. Speeds are
// in m/s, accelerations in m/s². These are target margins for the computer
// driver; the powertrain and each tyre still have to deliver the forces.
export class RaceLine{
  readonly course:Course
  private speeds:number[]
  readonly pace:number
  constructor(course:Course,level:Level,profile?:LineProfile){
    if(!course.lap)throw Error('A race needs a closed course')
    this.course=course
    const i=this.pace=levels.indexOf(level)
    const lateral=profile?.lateral??[6.8,9.4,11.5][i],braking=profile?.braking??[6,8.5,10.5][i],limit=profile?.cap??[54,69,85][i]
    const points=course.points,n=points.length-1
    const speeds=this.speeds=points.map(p=>Math.min(limit,Math.sqrt(lateral/Math.max(0,Math.abs(p.curve)-(profile?.aero??0)))))
    for(let j=2*n-1;j>=0;j--){
      const k=j%n,dist=points[k+1].at-points[k].at
      const next=speeds[(k+1)%n],decel=braking+Math.min(8,(profile?.brakeAero??0)*next**2)
      speeds[k]=Math.min(speeds[k],Math.sqrt(next**2+2*decel*dist))
    }
  }
  sample(metres:number){
    const {points,lap}=this.course
    const at=(metres%lap+lap)%lap
    let lo=0,hi=points.length-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(points[mid].at<=at)lo=mid
      else hi=mid
    }
    const a=points[lo],b=points[hi],k=(at-a.at)/(b.at-a.at)
    return {x:a.x+k*(b.x-a.x),z:a.z+k*(b.z-a.z),heading:a.heading+k*(b.heading-a.heading),
      limit:this.speeds[lo]+k*(this.speeds[hi%(points.length-1)]-this.speeds[lo]),curve:a.curve}
  }
  drive(b:Bench,at:number,lane=0,cap=Infinity){
    const {heading,x,z,wheelbase}=b.dynamics.path
    const u=b.speed/3.6,look=6+.42*u
    const aim=this.sample(at+look)
    const dx=aim.x+lane*Math.sin(aim.heading)-x,dz=aim.z+lane*Math.cos(aim.heading)-z
    const cross=dx*Math.sin(heading)+dz*Math.cos(heading)
    const k=2*cross/Math.max(9,dx*dx+dz*dz)
    const direction=-Math.atan((wheelbase+.0013*u*u)*k)/.30
    const limit=Math.min(this.sample(at+u*.28).limit,cap)
    const delta=limit-u
    const gas=clamp(.16+delta*.32,0,.72+this.pace*.14)
    const brake=clamp(-delta*.21,0,.68)
    return {gas,brake,direction}
  }
}
