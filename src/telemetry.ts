import monza from '../data/monza.json'
import rounds from '../data/rounds.json'
import {gunzipSync} from 'three/examples/jsm/libs/fflate.module.js'
import {sound} from './sound'

import {teams,seasonNumbers,type Team} from './teams'
// Use a complete regular grid when displaying a season car. Never relabel
// historic telemetry with the name or number of an absent driver.
const defaultRound=rounds.find(r=>r.slug==='japan')!
function grid(r:typeof defaultRound):typeof monza{
  return r.payload?JSON.parse(new TextDecoder().decode(gunzipSync(Uint8Array.from(atob(r.payload),c=>c.charCodeAt(0))))):monza
}
export let round=defaultRound
let dataset=grid(round)
let regular=defaultRound
const regularPair=(team:Team)=>seasonNumbers[team.id].every(no=>dataset[team.id].some(d=>d.number===no))
export const circuit=()=>t(round.track,round.venue)
export const qualifying=()=>`https://www.formula1.com/en/results/2026/races/${round.race}/${round.slug}/qualifying`
export function chooseRound(slug?:string){
  const next=rounds.find(r=>r.slug===slug)??defaultRound
  if(next===round)return
  dataset=grid(next)
  round=next
  if(teams.every(regularPair))regular=next
}
export function seasonGrid(){if(round!==regular)chooseRound(regular.slug)}
import {$,icon,t,external} from './ui'
import {align,difference,lapTime,nearest} from './laps'

type Lap=typeof dataset.fer[number]
const selected=new Map<string,number>()
const selectionKey=(team:Team)=>regularPair(team)?team.id:team.id+'-'+round.key
export {lapTime}
export const sampleLap=(team:Team)=>dataset[team.id].find(row=>row.number===(selected.get(selectionKey(team))??team.no))??dataset[team.id].find(row=>row.number===team.no)??dataset[team.id][0]
export const driverLap=(team:Team,number:number)=>dataset[team.id].find(d=>d.number===number)??sampleLap(team)
export const teammate=(team:Team)=>dataset[team.id].find(row=>row!==sampleLap(team))!
export function swapDriver(team:Team){selected.set(selectionKey(team),teammate(team).number)}
export function setDriver(team:Team,no?:number){
  const key=selectionKey(team)
  if(no&&dataset[team.id].some(d=>d.number===no))selected.set(key,no)
  else selected.delete(key)
}

function substitution(team:Team){
  if(regularPair(team))return ''
  const guest=dataset[team.id].find(d=>!seasonNumbers[team.id].includes(d.number))!
  const absent=seasonNumbers[team.id].find(n=>!dataset[team.id].some(d=>d.number===n))
  const note=team.id==='rbr'?t('劳森替补哈加尔','Lawson in for Hadjar'):
    team.id==='vca'?t('角田裕毅替补劳森','Tsunoda in for Lawson'):
    t(guest.abbr+' 代替 '+absent+' 号',guest.abbr+' in for #'+absent)
  return `<span class="lineup-note">${external(qualifying(),t('本站阵容','This round')+' · '+note)}</span>`
}

export class Replay{
  lap:Lap
  time=0
  playing=false
  speed=1
  pair?:ReturnType<typeof align>
  constructor(public team:Team,private syncCar:()=>void,compare=false){
    this.lap=sampleLap(team)
    if(compare)this.pair=align(this.lap,teammate(team))
  }
  private fraction(){
    return this.pair?this.pair.left.fraction(this.time):this.time/this.lap.duration
  }
  private chart(){
    const {lap,pair}=this
    const {duration,sectors}=lap
    const axis=pair?.left.fraction??((s:number)=>s/duration)
    const points=(d:Lap,x:(s:number)=>number)=>d.samples.map(([s,v])=>`${(x(s)*1000).toFixed(1)},${(98-v/3.7).toFixed(1)}`).join(' ')
    const line=points(lap,axis),rival=teammate(this.team)
    const markers=[sectors[0],sectors[0]+sectors[1]].map(v=>axis(v)*1000)
    const brakes=(d:Lap,x:(s:number)=>number,y:number)=>d.samples.filter(r=>r[3]>0).map(r=>`<rect x="${x(r[0])*1000}" width="3.3" y="${y}" height="4"/>`).join('')
    return `<div class="chart">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--team)" stop-opacity=".42"/><stop offset="1" stop-color="var(--team)" stop-opacity="0"/></linearGradient></defs>
      <polygon points="0,100 ${line} 1000,100" fill="url(#shade)"/>
      ${markers.map(x=>`<path d="M${x} 0v100" stroke="#fff6" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`).join('')}
      <polyline fill="none" stroke="var(--team)" points="${line}" vector-effect="non-scaling-stroke" stroke-width="2"/>
      <g fill="#ff4c49">${brakes(lap,axis,pair?90:96)}</g>
      ${pair?`<polyline class="mate-line" fill="none" stroke="var(--rival)" points="${points(rival,pair.right.fraction)}" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" stroke-width="1.5"/>
      <g fill="var(--rival)">${brakes(rival,pair.right.fraction,96)}</g>`:''}</svg>
      <div class="playhead"></div>
      <input type="range" id="timeline" min="0" max="${pair?1:duration}" step="${pair?.000001:.001}" value="${pair?this.fraction():this.time}" aria-label="${t('单圈进度','Lap position')}"></div>`
  }
  private rivalBar(){
    if(!this.pair)return ''
    const lap=this.lap,rival=teammate(this.team)
    return `<div class="rival-bar">
      <span class="line-key">${lap.abbr}</span>
      <span class="line-key mate">${rival.abbr} <b id="mate-speed"></b> km/h</span>
      <span class="live-delta">${lap.abbr} − ${rival.abbr} <b id="delta"></b> s</span>
      <span class="rival-note">${t('按分段校准估算里程 · 负值领先','Est. distance aligned at sectors · Negative is ahead')}</span>
    </div>`
  }
  render(){
    const {lap,team,pair}=this
    const mate=teammate(team)
    const drivers=dataset[team.id].map(d=>`<button aria-pressed="${d===lap}" data-driver="${d.number}">${d.abbr} <small>${d.number}</small></button>`).join('')
    const labels=[['speed',t('速度','Speed'),'km/h'],['gear',t('挡位','Gear'),''],['rpm',t('转速','Engine'),'rpm'],['throttle',t('油门','Throttle'),'%'],['brake',t('制动','Brake'),'']]
    $('#overlay').innerHTML=`<div class="heading"><span class="eyebrow">${round.venue.toUpperCase()} &nbsp; / &nbsp; ${round.date}</span>
      <label class="round-picker"><select id="round" aria-label="${t('选择排位赛分站','Qualifying round')}">${rounds.map(r=>`<option value="${r.slug}" ${round===r?'selected':''}>${t(r.zh+'站 · '+r.track,r.venue+' · '+r.date.slice(5))}</option>`).join('')}</select>${icon('ChevronDown',16)}</label>
      <small>${team.car} &nbsp; / &nbsp; ${t('排位赛 · 历史遥测','Qualifying · Recorded telemetry')}</small>${substitution(team)}</div>
      <div class="driver-select"><div class="switch">${drivers}</div><small>${lap.driver} · L${lap.lap}</small>
      <button id="radio" data-radio="abuDhabi" title="${t('2020 阿布扎比站 · 里卡多 · 历史电台','Ricciardo · Abu Dhabi 2020 · Archive radio')}">${icon('Radio',15)} ${t('历史电台','Archive')} · Box, box</button></div>`
    $<HTMLSelectElement>('#round').onchange=e=>{
      this.playing=false;this.time=0
      chooseRound((e.target as HTMLSelectElement).value)
      this.lap=sampleLap(team)
      if(pair)this.pair=align(this.lap,teammate(team))
      this.syncCar();this.render()
      $('#round').focus({preventScroll:true})
    }
    $('#panel').innerHTML=`<div class="replay${pair?' paired':''}">
      <div class="replay-head">
        <div class="playback"><button class="play" id="play">${icon('Play')}</button>
          <span class="clock"><output id="elapsed"></output> <small>/ ${lapTime(lap.duration)}</small></span>
          <button class="rate" id="rate" title="${t('播放倍速','Playback speed')}">${this.speed}×</button>
          <button class="pair-toggle soft" id="pair" aria-pressed="${!!pair}">${icon('ArrowLeftRight',14)}${t('队友对比','Teammate')}</button>
        </div>
        <div class="values">${labels.map(([id,label,unit])=>`<div><small>${label}</small><b id="v-${id}"></b> ${unit}</div>`).join('')}</div>
      </div>
      ${this.rivalBar()}
      ${this.chart()}
      <div class="replay-meta"><div class="splits">${lap.sectors.map((s,i)=>`<button data-split="${i}" title="${t('跳到分段末','Go to sector end')}">S${i+1} <b>${s.toFixed(3)}</b>${pair?` <em>${difference(s-mate.sectors[i])}</em>`:''}</button>`).join('')}</div>
      <span class="brake-key">${pair?t('两排短条表示制动','Two rows show braking'):t('红色条段表示制动','Red strips show braking')}</span>
      <div>${external(`https://api.openf1.org/v1/laps?session_key=${round.key}&driver_number=${lap.number}`,'OpenF1')} · ${external(qualifying(),t('官方圈时','Official times'))}</div></div></div>`
    $('#timeline').oninput=e=>{
      const v=(e.target as HTMLInputElement).valueAsNumber
      this.seek(pair?pair.left.seconds(v):v)
    }
    $('#pair').onclick=()=>{
      this.pair=pair?undefined:align(lap,mate)
      this.render()
      $('#pair').focus({preventScroll:true})
    }
    document.querySelectorAll<HTMLButtonElement>('[data-split]').forEach(button=>{
      const i=Number(button.dataset.split)
      button.onclick=()=>this.seek(i===2?lap.duration:lap.sectors.slice(0,i+1).reduce((a,b)=>a+b,0))
    })
    $('#play').onclick=()=>{
      if(this.time>=lap.duration)this.time=0
      this.playing=!this.playing;this.playButton()
    }
    $('#rate').onclick=()=>{
      this.speed=this.speed===4?.5:this.speed*2
      $('#rate').textContent=this.speed+'×'
    }
    document.querySelectorAll<HTMLButtonElement>('[data-driver]').forEach(button=>{
      button.onclick=()=>{
        if(Number(button.dataset.driver)===this.lap.number)return
        const x=this.fraction()
        swapDriver(team);this.syncCar()
        this.lap=sampleLap(team)
        if(pair)this.pair=align(this.lap,lap)
        this.time=this.pair?this.pair.left.seconds(x):0
        this.playing=false;this.render()
      }
    })
    this.playButton();this.update()
  }
  seek(seconds:number){
    this.time=Math.max(0,Math.min(seconds,this.lap.duration))
    this.playing=false
    this.update();this.playButton()
  }
  private playButton(){
    $('#play').innerHTML=icon(this.playing?'Pause':'Play')
    $('#play').setAttribute('aria-label',this.playing?t('暂停','Pause'):t('播放','Play'))
  }
  private update(){
    const [,speed,throttle,brake,gear,rpm]=nearest(this.lap,this.time)
    $('#elapsed').textContent=lapTime(this.time)
    $('#v-speed').textContent=String(speed)
    if(this.playing&&gear&&Number($('#v-gear').textContent)!==gear)sound.click('gear')
    $('#v-gear').textContent=gear?String(gear):'N'
    $('#v-rpm').textContent=String(rpm)
    $('#v-throttle').textContent=String(Math.min(100,throttle))
    $('#v-brake').textContent=brake?t('制动','ON'):t('松开','OFF')
    $('#v-brake').style.color=brake?'#ff504b':''
    const x=this.fraction()
    const timeline=$<HTMLInputElement>('#timeline')
    timeline.value=String(this.pair?x:this.time)
    timeline.setAttribute('aria-valuetext',lapTime(this.time))
    $('.playhead').style.left=x*100+'%'
    if(this.pair){
      const opponent=teammate(this.team)
      const otherTime=this.pair.right.seconds(x)
      const rivalSpeed=nearest(opponent,otherTime)[1]
      $('#mate-speed').textContent=String(rivalSpeed)
      const delta=this.time-otherTime
      $('#delta').textContent=difference(delta)
      $('#delta').style.color=delta<-.0005?'#7de4b3':delta>.0005?'#ff9183':''
      $('.playhead').style.setProperty('--other',98-rivalSpeed/3.7+'%')
    }
    $('.playhead').style.setProperty('--dot',98-speed/3.7+'%')
    const sector=this.time<this.lap.sectors[0]?0:this.time<this.lap.sectors[0]+this.lap.sectors[1]?1:2
    document.querySelectorAll('.splits button').forEach((e,i)=>e.classList.toggle('lit',i===sector))
  }
  tick(dt:number){
    if(!this.playing)return
    this.time=Math.min(this.time+dt*this.speed,this.lap.duration)
    if(this.time===this.lap.duration){this.playing=false;this.playButton()}
    this.update()
  }
}
