export type Lap={duration:number,sectors:number[],samples:number[][]}
export const lapTime=(s:number)=>{
  const ms=Math.round(1000*s)
  return Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0')
}
export function nearest(lap:Lap,seconds:number){
  let lo=0,hi=lap.samples.length-1
  while(lo<hi){
    const m=(lo+hi)>>1
    if(lap.samples[m][0]<seconds)lo=m+1
    else hi=m
  }
  if(lo>0&&seconds-lap.samples[lo-1][0]<lap.samples[lo][0]-seconds)lo--
  return lap.samples[lo]
}
function interpolate(from:number[],to:number[],x:number){
  let a=0,b=from.length-1
  if(x<=from[a])return to[a]
  if(x>=from[b])return to[b]
  while(a+1<b){
    const m=(a+b)>>1
    if(from[m]<x)a=m
    else b=m
  }
  return to[a]+(to[b]-to[a])*(x-from[a])/(from[b]-from[a])
}

// Speed samples are sparse. Integrate by trapezoids, holding the closest
// measured speed over the short gaps at the start and finish.
function trace(lap:Lap){
  const time=[0],metres=[0]
  let previous=lap.samples[0][1]
  function append(t:number,speed:number){
    const dt=t-time.at(-1)!
    if(dt>0){
      time.push(t)
      metres.push(metres.at(-1)!+dt*(previous+speed)/7.2)
    }
    previous=speed
  }
  for(const [t,v] of lap.samples)append(t,v)
  append(lap.duration,previous)
  const marks=[0,lap.sectors[0],lap.sectors[0]+lap.sectors[1],lap.duration]
  return {time,metres,atSplit:marks.map(t=>interpolate(time,metres,t))}
}

// Use a common distance axis with both recorded sector crossings locked.
// Between crossings the position is only an estimate, not a GPS trace.
export function align(a:Lap,b:Lap){
  const left=trace(a),right=trace(b)
  const combined=left.atSplit[3]+right.atSplit[3]
  const splits=left.atSplit.map((x,i)=>(x+right.atSplit[i])/combined)
  const axis=({time,metres,atSplit}:ReturnType<typeof trace>)=>({
    fraction:(t:number)=>interpolate(atSplit,splits,interpolate(time,metres,t)),
    seconds:(x:number)=>interpolate(metres,time,interpolate(splits,atSplit,x))
  })
  return {left:axis(left),right:axis(right),splits}
}
export function difference(seconds:number){
  const ms=Math.round(seconds*1000)
  return (ms>0?'+':ms<0?'−':'')+(Math.abs(ms)/1000).toFixed(3)
}
