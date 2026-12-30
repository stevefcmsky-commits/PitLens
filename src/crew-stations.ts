import {type StopStatus,type StopCommand} from './crew-service'
import {t} from './ui'

export function stationCommand(value:string):StopCommand{
 const [op,index,stage]=value.split('/')
 if(op==='finish'||op==='release')return {op}
 return {op:'wheel',index:+index,stage:+stage}
}

export function stations(root:Element,state?:StopStatus){
 if(!state){root.innerHTML='';return}
 if(!root.firstChild){
   const names=[t('左前','FL'),t('右前','FR'),t('左后','RL'),t('右后','RR')]
   root.innerHTML=`<strong></strong>${names.map(name=>`<button data-act="station"><small>${name}</small> <b></b></button>`).join('')}
     <button data-act="station" data-value="release">${t('落车放行','Release car')}</button>
     <button data-act="station" data-value="finish">${t('自动完成','Finish automatically')}</button>`
 }
 const buttons=root.querySelectorAll('button')
 const count=state.wheels.filter(w=>w.stage===3).length
 root.querySelector('strong')!.textContent=`${state.auto?'AUTO':'PIT'}　${count} / 4　·　${state.seconds.toFixed(2)} s`
 const labels=[t('拆轮','Remove'),t('装轮','Fit'),t('锁紧','Tighten'),t('已锁','Locked')]
 state.wheels.forEach((w,i)=>{
   const el=buttons[i]
   el.disabled=state.auto||state.phase!=='work'||w.running||w.stage===3
   el.dataset.value='wheel/'+i+'/'+w.stage
   el.querySelector('b')!.textContent=labels[w.stage]+(w.running?'…':'')
   el.style.setProperty('--pct',100*(w.stage+w.progress)/3+'%')
 })
 buttons[4].disabled=count!==4||state.phase!=='work'||state.auto
 buttons[5].disabled=state.auto||state.phase==='down'
}
