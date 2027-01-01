import {icon,level,range,t} from './ui'

export class Seat {
  private root=document.createElement('details')
  private key:string
  forward=0
  height=0
  field=0
  monitor=true
  constructor(team:string,changed:()=>void){
    this.key='pitlens-seat-'+team
    const el=this.root
    el.className='seat-trim'
    el.innerHTML=`<summary>${icon('Focus',16)} ${t('视角','View')}</summary><section>
      ${range('seat-forward',t('前移','Forward'),-75,45,0,' mm',5)}
      ${range('seat-height',t('升高','Height'),-30,25,0,' mm',5)}
      ${range('seat-field',t('视野','Field of view'),-6,16,0,'°')}
      <button type="button">${t('恢复默认','Reset camera')}</button>
      <button type="button" data-mirrors aria-pressed="true">${t('放大后视镜','Mirror display')} ${icon('Check',15)}</button></section>`
    const monitor=el.querySelector<HTMLButtonElement>('[data-mirrors]')!
    const sync=()=>{
      monitor.setAttribute('aria-pressed',String(this.monitor))
      monitor.querySelector('svg')!.style.visibility=this.monitor?'visible':'hidden'
    }
    try{this.monitor=localStorage.getItem('pitlens-mirrors')!=='off'}catch{}
    sync()
    monitor.onclick=()=>{
      this.monitor=!this.monitor
      sync();changed()
      try{localStorage.setItem('pitlens-mirrors',this.monitor?'on':'off')}catch{}
    }
    const inputs=[...el.querySelectorAll('input')]
    try{
      const values=JSON.parse(localStorage.getItem(this.key)??'[]')
      inputs.forEach((input,i)=>{if(Number.isFinite(values?.[i]))input.value=String(values[i])})
    }catch{/* Storage may be disabled. */}
    const update=()=>{
      inputs.forEach((input,i)=>level(input,i===2?'°':' mm'))
      ;[this.forward,this.height,this.field]=inputs.map(input=>input.valueAsNumber)
      changed()
    }
    const save=()=>{
      try{localStorage.setItem(this.key,JSON.stringify([this.forward,this.height,this.field]))}catch{}
    }
    el.oninput=update
    el.onchange=save
    el.onkeydown=e=>{
      if(e.key==='Escape'){el.open=false;e.preventDefault()}
      if(e.key==='Escape'||e.key.startsWith('Arrow')||e.key===' ')e.stopPropagation()
    }
    el.querySelector('button')!.onclick=()=>{
      for(const input of inputs)input.value='0'
      update();save()
    }
    document.getElementById('stage')!.append(el)
    update()
  }
  dispose(){this.root.remove()}
}
