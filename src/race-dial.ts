import {gearLabel,limit,type Bench} from './bench'
import {t} from './ui'

// Both online and offline driving share the exact same open RPM arc, ERS
// arc, pedal bars and typographic hierarchy. Markup scopes keep existing
// online lookups and offline bench instrumentation intact.
export function raceDialMarkup(scope:'online'|'radial'='online'){
  const offline=scope==='radial',attr=(field:string)=>'data-'+scope+'="'+field+'"',fade='race-dial-fade-'+scope
  const mode=offline?' <button type="button" data-rig="aero-auto" aria-pressed="true" aria-label="'+t('切换主动气动自动控制','Toggle automatic active aero')+'" title="'+t('自动 / 手动直道翼 · Shift+X','Automatic / manual wing · Shift+X')+'"><small '+attr('drive-mode')+'>AERO AUTO</small></button>':'<small '+attr('drive-mode')+'>AUTO</small>'
  return `<div class="online-dash${offline?' offline-radial':''}" role="group" aria-label="${t('赛车仪表','Race instruments')}">
    <svg class="online-dial" viewBox="0 0 240 220" aria-hidden="true">
      <defs><radialGradient id="${fade}"><stop offset="0" stop-color="#0c0d0e" stop-opacity=".90"/><stop offset=".70" stop-color="#0c0d0e" stop-opacity=".70"/><stop offset="1" stop-color="#0c0d0e" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="120" cy="109" rx="113" ry="107" fill="url(#${fade})"/>
      <circle cx="120" cy="108" r="97" fill="none" stroke="#edeae5" stroke-opacity=".12" stroke-width=".8" />
      <g class="online-revs">${Array.from({length:24},(_,i)=>{const a=(140+i*10.8)*Math.PI/180,b=(140+i*10.8+7.3)*Math.PI/180,xy=(v:number)=>[120+91*Math.cos(v),108+91*Math.sin(v)].map(n=>n.toFixed(2)).join(' ');return '<path class="rev-segment '+(i>=21?'red':i>=17?'amber':'green')+'" d="M '+xy(a)+' A 91 91 0 0 1 '+xy(b)+'"/>'}).join('')}</g>
      <path class="online-ers-track" d="M 62 170 A 87 87 0 0 0 178 170" pathLength="100"/>
      <path class="online-ers-arc" d="M 62 170 A 87 87 0 0 0 178 170" pathLength="100"/>
    </svg>
    <div class="online-rev-head"><small>RPM</small><output ${attr('rpm')}>3,500</output>${mode}</div>
    <div class="online-speed"><b ${attr('gear')}>1</b><small ${offline?attr('gear-mode'):''}>GEAR</small><strong ${attr('speed')}>0</strong><span>KM/H</span></div>
    <div class="online-ers"><b>ERS</b><span ${attr('energy')}>100%</span><output ${attr('power')}>0 kW</output></div>
    <div class="online-inputs"><span>THR <i><em></em></i></span><span>BRK <i><em></em></i></span></div>
  </div>`
}
const clamp01=(v:number)=>Math.max(0,Math.min(1,v))
export function updateDialMotion(dial:HTMLElement,b:Bench){
  const count=Math.round(24*clamp01(b.rpm/limit));if(dial.dataset.revs!==String(count)){dial.dataset.revs=String(count);dial.querySelectorAll('.rev-segment').forEach((segment,i)=>segment.classList.toggle('lit',i<count))}
  const ers=dial.querySelector<SVGPathElement>('.online-ers-arc');if(ers)ers.style.strokeDasharray=String(clamp01(b.energy/4)*100)+' 100'
  dial.dataset.power=b.electricKW>0?'deploy':b.electricKW<0?'recover':'idle';dial.dataset.boost=String(b.boost||b.straight)
  const pedals=dial.querySelectorAll<HTMLElement>('.online-inputs em');pedals[0].style.transform='scaleX('+clamp01(b.throttle)+')';pedals[1].style.transform='scaleX('+clamp01(b.brake)+')'
}
export function updateOfflineDial(dial:HTMLElement,b:Bench,aeroAngle:number){
  updateDialMotion(dial,b)
  const write=(key:string,v:string)=>{const node=dial.querySelector('[data-radial="'+key+'"]');if(node&&node.textContent!==v)node.textContent=v}
  write('rpm',Math.round(b.rpm).toLocaleString('en-US'));write('speed',String(Math.round(b.speed)));write('gear',gearLabel(b.gear));write('gear-mode',b.pitLimiter?'PIT':b.auto?'GEAR · AUTO':'GEAR · MAN')
  write('energy',Math.round(clamp01(b.energy/4)*100)+'%');const kw=Math.round(b.electricKW);write('power',(kw>0?'+':'')+kw+' kW')
  const transit=b.straight?aeroAngle<.995:aeroAngle>.005;const wing=transit?'TRANSIT':b.straight?'STRAIGHT':'CORNER'
  write('drive-mode',(b.aeroAuto?'A':'M')+' · '+wing);dial.dataset.aero=transit?'transit':b.straight?'straight':'corner';dial.dataset.aeroAuto=String(b.aeroAuto)
  dial.querySelector('[data-rig=aero-auto]')?.setAttribute('aria-pressed',String(b.aeroAuto))
}
