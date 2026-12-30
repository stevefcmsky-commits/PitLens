import type {Part} from './car'
import type {Team} from './teams'
import {lastFiling,sourceUrl,venue} from './filings'
import {circuit,sampleLap,lapTime} from './telemetry'
import {regulation,specs} from './specs'
import {en,external,escape,icon,t} from './ui'

function telemetry(part:Part,team:Team){
  const lap=sampleLap(team),rows=lap.samples
  const peak=(col:number)=>rows.reduce((a,b)=>b[col]>a[col]?b:a)
  let point:number[],value:string
  switch(part){
    case 'v6':
      point=peak(5)
      value=t('样本最高转速','Peak RPM')+' · '+point[5].toLocaleString('en-US')+' rpm'
      break
    case 'brakes':{
      const events=rows.filter((r,i)=>r[3]&&!rows[i-1]?.[3])
      point=events[0]
      value=t('首次制动采样','First brake sample')+' · '+point[1]+' km/h'
      break
    }
    case 'gearbox':
      point=rows.find((r,i)=>i>0&&r[4]<rows[i-1][4])??peak(4)
      value=t('首次降挡至','First downshift to')+' '+point[4]+t(' 挡','')+' · '+point[1]+' km/h'
      break
    case 'front-wheels':case 'rear-wheels':case 'cockpit':
      point=peak(1)
      value=t('样本最高车速','Peak car speed')+' · '+point[1]+' km/h'
      break
    default:return ''
  }
  return `<button data-sample="${point[0]}" class="spec-jump">
    <span><small>${circuit()+t('排位赛',' qualifying')} · ${lap.abbr} · L${lap.lap}</small>
    <b>${value}</b><small>${t('定位到遥测','Jump to telemetry')} · ${lapTime(point[0])}</small></span>${icon('Play',16)}</button>`
}
function filing(part:Part,team:Team){
  const data=lastFiling(team.id,part)
  if(!data)return ''
  const {report,index,row}=data
  const [page,,name,,zh,eng]=row
  const summary=t(zh??name,eng??name)
  return `<section class="spec-filing">
    <header>${t('最近相关申报','Latest related filing')}${external(sourceUrl(report,page),'FIA · P.'+page)}</header>
    <button class="spec-jump" data-filing="${escape(report.file)}" data-index="${index}">
      <span><small>${report.date} · ${escape(venue(report.file,en()))}${zh?'':t(' · 待复核',' · Unreviewed')}</small>
      <b>${escape(summary)}</b></span>${icon('ChevronRight',16)}
    </button></section>`
}
export function details(key:Part,team:Team){
  const {metrics,note,article,page}=specs[key]
  const cells=metrics.map(([v,zh,eng])=>`<div><b>${v}</b><small>${t(zh,eng)}</small></div>`).join('')
  return `<section class="spec">
    <header>${t('FIA 2026 · 技术规则','FIA 2026 · Regulations')}${external(regulation+'#page='+page,article)}</header>
    <div class="metrics">${cells}</div><p>${t(...note)}</p>
    ${telemetry(key,team)}${key==='ftm'?'':filing(key,team)}
  </section>`
}
