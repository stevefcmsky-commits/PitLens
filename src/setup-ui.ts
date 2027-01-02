import {atSetup,type SetupResult} from './setup-analysis'
import type {SetupTrack} from './sector'
import {t} from './ui'

export const trackLabels={technical:['技术弯／颠簸','Technical / bumps'],fast:['高速连续弯','High-speed sweep'],sprint:['直线加速','Straight-line'] } as const
export const chartModes=['speed','delta','clearance'] as const
export type SetupChart=typeof chartModes[number]

export function trackLabel(track:SetupTrack){const l=trackLabels[track];return t(l[0],l[1])}
const signed=(v:number,digits=1)=>v===0?'0':(v>0?'+':'−')+Math.abs(v).toFixed(digits)
const format=(v:number|null,digits:number)=>v===null?'—':v.toFixed(digits)

export function setupHeadline(a:SetupResult,b:SetupResult){
  const finishA=a.seconds!==null,finishB=b.seconds!==null
  const diff=finishA&&finishB?b.seconds!-a.seconds!:null
  const label=diff===null?t('未形成有效双组成绩','No valid A/B time'):Math.abs(diff)<.01?t('两组基本相同','A and B are matched'):diff<0?t('B 组更快','B is quicker'):t('B 组更慢','B is slower')
  return `<div class="setup-result-head"><div><small>${t('同一辅助驾驶策略','SAME DRIVER POLICY')}</small><strong id="estimate">${diff===null?'—':signed(diff,2)+' s'}</strong><span>${label}</span></div><b class="setup-result-badge" data-tone="${diff!==null&&diff<-.01?'gain':diff!==null&&diff>.01?'loss':'even'}">${t('B 对 A','B VS A')}</b></div>`
}

export function setupReport(a:SetupResult,b:SetupResult){
  const data=[
    [t('赛段用时','Sector time'),'s',a.seconds,b.seconds,2],
    [t('最高速度','Peak speed'),'km/h',a.topSpeed,b.topSpeed,0],
    [t('弯中最低速','Min. corner speed'),'km/h',a.cornerSpeed,b.cornerSpeed,0],
    [t('最低底板间隙','Min. clearance'),'mm',a.minClearance,b.minClearance,1],
    [t('触底风险区','Low-clearance distance'),'m',a.strikeDistance,b.strikeDistance,0],
    [t('克服空气阻力做功','Aero drag work'),'kJ',a.dragWork,b.dragWork,0],
    [t('辅助制动距离','Brake distance'),'m',a.brakingDistance,b.brakingDistance,0],
    [t('最大路线偏移','Max. line error'),'m',a.maxSlide,b.maxSlide,1]
  ] as const
  return `<section class="setup-results">
    <div class="setup-compare" role="table" aria-label="${t('模拟结果对照','Simulated A/B results')}">
      <div role="row" class="setup-table-head"><span role="columnheader">${t('已测指标','MEASURED IN SIM')}</span><span role="columnheader">A</span><span role="columnheader">B</span><span role="columnheader">Δ</span></div>
      ${data.map(([name,unit,x,y,d])=>`<div role="row"><span role="cell">${name}<small>${unit}</small></span><b role="cell">${format(x,d)}</b><b role="cell">${format(y,d)}</b><em role="cell">${x===null||y===null?'—':signed(y-x,d)}</em></div>`).join('')}
    </div>
    <div class="setup-advice">${advice(a,b)}</div>
  </section>`
}

function advice(a:SetupResult,b:SetupResult){
  if(b.outcome!=='finish')return t('B 组未完成赛段；勿用无效用时比较。减小翼面开度、检查前后气动平衡后再试。','B did not complete the sector. Do not compare invalid times. Check wing opening and aerodynamic balance.')
  if(a.outcome!=='finish')return t('A 组未完成赛段。先将 B 存为 A 或恢复基准，再比较两组。','A did not complete the sector. Save B as A or restore the reference before comparing.')
  const drag=b.dragWork-a.dragWork,clear=b.minClearance-a.minClearance,risk=b.strikeDistance-a.strikeDistance
  const lines:string[]=[]
  if(Math.abs(drag)>10)lines.push(t(`B 组克服空气阻力做功${drag<0?'减少':'增加'}约 ${Math.round(Math.abs(drag))} kJ。`,`B uses about ${Math.round(Math.abs(drag))} kJ ${drag<0?'less':'more'} work against aerodynamic drag.`))
  else lines.push(t('空气阻力做功接近。','Aerodynamic drag work is similar.'))
  if(b.strikeDistance>1)lines.push(t(`B 组约 ${Math.round(b.strikeDistance)} m 处于模型的低间隙区（<7 mm）；增加车高或弹簧刚度可试验，但抓地力可能有代价。`,`B spends about ${Math.round(b.strikeDistance)} m below the model's 7 mm clearance threshold. Try raising ride height or spring rate; grip can change as well.`))
  else if(risk < -1 || clear>2)lines.push(t(`B 的最低底板间隙增大约 ${Math.max(0,clear).toFixed(1)} mm，触底风险区减少；不代表真实赛车测量值。`,`B retains about ${Math.max(0,clear).toFixed(1)} mm more minimum clearance; this is a model estimate, not a car measurement.`))
  else if(b.cornerSpeed!==null&&a.cornerSpeed!==null&&Math.abs(b.cornerSpeed-a.cornerSpeed)>1)lines.push(t(`弯中最低速${b.cornerSpeed>a.cornerSpeed?'增加':'降低'}约 ${Math.round(Math.abs(b.cornerSpeed-a.cornerSpeed))} km/h。注意气动载荷与直线阻力的权衡。`,`Minimum corner speed changes by ${signed(b.cornerSpeed-a.cornerSpeed,0)} km/h. Balance corner grip against straight-line drag.`))
  else if(!lines[1])lines.push(t('试着一次只动一项，再查看曲线中的变化，而不是追求总分。','Change one parameter at a time and examine where the trace changes; there is no arbitrary setup score.'))
  return `<strong>${t('工程师笔记','ENGINEER’S NOTE')}</strong><p>${lines.join(' ')}</p>`
}

const x0=48,x1=690,y0=12,y1=82
export function chartX(distance:number,total:number){return x0+(x1-x0)*distance/Math.max(1,total)}

export function setupTraceChart(a:SetupResult,b:SetupResult,mode:SetupChart,cursor:number){
  const total=a.plan.distance
  const values=(r:SetupResult)=>r.frames.filter((_,i)=>i%2===0||i===r.frames.length-1).map(f=>{
    if(mode==='delta'){const other=atSetup(a,f.distance);return other?{d:f.distance,y:f.time-other.time}:undefined}
    return {d:f.distance,y:mode==='speed'?f.speed:f.clearance}
  }).filter((x):x is {d:number,y:number}=>!!x)
  const pointsA=values(a),pointsB=values(b),all=[...pointsA,...pointsB].map(x=>x.y)
  let lo=Math.min(...all),hi=Math.max(...all)
  const step=mode==='speed'?20:mode==='clearance'?5:.2
  if(mode==='delta'){lo=Math.min(0,lo);hi=Math.max(0,hi)}
  if(mode==='clearance'){lo=Math.min(7,lo);hi=Math.max(7,hi)}
  lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step
  if(hi-lo<step){hi+=step;lo-=step}
  const y=(n:number)=>y1-(y1-y0)*(n-lo)/(hi-lo)
  const path=(points:typeof pointsA)=>points.map(p=>chartX(p.d,total).toFixed(1)+','+y(p.y).toFixed(1)).join(' ')
  const unit=mode==='speed'?'km/h':mode==='delta'?'s':'mm'
  const axisLabels=[lo,(lo+hi)/2,hi].map(v=>`<text x="40" y="${y(v)+3.5}" text-anchor="end">${v.toFixed(mode==='delta'?1:0)}</text><path class="setup-gridline" d="M48 ${y(v)}H690"/>`).join('')
  const bands=a.plan.line.slice(0,-1).map((p,i)=>p.curve?`<rect x="${chartX(p.at,total)}" y="7" width="${Math.max(0,chartX(a.plan.line[i+1].at,total)-chartX(p.at,total))}" height="77" class="setup-corner-band"/>`:'').join('')
  return `<svg class="setup-trace" viewBox="0 0 710 104" aria-label="${t('模拟赛段曲线，A 与 B 对照','Simulated A/B sector trace')}" role="img" preserveAspectRatio="none">
    ${bands}${axisLabels}
    ${mode==='clearance'?'<path class="setup-threshold" d="M48 '+y(7)+'H690"/>':''}
    ${mode==='delta'?'<path class="setup-zero" d="M48 '+y(0)+'H690"/>':'<polyline class="setup-curve-a" points="'+path(pointsA)+'"/>'}
    <polyline class="setup-curve-b" points="${path(pointsB)}"/>
    <line id="setup-cursor-line" class="setup-chart-cursor" x1="${chartX(cursor,total)}" x2="${chartX(cursor,total)}" y1="7" y2="86"/>
    ${[0,total/2,total].map(d=>`<text x="${chartX(d,total)}" y="99" text-anchor="middle">${Math.round(d)}m</text>`).join('')}<text x="5" y="10">${unit}</text>
    </svg>`
}

export function trackMap(r:SetupResult,cursor:number){
  const points=r.plan.line,xs=points.map(p=>p.x),zs=points.map(p=>p.z),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs)
  const scale=Math.min(176/Math.max(1,maxX-minX),48/Math.max(1,maxZ-minZ))
  const x=(n:number)=>12+(maxX-n)*scale
  const y=(n:number)=>34+(n-(minZ+maxZ)/2)*scale
  const path=points.map(p=>x(p.x).toFixed(1)+','+y(p.z).toFixed(1)).join(' ')
  const at=r.plan.sample(cursor)
  return `<svg class="setup-map" viewBox="0 0 200 68" role="img" aria-label="${t('测试赛段地图','Test sector map')}"><polyline points="${path}" stroke="#434d59" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${path}" stroke="#c1ced6" stroke-width="1.6" fill="none" stroke-dasharray="3 3"/><circle cx="${x(points[0].x)}" cy="${y(points[0].z)}" r="3" fill="#fff"/><circle cx="${x(at.x)}" cy="${y(at.z)}" r="4.5" fill="#a6ffdb" stroke="#0d1519" stroke-width="1.5"/></svg>`
}