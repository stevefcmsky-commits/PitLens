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

export function picker(team:Team,pick:(next:Team,no:number)=>void){
  const dialog=document.createElement('dialog')
  dialog.id='starting-grid'
  dialog.setAttribute('aria-labelledby','grid-heading')
  const current=sampleLap(team)
  dialog.innerHTML=`<header><h2 id="grid-heading">${t('选择赛车','Choose your car')}</h2>
    <button aria-label="${t('关闭','Close')}" data-dismiss>${icon('X',20)}</button></header>
    <div class="lineup">${teams.map(c=>{
      const pair=[sampleLap(c),teammate(c)]
      return `<div style="--stripe:${c.accent}"><span>${t(c.zh,c.name)}<small>${c.car}</small></span>
        ${seasonNumbers[c.id].map(no=>{
          const lap=pair.find(d=>d.number===no)!
          return `<button data-entry="${c.id}" data-no="${no}" aria-pressed="${lap===current}" aria-label="${c.name} ${no} ${lap.driver}">
            <b>${no}</b><span>${lap.driver}</span>${lap===current?icon('Check',15):''}</button>`
        }).join('')}</div>`
    }).join('')}</div>
    <footer>${t('下次用这辆车入场。展厅里换车也会记住。','Your last showroom selection will be used on this browser.')}</footer>`
  dialog.onclick=e=>{
    e.stopPropagation()
    const button=(e.target as HTMLElement).closest('button')
    if(!button&&e.target!==dialog)return
    dialog.close()
    const next=teams.find(c=>c.id===button?.dataset.entry)
    if(next)pick(next,Number(button?.dataset.no))
  }
  return dialog
}
