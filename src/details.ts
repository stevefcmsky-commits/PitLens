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
      value=t('本圈采样最高转速','Highest sampled RPM this lap')+' · '+point[5].toLocaleString('en-US')+' rpm'
      break
    case 'brakes':{
      const events=rows.filter((r,i)=>r[3]&&!rows[i-1]?.[3])
      point=events[0]
      if(!point)return ''
      value=t('首次制动采样','First brake sample')+' · '+point[1]+' km/h'
      break
    }
    case 'gearbox':
      point=rows.find((r,i)=>i>0&&r[4]<rows[i-1][4])??peak(4)
      value=t('首次降挡至','First downshift to')+' '+point[4]+t(' 挡','')+' · '+point[1]+' km/h'
      break
    case 'front-wheels':case 'rear-wheels':case 'cockpit':
      point=peak(1)
      value=t('本圈采样最高车速','Highest sampled car speed this lap')+' · '+point[1]+' km/h'
      break
    default:return ''
  }
  return `<details class="spec-telemetry">
    <summary><span>${t('真实排位赛遥测示例','Real qualifying telemetry example')}</span>${icon('ChevronDown',15)}</summary>
    <p>${t('这是一位车手在一圈排位赛中的实际采样，仅用于结合遥测理解部件工作，不是技术规则、部件额定值或仿真转速。','Measurements sampled from one driver’s qualifying lap. Use the replay to understand the component in use; these are not regulation limits, component ratings or animation speeds.')}</p>
    <button data-sample="${point[0]}" class="spec-jump">
      <span><small>${circuit()+t('排位赛',' qualifying')} · ${lap.abbr} · L${lap.lap}</small>
      <b>${value}</b><small>${t('打开遥测回放','Open telemetry replay')} · ${lapTime(point[0])}</small></span>${icon('Play',16)}</button>
  </details>`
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
    ${key==='ftm'?'':filing(key,team)}
  </section>${telemetry(key,team)}`
}
