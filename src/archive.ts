import {reports,component,intent,example,venue,mergeReports,sourceUrl,type Report,type Row} from './filings'
import {tailVariant} from './ftm'
import {illustrate} from './illustration'
import {fiaSource} from './teams'
import type {Studio} from './studio'
import {$,en,escape,external,icon,keyButton,nameOf,pad,t,toast} from './ui'
import {label} from './panels'

type Status={checked?:string,state:'static'|'offline'|'fresh'|'checking'|'review',reports?:Report[]}
let status:Status={state:'static'}
export const local=/^https?:$/.test(location.protocol)&&['127.0.0.1','localhost'].includes(location.hostname)
let checking=false
export async function sync(update:(newData:boolean)=>void){
  if(!local||checking||document.hidden)return
  checking=true
  try{
    status={...status,state:'checking'};update(false)
    const res=await fetch('/api/reports?check=1',{cache:'no-store',signal:AbortSignal.timeout(100000)})
    if(!res.ok)throw Error()
    status=await res.json()
    const before=reports.map(r=>r.hash).join()
    mergeReports(status.reports??[])
    update(before!==reports.map(r=>r.hash).join())
  }catch{
    status={state:'offline'}
    update(false)
  }finally{checking=false}
}

export class Archive{
  private team
  private file=''
  private row=0
  private demo?:ReturnType<typeof illustrate>
  private enlarged=false
  private enabled=true
  private onlyDemo=false
  private disposed=false
  constructor(private s:Studio){
    this.team=s.car.team
    this.latest()
  }
  private lines(r:Report){return r.teams[this.team.id]}
  private get races(){return reports.filter(r=>this.lines(r).length)}
  private get withDemo(){return reports.filter(r=>this.lines(r).some(row=>example(this.team.id,r,row)))}
  private get visible(){return this.onlyDemo?this.withDemo:reports}
  private get current(){return reports.find(r=>r.file===this.file)!}
  latest(){
    if(!this.withDemo.length)this.onlyDemo=false
    this.pick((this.onlyDemo?this.withDemo:this.races).at(-1)??reports.at(-1)!)
  }
  private select(index:number){
    this.row=index;this.enlarged=false;this.enabled=true
    this.demo?.dispose();this.demo=undefined
    const r=this.current,item=this.lines(r)[index]
    const kind=item&&example(this.team.id,r,item)
    this.s.illustrating=!!kind
    if(kind){
      this.demo=illustrate(kind,this.s.car)
      this.s.scene.add(this.demo.group)
    }
    const key=item&&component(item[2],this.team.id).part
    this.s.car.tail?.set(key==='ftm'&&item[4]?tailVariant(r.date):0)
    this.s.setView('hero')
    this.s.focus(key)
    if(key&&key!=='ftm'){
      this.s.desired.zoom=Math.min(this.s.desired.zoom,1.55)
      if(key==='floor'||key==='boards'||key==='sidepods')this.s.desired.yaw=-.39
      if(key==='engine-cover')this.s.desired.elevation=.44
      if(kind==='hoop')Object.assign(this.s.desired,{x:.1,y:.886,z:0,zoom:1.73,yaw:-.83})
      if(kind==='ris')Object.assign(this.s.desired,{x:1.7,y:.56,z:0,zoom:1.78,yaw:1.02,elevation:.139})
      if(kind==='fence')Object.assign(this.s.desired,{x:1.42,y:.425,z:0,zoom:1.71,yaw:1.04,elevation:-.218})
      if(kind==='cascade'||kind==='twin')Object.assign(this.s.desired,{yaw:-.69,elevation:.54})
      if(kind==='board')Object.assign(this.s.desired,{yaw:-.65,elevation:.49})
    }
    this.s.changed=true
  }
  private pick(r:Report){
    this.file=r.file
    const first=this.onlyDemo?this.lines(r).findIndex(row=>example(this.team.id,r,row)):0
    this.select(Math.max(0,first))
  }
  get reference(){return {date:this.current.date,row:this.row}}
  openDate(date:string,index:number){
    const r=reports.find(x=>x.date===date)
    if(r)this.open(r.file,index)
  }
  open(file:string,index:number){
    const r=reports.find(x=>x.file===file)
    if(!r||!this.lines(r)[index])return
    this.onlyDemo=false
    this.file=file
    this.select(index)
    this.render()
    $<HTMLButtonElement>(`[data-row="${index}"]`).scrollIntoView({block:'nearest'})
  }
  private pickRace(file:string){
    this.pick(reports.find(r=>r.file===file)!);this.render()
  }
  private button(row:Row,i:number){
    const [page,n,name,reason,zh,eng]=row
    const title=component(name,this.team.id)
    const detail=t(zh??'',eng??'')
    return `<button data-row="${i}" aria-pressed="${i===this.row}">
      <span><small>${pad(n)}</small><b>${escape(t(title.zh,name))}</b>${example(this.team.id,this.current,row)?'<i>3D</i>':''}${icon('ChevronRight',15)}</span>
      ${detail?`<p>${escape(detail)}</p>`:''}<small>${escape(t(intent(reason),reason))} · P.${page}</small></button>`
  }
  refresh(){
    const el=$('#sync')
    if(!el)return
    const text={
      static:t('离线快照','Bundled data'),fresh:t('已检查 FIA','FIA checked'),
      checking:t('正在检查 FIA…','Checking FIA…'),review:t('新文件待复核','Review needed'),
      offline:t('连接失败，沿用缓存','Offline · cached')
    }
    const time=status.checked?new Date(status.checked).toLocaleTimeString(en()?'en-GB':'zh-CN',{hour:'2-digit',minute:'2-digit'}):''
    el.innerHTML=`<span>${text[status.state]} ${time}</span>${local?keyButton('check',t('检查更新','Check now'),'RefreshCw'):external(fiaSource,t('FIA 目录','FIA index'))}`
    if(local)el.querySelector('button')!.onclick=()=>void sync(newData=>this.notify(newData))
  }
  private card(){
    const r=this.current,row=this.lines(r)[this.row]
    if(!row)return ''
    const key=component(row[2],this.team.id).part
    return `<div class="filing-card"><div>${key?`<span>${t('关联区域','Related')} · ${nameOf(key)}</span>`:''}
      ${external(sourceUrl(r,row[0]),t('FIA 原件','FIA PDF')+' · P.'+row[0])}</div>
      ${key==='ftm'?`<div class="demo-actions"><button class="soft" data-part="ftm">${icon('Focus',16)} ${t('对比 FTM 版本','Compare FTM variants')}</button></div>`:''}
      ${this.demo?`<div class="demo-actions"><button class="soft" id="demo" aria-pressed="${this.enabled}">${icon(this.enabled?'Eye':'EyeOff',16)} ${this.enabled?t('隐藏示意件','Hide add-on'):t('显示示意件','Show add-on')}</button>
        <button class="plain" id="detail">${icon('Focus',16)} ${this.enlarged?t('返回','Back'):t('放大细节','Zoom in')}</button></div>
        <small>${t('金色为示意件，形状与尺寸为推测。','Gold geometry is illustrative. Dimensions are estimated.')}</small>`:''}</div>`
  }
  render(){
    const s=this.s,r=this.current,rows=this.lines(r)
    const count=this.races.reduce((sum,x)=>sum+this.lines(x).length,0)
    const visible=this.visible
    const list=[...visible].reverse().map(x=>{
      const demo=this.lines(x).some(row=>example(this.team.id,x,row))
      return `<option value="${x.file}" ${r===x?'selected':''}>${x.date.slice(x.date.startsWith('2026-')?5:0)} · ${escape(venue(x.file,en()))} (${this.lines(x).length})${demo?' · 3D':''}</option>`
    })
    $('#overlay .heading').innerHTML=`${label(this.team)}<h2>${this.team.car}</h2>`
    $('#overlay .filing-card')?.remove()
    $('#overlay').insertAdjacentHTML('beforeend',this.card())
    $('#panel').innerHTML=`<div class="panel-inner archive${this.demo?' has-demo':''}">
      <div class="panel-title"><h2>${t('升级档案','Upgrades')}</h2>${keyButton('close',t('返回展厅','Showroom'),'X')}</div>
      <div class="archive-data"><strong>${count}</strong> ${t('项申报','entries')}<i></i><strong>${this.races.length}</strong> / ${reports.length} ${t('站有更新','rounds with filings')}</div>
      <div class="archive-switch"><div id="sync"></div>
        <button class="filter" data-do="demo-filter" aria-pressed="${this.onlyDemo}" ${this.withDemo.length?'':'disabled'}>${t('仅看 3D 分站','3D events')} · ${this.withDemo.length}</button></div>
      <div class="race-chooser">${keyButton('prevRace',t('更早一站','Earlier event'),'ChevronLeft')}
      <select id="race" aria-label="${t('切换分站','Select event')}">${list.join('')}</select>
      ${keyButton('nextRace',t('更新一站','Later event'),'ChevronRight')}</div>
      ${r.file.startsWith('2026_')?'':`<p class="note">${t('当前文件来自其他赛季，使用 2026 展车辅助定位。','A 2026 show car illustrates the region for this season.')}</p>`}
      ${rows.length&&!rows[0][4]?`<p class="note">${t('新文件按表格自动匹配，尚未人工复核。请核对 FIA 原件。','Automatic matches are awaiting review. Consult the original FIA filing.')}</p>`:''}
      <div class="filing-list">${rows.length?rows.map((row,i)=>this.button(row,i)).join(''):`<p>${t('这一站未收录该车队的部件变更。','No component changes indexed here.')} ${external(sourceUrl(r,1),'FIA PDF')}</p>`}</div>
      <p class="note">${t('定位到相关总成。车队申报仅描述拟议变化，无法确认正赛使用情况或性能收益。','The car highlights the relevant assembly. A filing alone cannot establish race use or performance gains.')}</p>
      </div>`
    this.refresh()
    $('#panel').scrollTop=0
    $('[data-do=demo-filter]').onclick=()=>{
      this.onlyDemo=!this.onlyDemo
      if(this.onlyDemo)this.pick(this.withDemo.includes(r)?r:this.withDemo.at(-1)!)
      this.render()
    }
    const at=visible.indexOf(r)
    for(const [dir,n] of [['prevRace',-1],['nextRace',1]] as const){
      const b=$<HTMLButtonElement>(`[data-do=${dir}]`)
      b.disabled=!visible[at+n]
      b.onclick=()=>this.pickRace(visible[at+n].file)
    }
    $('#race').onchange=e=>this.pickRace((e.target as HTMLSelectElement).value)
    document.querySelectorAll<HTMLButtonElement>('[data-row]').forEach(b=>b.onclick=()=>{
      const scroll=$('#panel').scrollTop
      this.select(Number(b.dataset.row));this.render()
      $('#panel').scrollTop=scroll
      $<HTMLButtonElement>(`[data-row="${this.row}"]`).focus({preventScroll:true})
    })
    if(this.demo){
      $('#demo').onclick=()=>{
        this.demo!.group.visible=this.enabled=!this.enabled
        this.render()
      }
      $('#detail').onclick=()=>{
        this.enlarged=!this.enlarged
        const d=s.desired
        if(this.enlarged){
          const {x,y,z}=this.demo!.focus
          const kind=example(this.team.id,r,rows[this.row])
          const rear=kind==='ris'||kind==='fence'
          const zoom=kind==='fence'||kind==='louvre'?4.4:kind==='post'||kind==='hoop'?6.8:5.36
          Object.assign(d,{x,y,z,zoom,elevation:kind==='fence'?-.28:kind==='louvre'?.878:rear?.16:.49,yaw:rear?1.22:-.63})
          s.rotating=false
        }else this.select(this.row)
        this.render()
      }
    }
    s.changed=true
  }
  notify(changed:boolean){
    if(this.disposed)return
    if(changed){
      this.latest();this.render()
      toast(t('新申报已同步','New filings imported'))
    }else this.refresh()
  }
  dispose(){this.disposed=true;this.demo?.dispose();this.s.illustrating=false}
}
