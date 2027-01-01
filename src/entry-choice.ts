import {teams,seasonNumbers,type Team} from './teams'
import {sampleLap,teammate} from './telemetry'
import {t,icon} from './ui'

const key='pitlens-garage-v1'

export function lastCar(){
  try{
    const entry=JSON.parse(localStorage.getItem(key)??'null')
    const team=teams.find(c=>c.id===entry?.team)
    if(team&&seasonNumbers[team.id].includes(entry.number))return {team,number:entry.number as number}
  }catch{/* Private sessions may disable storage. */}
  return {team:teams[0],number:44}
}

export function rememberCar(team:Team){
  const number=sampleLap(team).number
  if(!seasonNumbers[team.id].includes(number))return
  try{localStorage.setItem(key,JSON.stringify({team:team.id,number}))}catch{}
  // Only an explicit change in the garage supersedes the incoming share link.
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
}

export type PickCar=(next:Team,no:number,signal:AbortSignal)=>Promise<void>

export function picker(team:Team,lifetime:AbortSignal,pick:PickCar){
  const dialog=document.createElement('dialog')
  dialog.id='starting-grid'
  dialog.setAttribute('aria-labelledby','grid-heading')
  const current=sampleLap(team)
  dialog.innerHTML=`<header><h2 id="grid-heading">${t('选择赛车','Choose your car')}</h2>
    <button aria-label="${t('关闭','Close')}" data-dismiss data-glass>${icon('X',20)}</button></header>
    <div class="lineup">${teams.map(c=>{
      const pair=[sampleLap(c),teammate(c)]
      return `<div style="--stripe:${c.accent}"><span>${t(c.zh,c.name)}<small>${c.car}</small></span>
        ${seasonNumbers[c.id].map(no=>{
          const lap=pair.find(d=>d.number===no)!
          return `<button data-entry="${c.id}" data-no="${no}" aria-pressed="${lap===current}" aria-label="${c.name} ${no} ${lap.driver}">
            <b>${no}</b><span>${lap.driver}</span>${lap===current?icon('Check',15):''}</button>`
        }).join('')}</div>`
    }).join('')}</div>
    <footer role="status">${t('下次用这辆车入场。展厅里换车也会记住。','Your last showroom selection will be used on this browser.')}</footer>`
  const status=dialog.querySelector('footer')!,hint=status.textContent
  let pending:AbortController|undefined
  const clear=()=>{
    pending=undefined
    dialog.querySelector('[aria-busy]')?.removeAttribute('aria-busy')
    status.textContent=hint
  }
  const cancel=()=>{pending?.abort();clear()}
  lifetime.addEventListener('abort',()=>{cancel();dialog.remove()},{once:true})
  dialog.oncancel=cancel
  dialog.onclick=async e=>{
    e.stopPropagation()
    const button=(e.target as HTMLElement).closest('button')
    if((!button&&e.target!==dialog)||button?.hasAttribute('aria-busy'))return
    cancel()
    const next=teams.find(c=>c.id===button?.dataset.entry)
    if(!next||!button){dialog.close();return}
    const no=Number(button.dataset.no)
    const request=pending=new AbortController()
    button.setAttribute('aria-busy','true')
    status.textContent=t(`正在加载 ${next.car} · ${no} 号`,`Loading ${next.car} · #${no}`)
    try{
      await pick(next,no,request.signal)
      if(request.signal.aborted)return
      const old=dialog.querySelector('[aria-pressed=true]')!
      old.setAttribute('aria-pressed','false')
      button.setAttribute('aria-pressed','true')
      button.append(old.querySelector('svg')!)
      clear()
      dialog.close()
    }catch(error){
      if(request.signal.aborted)return
      clear()
      console.warn('Opening car unavailable',next.id,error)
      status.textContent=t(`${next.car} 加载失败，点车手重试或改选其他车。`,`${next.car} could not load. Tap to retry or choose another car.`)
    }
  }
  return dialog
}
