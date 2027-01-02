import ratios from '../data/transmission.json'
import {teams} from './teams'
import {groups} from './parts'
import {frontAxle} from './front-axle'
import {internal,type Car,type Part} from './car'
import {lapTime,qualifying,circuit,sampleLap,teammate} from './telemetry'
import {difference} from './laps'
import {actuatorSource,alpineSource,wing,mclarenWingSource} from './wing'
import {specs,regulation} from './specs'
import {reports,venue,sourceUrl,component} from './filings'
import {modelOrigin,lapSummary,maxCars,type Metric} from './compare-data'
import type {Studio} from './studio'
import {$,en,escape,external,icon,level,nameOf,range,t,teamName} from './ui'
import credits from '../data/credits.json'

type Row=[label:string,values:string[],unit?:string]
type Sheet={rows:Row[],source:string,note:string}
const slot=(i:number)=>'ABCD'[i]
const mm=(n:number)=>Math.round(n*1000).toString()

function laps(cars:Car[]):Sheet{
  const laps=cars.map(c=>sampleLap(c.team)),info=laps.map(lapSummary)
  const delta=(a:number,b:number)=>a===b?'±0.000':difference(a-b)
  const time=(s:number,best:number)=>s===best?`<strong>${s.toFixed(3)}</strong>`:s.toFixed(3)
  const rows:Row[]=[
    [t('单圈用时','Lap time'),laps.map(l=>lapTime(l.duration))],
    [t('与 A 相差','Gap to A'),laps.map((l,i)=>i?delta(l.duration,laps[0].duration):t('基准','Reference')),'s'],
    [t('最高车速','Top speed'),info.map(v=>String(v.peak)),'km/h']
  ]
  for(let i=0;i<3;i++){
    const best=Math.min(...laps.map(l=>l.sectors[i]))
    rows.push([t('第 '+(i+1)+' 计时段','Sector '+(i+1)),laps.map(l=>time(l.sectors[i],best)),'s'])
  }
  rows.push(
    [t('最低车速','Min speed'),info.map(v=>String(v.minimum)),'km/h'],
    [t('均速估计','Mean speed'),info.map(v=>v.average.toFixed(1)),'km/h'],
    [t('峰值转速','Peak RPM'),info.map(v=>String(v.rpm)),'rpm'],
    [t('全油门占比','Full throttle'),info.map(v=>v.full.toFixed(1)),'%'],
    [t('制动占比','On brakes'),info.map(v=>v.braking.toFixed(1)),'%'],
    [t('升挡 / 降挡','Ups / downs'),info.map(v=>v.up+' / '+v.down)],
    [t('动力单元','Power unit'),cars.map(c=>c.team.pu)],
    [t('样本圈次','Sample lap'),laps.map(l=>'L'+l.lap)],
    [t('采样点','Samples'),laps.map(l=>String(l.samples.length))]
  )
  return {rows,source:external(qualifying(),circuit()+t('排位赛',' qualifying'))+' · '+external('https://openf1.org/docs/','OpenF1'),
    note:circuit()+t(' · 2026 排位赛，每位车手各取一圈。负差值表示比 A 快，绿色标出最快计时段。均速、油门 ≥99% 和制动占比按相邻样本中点估算。换挡统计为采样间挡位变化次数。',' · One qualifying lap per driver in 2026. Negative gaps are faster than A. Fastest sectors are green. Average speed, throttle ≥99% and brake shares use time to adjacent sample midpoints. Shifts count changes between samples.')}
}
function geometry(cars:Car[],part?:Part):Sheet{
  const rows:Row[]=[]
  const shared=part&&internal.includes(part)
  const size=cars.map(c=>part?c.specimen(part)!.size:c.dimensions)
  const title=part?nameOf(part):t('整车','Car')
  if(!part||part==='front-suspension'){
    rows.push([t('前悬架','Front suspension'),cars.map(c=>frontAxle[c.team.id].pull?t('拉杆','Pullrod'):t('推杆','Pushrod'))])
    if(part)rows.push(
      [t('斜杆内端高度','Inboard rod height'),cars.map(c=>String(frontAxle[c.team.id].rod[1])),'mm'],
      [t('转向内端高度','Inboard tie rod height'),cars.map(c=>String(frontAxle[c.team.id].rack[1])),'mm'])
  }
  if(part==='rear-wing'||!part){
    rows.push([t('尾翼机构','Rear wing'),cars.map(({team:{id}})=>{
      if(id==='alp')return external(alpineSource,t('后缘下压','Trailing edge down'))
      if(id==='mcl')return external(mclarenWingSource,'H-wing · 180°')
      if(id==='fer')return t('端板翻转','Outboard flip')
      if(id==='rbr')return t('中置抬升','Central lift')
      return t('常规示意','Standard demo')
    })])
    rows.push([t('估计转角','Est. travel'),cars.map(c=>{
      const mount=wing(c.team.id)
      return mount?(mount.turn>0?'↺ ':'↻ ')+Math.abs(mount.turn)+'°':'—'
    })])
  }
  if(part==='gearbox'){
    for(let i=0;i<8;i++)rows.push([t((i+1)+' 挡转速','Gear '+(i+1)),cars.map(c=>ratios[c.team.id].rate[i].toFixed(2)),'rpm/(km/h)'])
  }
  if(!shared){
    rows.push([t('纵向长度','Length'),size.map(v=>mm(v.x)),'mm'],
      [t('横向宽度','Width'),size.map(v=>mm(v.z)),'mm'],[t('垂直高度','Height'),size.map(v=>mm(v.y)),'mm'])
    if(part){
      rows.push([t('中心离地','Centre height'),cars.map(c=>mm(c.specimen(part)!.center.y)),'mm'])
    }else{
      rows.push([t('展示轴距','Wheelbase'),cars.map(c=>mm(c.specimen('rear-wheels')!.center.x-c.specimen('front-wheels')!.center.x)),'mm'],
        [t('前轮直径','Front diameter'),cars.map(c=>mm(c.specimen('front-wheels')!.size.y)),'mm'],
        [t('后轮直径','Rear diameter'),cars.map(c=>mm(c.specimen('rear-wheels')!.size.y)),'mm'])
    }
  }
  rows.push([t('动力单元','Power unit'),cars.map(c=>c.team.pu)],
    [t('车身参考','Bodywork'),cars.map(({team:{id}})=>external(credits[id].url,modelOrigin[id]))])
  const source=part?external(regulation+'#page='+specs[part].page,'FIA '+specs[part].article):external(regulation,t('FIA 规则','FIA rules'))
  return {rows,source:part==='gearbox'?external('https://openf1.org/docs/','OpenF1 · 2026') :title+' · '+t('展示模型估算','Model only')+' · '+source+(!part||part==='rear-wing'?' · '+external(actuatorSource,t('翻转尾翼资料','Flip-wing sources')):''),
    note:part==='front-suspension'?t('高度取自左前悬架展示模型，基准为轮胎接地面。斜杆和转向杆的内端用于定位车内机构，数值未经车队确认。','Heights are measured from the ground on the left front of the display car. Inner rod ends guide the reconstructed mechanisms. These dimensions are unconfirmed.'):
      part==='gearbox'?t('20 站排位赛中，两位车手在各挡的转速与车速之比取中位数。已排除制动和换挡附近采样。轮胎滚动半径、打滑及主减速比会影响该值，不能由此反推实际齿数。','Median RPM divided by road speed in each gear from both drivers across 20 qualifiers, excluding braking and shifts. Tyre radius, slip and final drive affect this value. Actual tooth counts are unknown.'):shared?t('内部传动和动力部件使用通用教学模型。没有各队的内部图纸，不对这组尺寸作车队排名。','The internal powertrain assemblies are common teaching models. No team-specific internal dimensions are available.'):
    t('尺寸取自组装状态、弯道翼位下的模型包围盒，包含同组支架。尾翼特写截取上段和端板，尺寸按完整翼面组统计，端板可单选。左右对称件取单侧，制动器取前轮。迈阿密配置的翻转角为演示估计；迈凯伦官方确认 180°，其机构几何仍为示意。车队未提供这组实测尺寸。','Bounding boxes of the assembled, closed-wing model include grouped mounts. The close-up shows the upper wing with endplates. Measurements cover the full wing group, excluding endplates. Paired components use one side, brakes use the front. Miami flip angles are estimates; McLaren’s 180° travel is team-confirmed, its geometry illustrative. These are not team measurements.')}
}
function filings(cars:Car[],part?:Part):Sheet{
  const lists=cars.map(({team})=>reports.flatMap(report=>report.teams[team.id]
    .filter(row=>!part||component(row[2],team.id).part===part).map(row=>({report,row}))).reverse())
  const rows:Row[]=[
    [t('申报条目','Entries'),lists.map(l=>String(l.length))],
    [t('涉及分站','Events'),lists.map(l=>String(new Set(l.map(item=>item.report.file)).size))],
    [t('最近申报','Last filing'),lists.map(l=>l[0]?.report.date.slice(5)??'—')]
  ]
  const count=Math.min(8,Math.max(...lists.map(l=>l.length)))
  for(let i=0;i<count;i++)rows.push([t('申报','Filing')+' '+(i+1),lists.map(l=>{
    const f=l[i]
    if(!f)return '—'
    return external(sourceUrl(f.report,f.row[0]),venue(f.report.file,en()))+'<span class="file-note">'+escape((en()?f.row[5]:f.row[4])??f.row[2])+'</span>'
  })])
  return {rows,source:(part?nameOf(part):t('整车','Car'))+' · FIA · '+(reports.at(-1)?.date??''),
    note:t('按申报部件归类，每列从新到旧列出最多八条，点击分站查看 FIA 原文。申报不能证明正赛采用或圈速收益，空白仅表示档案中未检索到。','Grouped by component. Each column lists up to eight recent entries. Event links open the filing. A filing does not confirm race use or lap-time gain. Dashes indicate no match in the archive.')}
}
export const comparison={metric:'lap' as Metric,expanded:false,collapsed:false}
export function comparisonSheet(s:Studio){
  const cars=s.fleet,{metric,expanded,collapsed}=comparison
  const panel=$('#panel')
  const data=metric==='lap'?laps(cars):metric==='files'?filings(cars,s.active):geometry(cars,s.active)
  const headers=cars.map(({team},i)=>`<th scope="col" style="--color:${team.accent}"><i>${slot(i)}</i>${team.car}</th>`)
  const tabs:[Metric,string][]=[['lap',t('单圈数据','Lap data')],['model',t('模型尺寸','Model')],['files',t('技术申报','FIA filings')]]
  document.body.dataset.sheet=collapsed?'closed':expanded?'tall':'normal'
  panel.innerHTML=`<div class="sheet-top"><div class="sheet-tabs">
    ${tabs.map(([key,label])=>`<button data-metric="${key}" aria-pressed="${key===metric&&!collapsed}">${label}</button>`).join('')}
    </div><span class="sheet-links">${data.source}</span>
    <button data-do="sheet-size" aria-label="${t('展开或还原数据表','Expand or restore data')}" aria-pressed="${expanded&&!collapsed}">${icon(expanded&&!collapsed?'Minimize':'Maximize',16)}</button>
    <button data-do="sheet-toggle" aria-label="${t('收起或显示数据表','Collapse or show data')}" aria-expanded="${!collapsed}">${icon('ChevronDown',18)}</button></div>
    <div class="sheet-scroll" ${collapsed?'hidden':''} tabindex="0"><table data-metric-table="${metric}" aria-label="${tabs.find(([key])=>key===metric)![1]}">
    <thead><tr><th scope="col">${metric==='lap'?circuit()+t(' · 排位赛',' · Qualifying'):s.active==='rear-wing'&&s.solo&&metric==='model'?t('尾翼 · 上段特写','Upper wing'):s.active?nameOf(s.active):t('整车','Complete car')}</th>${headers.join('')}</tr></thead><tbody>
    ${data.rows.map(([name,values,unit])=>`<tr><th scope="row">${name}${unit?` <small>${unit}</small>`:''}</th>${values.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}
    </tbody></table><p>${data.source}</p><p>${data.note}</p></div>`
  s.resize()
}

export function compare(s:Studio){
  const cars=s.fleet,active=s.active
  const options=groups.map(([zh,eng,keys])=>`<optgroup label="${t(zh,eng)}">
    ${keys.filter(k=>cars.every(c=>c.specimen(k))).map(k=>`<option value="${k}" ${k===active?'selected':''}>${k==='rear-wing'?t('尾翼','Rear wing'):nameOf(k)}</option>`).join('')}</optgroup>`).join('')
  const card=cars.map(({team},i)=>{
    const lap=sampleLap(team)
    const opts=teams.map(o=>`<option value="${o.id}" ${o===team?'selected':''}>${teamName(o)} · ${o.car}</option>`).join('')
    return `<section class="compare-car" style="--color:${team.accent}">
      <div class="compare-title"><i>${slot(i)}</i><label><span class="compact-model">${team.car}</span><select aria-label="${t('选择车队','Team')} ${slot(i)}" data-compare="${i}">${opts}</select>${icon('ChevronDown',14)}</label>
      <button class="stat-swap" data-switch="${team.id}" aria-label="${t('切换队友','Swap driver')} ${team.car}" title="${teammate(team).driver}">${lap.abbr} ${lap.number} ${icon('ArrowLeftRight',13)}</button>
      ${cars.length>2?`<button class="car-remove" data-remove-car="${i}" aria-label="${t('移除','Remove')} ${teamName(team)}">${icon('X',16)}</button>`:''}</div>
      <div class="car-viewport" data-car-view="${team.id}"></div>
    </section>`
  })
  const add=`<button class="add-car" data-do="add-car" ${cars.length===maxCars?'disabled':''}>${icon('Plus',15)} ${t('添加赛车','Add car')} <small>${cars.length}/4</small></button>`
  $('#overlay').innerHTML=`<div class="comparison-bar">
    <label class="parts-choice">${icon('Boxes',17)}<select id="comparison-part" aria-label="${t('对比部件','Compare part')}">
    <option value="">${t('整车对比','Whole car')}</option>${options}</select>${icon('ChevronDown',14)}</label>
    ${active?`<button class="compare-action" data-do="solo" aria-pressed="${s.solo}">${icon('Focus',15)} ${s.solo?t('看安装位','In place'):t('仅看部件','Isolate')}</button>
    <button class="compare-action" data-do="unselect">${t('返回整车','Whole car')}</button>`:
    `<button class="compare-action" data-do="explode">${icon('Layers',15)} ${s.targetExplode>.95?t('组装','Assemble'):t('全部拆开','Explode')}</button>`}
    <div class="compare-adjust">
    ${active==='rear-wing'&&s.solo?range('wing-travel',t('翼位','Travel'),0,100,Math.round(s.targetAero*100),'%'):range('explode',t('拆解','Split'),0,100,Math.round(s.targetExplode*100),'%')}
    <div class="switch aero"><button data-aero="0" aria-pressed="${!s.targetAero}">${t('弯道','Corner')}</button><button data-aero="1" aria-pressed="${s.targetAero===1}">${t('直道','Straight')}</button></div>
    </div>${add}</div>
    <div class="comparison-grid count-${cars.length}">${card.join('')}${cars.length===3?`<div class="compare-empty">${add}</div>`:''}</div>
    <span class="linked">${icon('ArrowLeftRight',14)}${t('同步视角','Linked views')}</span>`
  comparisonSheet(s)
}
export function syncSeparation(s:Studio){
  const el=$<HTMLInputElement>('#explode')
  if(el){el.value=String(Math.round(100*s.targetExplode));level(el,'%')}
  const action=$('[data-do=explode]')
  if(action)action.innerHTML=icon('Layers',15)+(s.targetExplode>.95?t('组装','Assemble'):t('全部拆开','Explode'))
}
