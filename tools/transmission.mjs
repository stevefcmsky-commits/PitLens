// Infer an overall speed ratio from points away from shifts. This does not
// resolve the final drive, rolling radius, tyre slip, or individual tooth counts.
import {gunzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import rounds from '../data/rounds.json' with {type:'json'}
import monza from '../data/monza.json' with {type:'json'}
import {teams} from '../src/teams.ts'
const grids=rounds.map(r=>r.payload?JSON.parse(gunzipSync(Buffer.from(r.payload,'base64'))):monza)
const data={}
for(const {id} of teams){
  const observations=Array.from({length:8},()=>[])
  for(const grid of grids)for(const {samples} of grid[id]){
    samples.forEach(([,speed,throttle,brake,k,rpm],i)=>{
      if(!k||speed<42||rpm<4400||brake||throttle<25)return
      if(k!==samples[i-1]?.[4]||k!==samples[i+1]?.[4])return
      observations[k-1].push(rpm/speed)
    })
  }
  const rate=observations.map(a=>a.length>=10?Number(a.sort((a,b)=>a-b)[a.length>>1].toFixed(2)):null)
  data[id]={rate,count:observations.map(a=>a.length)}
  console.log(id,rate.join(' '),data[id].count.slice(0,2))
}
writeFileSync('data/transmission.json',JSON.stringify(data,null,2)+'\n')