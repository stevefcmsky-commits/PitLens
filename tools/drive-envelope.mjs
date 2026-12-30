// Compare speed crossings, not instant acceleration from noisy sample pairs.
// Braking in these snapshots is an on/off indication, not pedal pressure.
import {gunzipSync} from 'node:zlib'
import rounds from '../data/rounds.json' with {type:'json'}
import monza from '../data/monza.json' with {type:'json'}
import {Bench} from '../src/bench.ts'

const laps=rounds.flatMap(r=>Object.values(r.payload?
  JSON.parse(gunzipSync(Buffer.from(r.payload,'base64'))):monza).flat())
const ids=Object.keys(monza)
const quantile=(array,q)=>array.sort((a,b)=>a-b)[Math.round((array.length-1)*q)]?.toFixed(3)??'—'
function times(samples,start,end,output){
  const accelerating=end>start,sign=accelerating?1:-1
  const active=s=>accelerating?s[2]>=95&&!s[3]:s[3]>0
  let enter
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i]
    const dt=b[0]-a[0],dv=b[1]-a[1]
    if(!active(a)||!active(b)||dt<=0||dt>.65||sign*dv< -3){enter=undefined;continue}
    if(sign*dv<=0)continue
    const crosses=v=>sign*(v-a[1])>0&&sign*(v-b[1])<=0
    const time=v=>a[0]+(v-a[1])/dv*dt
    if(crosses(start))enter=time(start)
    if(enter!==undefined&&crosses(end)){output.push(time(end)-enter);enter=undefined}
  }
}
function simulated(id,accelerating){
  const b=new Bench(id),samples=[]
  b.straight=accelerating
  if(!accelerating){b.speed=325;b.gear=8}
  for(let i=0;i<=900;i++){
    samples.push([i/60,b.speed,accelerating?100:0,accelerating?0:100])
    b.step(1/60,accelerating,!accelerating,0)
    if(!accelerating&&!b.speed)break
  }
  return samples
}
console.log(laps.length+' qualifying laps. Seconds per speed interval, km/h. No slope, corner or energy matching.')
console.log('range        n    P10    P50    P90    sim median    cars')
for(const accelerating of [true,false]){
  const traces=ids.map(id=>simulated(id,accelerating))
  for(const [from,to] of accelerating?[[150,200],[200,250],[250,300],[270,310]]:[[280,200],[200,120],[150,100]]){
    const observed=[],reference=[]
    for(const {samples} of laps)times(samples,from,to,observed)
    for(const samples of traces)times(samples,from,to,reference)
    console.log(from+'→'+to,String(observed.length).padStart(6),...[.1,.5,.9].map(q=>quantile(observed,q)),
      '   '+quantile(reference,.5),'       '+reference.length+'/'+ids.length)
  }
}
