import {t,keyButton} from './ui'
import {connectedRigs,rigValue,rigSettings,saveRig,validRigAxis,validRigProfile,calibratedAxis,type RigProfile,type RigAxis,type RigSource,type RigDevices} from './rig-input'

type Field='steer'|'gas'|'brake'|'down'|'up'|'boost'
type Draft={source?:RigSource,rest?:number,positive?:number,negative?:number,dead:number}
const core=['steer','gas','brake'] as const
const optional=['down','up','boost'] as const
const fields:Field[]=[...core,...optional]
const name=(field:Field)=>({
  steer:t('方向盘','Steering wheel'),gas:t('油门踏板','Throttle'),brake:t('制动踏板','Brake'),
  down:t('降挡拨片（可选）','Downshift (optional)'),up:t('升挡拨片（可选）','Upshift (optional)'),
  boost:t('能量部署（可选）','Deploy / wing (optional)')
})[field]
const sourceOf=(s:RigSource)=>JSON.stringify([s.device,s.kind,s.index])
function allSources(devices:RigDevices,field:Field){
  const sources:RigSource[]=[]
  for(const [device,p] of devices){
    if(!optional.includes(field as typeof optional[number]))for(let index=0;index<p.axes.length;index++)sources.push({device,kind:'axis',index})
    if(field!=='steer')for(let index=0;index<p.buttons.length;index++)sources.push({device,kind:'button',index})
  }
  return sources
}
export function openRigDialog(dialog:HTMLDialogElement){
  if(dialog.open)return
  const {profile}=rigSettings()
  const draft=Object.fromEntries(fields.map(f=>{
    const s=profile?.[f] as RigAxis|undefined
    return [f,s?{source:{device:s.device,kind:s.kind,index:s.index},rest:s.rest,positive:s.positive,negative:s.negative,dead:s.dead??.03}:{dead:f==='steer'?.02:.035}]
  })) as Record<Field,Draft>
  const required=(f:Field)=>core.includes(f as typeof core[number])
  const axisOf=(f:Field)=>{const d=draft[f];return d.source?{...d.source,rest:d.rest!,positive:d.positive!,negative:d.negative,dead:d.dead}:undefined}
  const valueOf=():RigProfile|undefined=>{
    const steer=axisOf('steer'),gas=axisOf('gas'),brake=axisOf('brake')
    if(!steer||!gas||!brake)return
    const p={enabled:true,steer,gas,brake,down:draft.down.source,up:draft.up.source,boost:draft.boost.source}
    if(validRigProfile(p))return p
  }
  const row=(f:Field)=>`<fieldset class="rig-row" data-rig-field="${f}"><legend>${name(f)}</legend>
    <div class="rig-source"><select aria-label="${name(f)} ${t('输入通道','input channel')}"></select><button type="button" class="soft" data-rig-learn>${t('自动识别','Detect')}</button></div>
    ${required(f)?`<div class="rig-captures">${(f==='steer'?['rest','negative','positive']:['rest','positive']).map(k=>`<button type="button" class="soft" data-rig-capture="${k}">${k==='rest'?(f==='steer'?t('回中','Center'):t('松开','Released')):k==='negative'?t('最左','Full left'):f==='steer'?t('最右','Full right'):t('踩到底','Fully press')}</button>`).join('')}</div>
      <div class="rig-live"><meter min="${f==='steer'?-1:0}" max="1" value="0"></meter><output>—</output>
      <label>${t('死区','Deadzone')} <input type="number" data-rig-dead min="0" max="25" step="1" value="${Math.round(draft[f].dead*100)}">%</label></div>`:'<output class="rig-optional-live"></output>'}
    </fieldset>`
  dialog.innerHTML=`<div class="modal rig-modal">
    <div class="panel-title"><h2>${t('赛车模拟器','Sim racing rig')}</h2>${keyButton('dismiss',t('关闭','Close'),'X')}</div>
    <p class="rig-intro">${t('通过浏览器连接方向盘、独立踏板和拨片。校准仅保存在此浏览器，适用于试车台和驾驶挑战。','Connect a steering wheel, separate pedals and paddles through the browser. Calibration stays in this browser and is shared by the test rig and driving challenges.')}</p>
    <section class="rig-devices"><h3>${t('已识别设备','Detected devices')} <output data-rig-device-count></output></h3><ul data-rig-devices></ul><p data-rig-notice></p></section>
    <p class="rig-help">${t('先松开踏板并回中方向盘，点「自动识别」后只移动对应部件；再在回中/松开与极限位置分别点击记录。也可从通道列表手动选择。','Center the wheel and release the pedals. Choose Detect, then move only that control. Record each neutral and full-travel position. You can also select a channel manually.')}</p>
    <div class="rig-fields">${core.map(row).join('')}<details class="rig-extra" ${optional.some(f=>draft[f].source)?'open':''}><summary>${t('拨片与能量部署','Paddles and deployment')}</summary>${optional.map(row).join('')}</details></div>
    <p class="rig-status" role="status" data-rig-status></p>
    <p class="rig-note">${t('接入前请安装设备厂商驱动（如需要），在浏览器前台移动或按一下设备。能否识别取决于设备、驱动和浏览器；本功能未实现力反馈或 H 挡位模式。无设备时继续使用键盘、触屏或普通手柄。','Install the vendor driver if needed and move or press a control with the browser in the foreground. Recognition depends on hardware, driver and browser. Force feedback and H-pattern gears are not implemented. Keyboard, touch and standard gamepads remain available.')}</p>
    <div class="rig-footer"><button type="button" data-rig-disable class="soft">${t('使用键盘 / 普通手柄','Keyboard / standard pad')}</button><button type="button" class="primary" data-rig-save disabled>${t('保存并启用','Save & enable')}</button></div>
    </div>`
  const modal=dialog.querySelector<HTMLElement>('.rig-modal')!
  const get=(f:Field)=>modal.querySelector<HTMLElement>('[data-rig-field='+f+']')!
  const status=modal.querySelector<HTMLElement>('[data-rig-status]')!
  const save=modal.querySelector<HTMLButtonElement>('[data-rig-save]')!
  let devices=connectedRigs(),signature='',request=0,message='',learn:{field:Field,base:Map<string,number>,start:number}|undefined
  const setMessage=(s:string)=>{message=s;status.textContent=s}
  const cancel=()=>{learn=undefined}
  function fill(){
    const list=modal.querySelector<HTMLElement>('[data-rig-devices]')!
    list.replaceChildren()
    let n=0
    const labels=new Map<string,string>()
    for(const [id,p] of devices){
      const label=(++n)+' · '+(p.id||t('控制器','Controller'))
      labels.set(id,label)
      const li=document.createElement('li'),text=document.createElement('span'),meta=document.createElement('small')
      text.textContent=label;meta.textContent=p.axes.length+' '+t('轴','axes')+' / '+p.buttons.length+' '+t('按键','buttons')
      li.append(text,meta);list.append(li)
    }
    modal.querySelector<HTMLOutputElement>('[data-rig-device-count]')!.value=String(n)
    modal.querySelector<HTMLElement>('[data-rig-notice]')!.textContent=n?t('设备已被浏览器识别。可跨设备绑定方向盘和独立踏板。','Browser-recognized devices can be mixed across wheel and separate pedals.'):t('暂无可读取设备。连接 USB 外设并在此页面移动方向盘或踩踏板。','No device available. Connect USB hardware and move a wheel or pedal on this page.')
    for(const f of fields){
      const select=get(f).querySelector('select')!,current=draft[f].source
      select.replaceChildren(new Option(t('未绑定','Not bound'),''))
      for(const source of allSources(devices,f)){
        const label=labels.get(source.device)?.split(' · ')[0]+' · '+(source.kind==='axis'?t('轴','Axis'):t('按键','Button'))+' '+source.index
        select.add(new Option(label,sourceOf(source)))
      }
      if(current){
        const value=sourceOf(current)
        if(!Array.from(select.options).some(o=>o.value===value))select.add(new Option(t('先前绑定 · 设备未连接','Previous binding · unavailable'),value))
        select.value=value
      }
    }
  }
  function assign(field:Field,source?:RigSource){
    const old=draft[field]
    draft[field]={source,dead:old.dead}
    get(field).querySelector('select')!.value=source?sourceOf(source):''
    cancel();setMessage(source?required(field)?t('已选输入。请记录当前位置和全行程。','Input selected. Record neutral and full travel.'):t('按键已绑定。','Button bound.'):'')
  }
  modal.addEventListener('change',e=>{
    const el=e.target as HTMLInputElement|HTMLSelectElement,container=el.closest<HTMLElement>('[data-rig-field]')
    if(!container)return
    const f=container.dataset.rigField as Field
    if(el.matches('select'))assign(f,allSources(devices,f).find(s=>sourceOf(s)===el.value))
    if(el.matches('[data-rig-dead]')){
      const n=Number(el.value)
      draft[f].dead=Math.max(0,Math.min(25,Number.isFinite(n)?n:3))/100
      el.value=String(Math.round(draft[f].dead*100))
    }
  })
  modal.addEventListener('click',e=>{
    const b=(e.target as Element).closest<HTMLButtonElement>('button')
    if(!b)return
    if(b.matches('[data-rig-save]')){
      const p=valueOf()
      if(p&&core.every(f=>rigValue(devices,p[f])!==undefined)&&saveRig(p))dialog.close()
      return
    }
    if(b.matches('[data-rig-disable]')){const {profile}=rigSettings();if(profile)saveRig({...profile,enabled:false});dialog.close();return}
    const f=b.closest<HTMLElement>('[data-rig-field]')?.dataset.rigField as Field|undefined
    if(!f)return
    if(b.matches('[data-rig-learn]')){
      const sources=allSources(devices,f)
      if(!sources.length){setMessage(t('未找到输入通道，请先连接设备。','No input channels. Connect a device first.'));return}
      learn={field:f,base:new Map(sources.map(s=>[sourceOf(s),rigValue(devices,s)??0])),start:performance.now()}
      setMessage(t('现在仅移动：','Move only: ')+name(f))
      return
    }
    const capture=b.dataset.rigCapture as 'rest'|'negative'|'positive'|undefined
    if(capture&&draft[f].source){
      const n=rigValue(devices,draft[f].source!)
      if(n!==undefined){cancel();draft[f][capture]=n;setMessage(t('已记录：','Recorded: ')+name(f)+' · '+n.toFixed(2))}
    }
  })
  function frame(){
    if(!dialog.open)return
    devices=connectedRigs()
    const next=JSON.stringify([...devices].map(([id,p])=>[id,p.index]))
    if(next!==signature){signature=next;fill();cancel()}
    if(learn){
      const {field,base,start}=learn
      const movement=allSources(devices,field).map(s=>({s,delta:Math.abs((rigValue(devices,s)??0)-(base.get(sourceOf(s))??0))})).sort((a,b)=>b.delta-a.delta)
      if(performance.now()-start>10000){cancel();setMessage(t('识别超时，重试或手动选择通道。','Detection timed out. Retry or select a channel.'))}
      else if(movement[0]?.delta>.32)assign(field,movement[0].s)
    }
    for(const f of fields){
      const r=get(f),d=draft[f],n=d.source?rigValue(devices,d.source):undefined
      const axis=axisOf(f),valid=validRigAxis(axis,f==='steer')
      const out=r.querySelector<HTMLOutputElement>('output')!
      if(required(f)){
        const meter=r.querySelector('meter')!
        const v=n!==undefined&&valid?calibratedAxis(n,axis!,f==='steer'):0
        meter.value=v
        out.value=n===undefined?'—':valid?Math.round(v*100)+'%':t('原始值 ','Raw ')+n.toFixed(2)
        for(const b of r.querySelectorAll<HTMLButtonElement>('[data-rig-capture]')){
          const k=b.dataset.rigCapture as 'rest'|'negative'|'positive'
          b.disabled=n===undefined
          b.dataset.recorded=String(d[k]!==undefined)
          b.title=d[k]===undefined?'':d[k]!.toFixed(2)
        }
      }else out.value=n===undefined?'—':n>.5?t('按下','Pressed'):t('松开','Released')
    }
    const p=valueOf()
    save.disabled=!p||!core.every(f=>rigValue(devices,p[f])!==undefined)
    const hint=save.disabled?t('请完成三项校准，避免重复或无效行程。','Complete all three calibrations with valid, non-conflicting ranges.'):t('校准有效。保存后回中并松开所有踏板，即可驾驶。','Calibration valid. Center the wheel and release both pedals after saving to arm the rig.')
    const text=message?message+' · '+hint:hint; if(status.textContent!==text)status.textContent=text
    request=requestAnimationFrame(frame)
  }
  dialog.addEventListener('close',()=>cancelAnimationFrame(request),{once:true})
  dialog.showModal();dialog.scrollTop=0;frame()
}