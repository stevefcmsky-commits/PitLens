import type {LapTimer} from './course.ts'

// Generated circuits divide their own arc length into three equal timing
// sectors. Interpolate actual crossing time between simulation samples.
// Keep split baselines only from complete, valid laps.
export class LapSplits{
  current:(number|null)[]=[null,null,null]
  cumulative:(number|null)[]=[null,null,null]
  deltas:(number|null)[]=[null,null,null]
  best:(number|null)[]=[null,null,null]
  bestLap:(number|null)[]=[null,null,null]
  last:(number|null)[]=[null,null,null]
  lastDeltas:(number|null)[]=[null,null,null]
  lastValid=false
  private next=0
  recover(at:number,length:number){
    this.current=[null,null,null];this.cumulative=[null,null,null];this.deltas=[null,null,null]
    this.next=Math.min(3,Math.max(0,Math.floor(at*3/length)))
  }
  step(before:number,after:number,elapsed:number,dt:number,length:number,plausible:boolean){
    if(after<=before)return
    while(this.next<3&&after>=length*(this.next+1)/3-1e-6){
      const i=this.next++,gate=length*(i+1)/3
      if(!plausible||before>gate||gate-before<0)continue
      const when=elapsed+dt*Math.max(0,Math.min(1,(gate-before)/(after-before)))
      this.cumulative[i]=when
      const prior=i?this.cumulative[i-1]:0
      if(prior===null)continue
      const duration=when-prior
      if(duration<0)continue
      this.current[i]=duration
      this.deltas[i]=this.best[i]===null?null:duration-this.best[i]!
    }
  }
  finish(valid:boolean,personalBest:boolean){
    this.last=[...this.current];this.lastDeltas=[...this.deltas];this.lastValid=valid
    if(valid){
      for(let i=0;i<3;i++){
        const split=this.current[i]
        if(split!==null&&(this.best[i]===null||split<this.best[i]!))this.best[i]=split
      }
      if(personalBest)this.bestLap=[...this.cumulative]
    }
    this.current=[null,null,null];this.cumulative=[null,null,null];this.deltas=[null,null,null];this.next=0
  }
  /** Delta at the latest real checkpoint relative to the actual best lap.
      No estimated live delta is shown between timing lines. */
  checkpointDelta(timer:LapTimer){
    if(!timer.valid)return null
    for(let i=2;i>=0;i--){
      if(this.cumulative[i]!==null&&this.bestLap[i]!==null)return this.cumulative[i]!-this.bestLap[i]!
    }
    return null
  }
}
