import type {Bench} from './bench'
import type {LapTimer} from './course'
import {t} from './ui'
import {raceDialMarkup,updateOfflineDial} from './race-dial'

export const lapClock=(s:number|null|undefined)=>s==null||!Number.isFinite(s)?'--:--.---':Math.floor(Math.round(s*1000)/60000)+':'+Math.floor(Math.round(s*1000)%60000/1000).toString().padStart(2,'0')+'.'+(Math.round(s*1000)%1000).toString().padStart(3,'0')
const splitClock=(s:number|null)=>s===null?'—':s.toFixed(3)
const deltaClock=(s:number|null)=>s===null?'—':(s<0?'−':'+')+Math.abs(s).toFixed(3)
const setText=(node:Element|null,value:string)=>{if(node&&node.textContent!==value)node.textContent=value}

export const energyMarkup=()=>`<section class="race-power" aria-label="${t('动力及空气动力学状态','Power and active aero state')}">
 <span class="race-ers"><span class="race-ers-head"><small>ERS</small><output data-hud-energy>100%</output><output data-hud-power>0 kW</output></span><i class="race-ers-track"><i></i></i></span>
 <span class="race-wing"><button data-rig="aero-auto" type="button" aria-pressed="true" aria-label="${t('切换主动气动自动控制','Toggle automatic active aero')}" title="${t('自动 / 手动直道翼 · Shift+X','Automatic / manual wing · Shift+X')}"><small data-hud-aero-control>${t('气动自动','AERO AUTO')}</small><output data-hud-wing>${t('弯道','CORNER')}</output></button></span>
 <span class="race-drive"><small>${t('模式','MODE')}</small><output data-hud-mode>AUTO</output></span>
</section>`

export class DrivingHUD{
 private root=document.createElement('section')
 private meter?:HTMLElement
 private radial?:HTMLElement
 private minimal=false
 private active=false
 constructor(private stage:HTMLElement){
   this.root.className='race-timing'
   stage.append(this.root)
   this.render()
   this.root.onclick=e=>{
      const toggle=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-hud-minimal]')
      if(!toggle)return
      this.minimal=!this.minimal
      this.stage.classList.toggle('race-hud-minimal',this.minimal)
      toggle.setAttribute('aria-pressed',String(this.minimal))
      toggle.textContent=this.minimal?t('完整','FULL'):t('精简','MIN')
   }
 }
 mount(root:HTMLElement){
   this.meter=root.querySelector('.race-power')??undefined
   root.insertAdjacentHTML('beforeend',raceDialMarkup('radial'));this.radial=root.querySelector('.offline-radial')??undefined
   this.render()
 }
 private render(){
   this.root.setAttribute('aria-label',t('实际模拟圈速及计时段','Simulated lap timing and sectors'))
   this.root.title=t('封闭赛道按实际模拟弧长三等分计时；非 FIA 真实赛道计时。','Closed circuits use measured simulated arc-length thirds, not FIA real-track timings.')
   this.root.innerHTML=`<header class="race-time-head"><span data-hud-session>${t('练习','PRACTICE')}</span><button type="button" data-hud-minimal aria-pressed="${this.minimal}" aria-label="${t('切换精简赛车 HUD','Toggle minimal race HUD')}">${this.minimal?t('完整','FULL'):t('精简','MIN')}</button></header>
   <div class="race-current"><small data-hud-current-label>${t('当前圈','CURRENT LAP')}</small><strong data-hud-current>--:--.---</strong><b data-hud-lap>01</b></div>
   <div class="race-lap-progress" role="presentation"><i></i></div>
   <div class="race-timing-history"><span><small>${t('上一圈','LAST LAP')}</small><output data-hud-last>—</output></span><span><small>${t('个人最佳','PERSONAL BEST')}</small><output data-hud-best>—</output></span></div>
   <div class="race-sector-grid">${[1,2,3].map(i=>`<div data-hud-sector="${i}"><small>S${i}</small><output>—</output><span>—</span><i></i></div>`).join('')}</div>
   <div class="race-timing-foot"><span data-hud-validity>${t('有效圈','VALID LAP')}</span><span>${t('计时线 Δ','SPLIT Δ')} <output data-hud-delta>—</output></span></div>`
   this.root.hidden=!this.active
 }
 update(b:Bench,timer:LapTimer|undefined,enabled:boolean,showTiming=true,aeroAngle=b.straight?1:0,race=false,radial=false){
   this.stage.classList.toggle('race-radial-active',enabled&&radial)
   if(this.radial&&enabled&&radial){
      updateOfflineDial(this.radial,b,aeroAngle)
      // Keep compatibility telemetry synchronized at the radial HUD's cadence,
      // rather than letting the hidden bench meter's throttled tick lag behind.
      const stand=this.radial.parentElement!
      setText(stand.querySelector('[data-speed]'),String(Math.round(b.speed)))
      setText(stand.querySelector('[data-gear]'),this.radial.querySelector('[data-radial=gear]')!.textContent??'')
      setText(stand.querySelector('[data-rpm]'),String(Math.round(b.rpm)))
   }
   if(this.active!==enabled){this.active=enabled;this.stage.classList.toggle('race-hud-active',enabled)}
   this.root.hidden=!enabled||!showTiming
   if(!enabled)return
   const meter=this.meter
   if(meter){
      const pct=Math.max(0,Math.min(100,Math.round(b.energy*25)))
      const kw=Math.round(b.electricKW)
      setText(meter.querySelector('[data-hud-energy]'),pct+'%')
      setText(meter.querySelector('[data-hud-power]'),(kw>0?'+':'')+String(kw)+' kW')
      meter.style.setProperty('--ers',String(pct/100))
      meter.dataset.power=kw>0?'deploy':kw<0?'recover':'idle'
      const aero= meter.querySelector('[data-rig=aero-auto]')
      aero?.setAttribute('aria-pressed',String(b.aeroAuto))
      setText(meter.querySelector('[data-hud-aero-control]'),b.aeroAuto?t('气动自动','AERO AUTO'):t('气动手动','AERO MAN'))
      meter.dataset.aeroAuto=String(b.aeroAuto)
      const transitioning=b.straight?aeroAngle<.995:aeroAngle>.005
      setText(meter.querySelector('[data-hud-wing]'),transitioning?t('切换中','TRANSIT'):b.straight?t('直道','STRAIGHT'):t('弯道','CORNER'))
      meter.dataset.aero=transitioning?'transit':b.straight?'straight':'corner'
      meter.dataset.mode=b.pitLimiter?'pit':b.boost?'boost':'normal'
      setText(meter.querySelector('[data-hud-mode]'),b.pitLimiter?'PIT':b.boost?t('释放','BOOST'):b.auto?'AUTO':'MAN')
   }
   if(this.root.hidden)return
   const q=(selector:string)=>this.root.querySelector(selector)
   this.root.dataset.timed=String(!!timer)
   if(!timer){
      setText(q('[data-hud-session]'),t('开放练习','FREE PRACTICE'))
      setText(q('[data-hud-current-label]'),t('净行驶距离','NET DISTANCE'))
      setText(q('[data-hud-current]'),(b.travel/1000).toFixed(2)+' km')
      setText(q('[data-hud-lap]'),'—')
      setText(q('[data-hud-validity]'),t('开放路线 · 无圈速计时','OPEN ROUTE · NO LAP TIMING'))
      this.root.dataset.valid='true'
      return
   }
   const lap=timer.number,splits=timer.splits
   const personal=timer.best?lapClock(timer.best):'—'
   const last=timer.number>1?(timer.last?lapClock(timer.last):t('无效','INVALID')):'—'
   const delta=splits.checkpointDelta(timer)
   this.root.dataset.valid=String(timer.valid)
   setText(q('[data-hud-session]'),(race?t('比赛','RACE'):t('计时练习','TIMED PRACTICE'))+' / S'+timer.sector)
   setText(q('[data-hud-current-label]'),t('当前圈','CURRENT LAP'))
   setText(q('[data-hud-current]'),lapClock(timer.elapsed))
   setText(q('[data-hud-lap]'),'L'+String(lap).padStart(2,'0'))
   setText(q('[data-hud-last]'),last)
   setText(q('[data-hud-best]'),personal)
   const progress=q('.race-lap-progress i') as HTMLElement
   progress.style.transform='scaleX('+Math.max(0,Math.min(1,timer.progress/timer.length))+')'
   for(let i=0;i<3;i++){
      const cell=q('[data-hud-sector="'+(i+1)+'"]') as HTMLElement
      const time=splits.current[i],d=splits.deltas[i]
      cell.dataset.state=!timer.valid?'invalid':time!==null?(d===null?'first':d<-.0005?'best':d>.0005?'slower':'equal'):i+1===timer.sector?'running':'pending'
      setText(cell.querySelector('output'),splitClock(time))
      setText(cell.querySelector('span'),timer.valid?deltaClock(d):'—')
   }
   setText(q('[data-hud-validity]'),timer.valid?t('有效圈','VALID LAP'):t('本圈无效','LAP INVALID'))
   const box=q('[data-hud-delta]') as HTMLElement
   box.dataset.state=delta===null?'none':delta<-.0005?'best':delta>.0005?'slower':'equal'
   setText(box,deltaClock(delta))
 }
 dispose(){
   this.stage.classList.remove('race-hud-active','race-hud-minimal','race-radial-active')
   this.root.remove()
 }
}
