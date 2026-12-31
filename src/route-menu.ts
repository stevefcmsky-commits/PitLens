import {circuit,circuitFit,profiles,sector,sectorSize,type Profile,type Route} from './course'
import {t} from './ui'

const seed=()=>10000+Math.floor(Math.random()*90000)
let active:Route={seed:seed(),profile:'circuit'}
const name=(p:Profile)=>p==='circuit'?t('环道','GP'):p==='mixed'?t('综合','Mixed'):p==='technical'?t('多弯','Technical'):p==='fast'?t('高速','Fast'):p==='sprint'?t('长直道','Sprint'):t('练习场','Grid')
export const currentRoute=()=>active
export const selectRoute=(route:Route)=>{active=route}
let range=0
export const autoRange=()=>!range
export const mapRange=(kmh:number)=>range||300+Math.min(240,.9*kmh)

export function routeMenu(onPick:(route:Route,recover:boolean)=>void){
  const dialog=document.createElement('dialog')
  dialog.className='route-menu'
  dialog.innerHTML=`<form method="dialog">
    <header><small>PITLENS　/　FREE DRIVE</small><button type="button" aria-label="${t('关闭','Close')}" value="cancel" formnovalidate>×</button></header>
    <h2>${t('更换赛道','Choose a course')}</h2>
    <div class="route-options">${profiles.map(p=>`<button type="button" data-route="${p}">${name(p)}</button>`).join('')}</div>
    <canvas width="960" height="240"></canvas>
    <div class="route-id"><label>${t('路线编号','Route ID')}<input name="route" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9]{5}" required maxlength="5" value="${active.seed}"></label>
    <button type="button" data-shuffle>↻　${t('随机生成','Shuffle')}</button></div>
    <div class="map-range"><span>${t('小地图前瞻','Map range')}</span>
      <button type="button" data-range="0">${t('随速','Auto')}</button>
      <button type="button" data-range="300">300 m</button>
      <button type="button" data-range="1000">1 km</button>
    </div>
    <p></p>
    <footer><button value="recover" formnovalidate>${t('救援回赛道','Recover')}</button><button value="apply">${t('从起点出发','Start at grid')}　→</button></footer></form>`
  document.body.append(dialog)
  let profile=active.profile
  const canvas=dialog.querySelector('canvas')!,ctx=canvas.getContext('2d')!
  const id=dialog.querySelector('input')!
  const shuffle=dialog.querySelector<HTMLButtonElement>('[data-shuffle]')!
  const draw=()=>{
    const pad=profile==='pad'
    id.disabled=shuffle.disabled=pad
    for(const button of dialog.querySelectorAll('button[data-route]'))button.setAttribute('aria-pressed',String(button.getAttribute('data-route')===profile))
    const loop=profile==='circuit'&&id.validity.valid?circuit(+id.value):undefined
    const fit=loop?circuitFit(loop,850,194):undefined
    dialog.querySelector('p')!.textContent=loop?(loop.at(-1)!.at/1000).toFixed(2)+t(' 公里闭环 · 顺序通过三个计时段，驶出缓冲区本圈无效。其他路线可无限延伸。',' km circuit · Complete three sectors in order. Leaving the runoff invalidates the lap. Other layouts are endless.'):pad?t('自由练习和绕圆。选择其他模式可进入无限赛道。','A skid pad and grid for open practice.'):profile==='sprint'?t('起步至少 960 米直道，随后进入连续弯。白点每隔 100 米。','At least 960 m of straight before the bends. Map dots are 100 m apart.'):t('预览前 1.92 公里。赛道会持续延伸，相同模式和编号可以复跑。','First 1.92 km shown. The road keeps extending. Replay with this mode and ID.')
    ctx.clearRect(0,0,960,240)
    ctx.strokeStyle='#213040';ctx.lineWidth=1
    ctx.beginPath()
    for(let i=0;i<960;i+=32){ctx.moveTo(i,0);ctx.lineTo(i,240)}
    for(let i=0;i<240;i+=32){ctx.moveTo(0,i);ctx.lineTo(960,i)}
    ctx.stroke()
    ctx.beginPath()
    if(pad){
      for(let i=0;i<=5;i++){
        ctx.moveTo(i*192,24);ctx.lineTo(i*192,216)
        ctx.moveTo(i*192+154,120);ctx.arc(i*192+96,120,58,0,2*Math.PI)
      }
      for(const y of [24,216]){ctx.moveTo(0,y);ctx.lineTo(960,y)}
    }else if(loop&&fit){
      for(const p of loop)ctx.lineTo(480+(fit.x-p.x)*fit.k,120+(fit.z-p.z)*fit.k)
    }else if(id.validity.valid){
      for(let i=0;i<4;i++)for(const p of sector({profile,seed:+id.value},i))
        ctx.lineTo(28-p.x*904/(4*sectorSize),120-p.z*.47)
    }
    ctx.strokeStyle='#7297aa';ctx.lineWidth=12;ctx.stroke()
    ctx.strokeStyle='#d8f9ff';ctx.lineWidth=4;ctx.stroke()
    if(!pad&&id.validity.valid){
      ctx.fillStyle='#ff394a';ctx.beginPath();ctx.arc(fit?480+fit.x*fit.k:28,fit?120+fit.z*fit.k:120,11,0,Math.PI*2);ctx.fill()
    }
  }
  for(const b of dialog.querySelectorAll<HTMLButtonElement>('[data-route]'))b.onclick=()=>{profile=b.dataset.route as Profile;draw()}
  id.oninput=draw
  const options=dialog.querySelectorAll<HTMLButtonElement>('[data-range]')
  const syncRange=()=>options.forEach(btn=>btn.setAttribute('aria-pressed',String(range===Number(btn.dataset.range))))
  syncRange()
  for(const btn of options)btn.onclick=()=>{
    range=Number(btn.dataset.range)
    syncRange()
    if(profile===active.profile&&+id.value===active.seed)dialog.close()
  }
  shuffle.onclick=()=>{id.value=String(seed());draw()}
  dialog.querySelector<HTMLButtonElement>('[value=cancel]')!.onclick=()=>dialog.close()
  dialog.querySelector('form')!.onsubmit=e=>{
    const action=(e.submitter as HTMLButtonElement|null)?.value
    if(action!=='recover')active={profile,seed:profile==='pad'?active.seed:+id.value}
    onPick(active,action==='recover')
  }
  dialog.onclose=()=>dialog.remove()
  draw()
  dialog.showModal()
  return dialog
}
