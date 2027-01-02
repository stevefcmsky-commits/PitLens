import * as T from 'three'
import {lock,gearLabel,pitSpeedLimit,type Bench} from './bench'
import type {Studio} from './studio'
import {icon,t} from './ui'
import {wheelControls,type WheelControl} from './wheel-controls'
import {missions,WheelTraining,type WheelMission} from './wheel-training'

// The function map is illustrative. Use each model's own LCD, hub and rim
// positions. A paddle sits behind the grip; the screen is on its own layer.
function stations(){
  return [
    {name:t('换挡灯','Shift lights'),id:'SHIFT LIGHTS',angle:-90,
      text:t('按住油门，灯带随转速逐格亮起。切到手动换挡，在灯带变蓝时升挡，观察转速回落。','Hold the throttle to light the strip. Switch to manual and upshift as the lights turn blue. Watch the revs drop.')},
    {name:t('换挡拨片','Paddles'),id:'PADDLES',angle:-20,
      text:t('右拨片升挡，左拨片降挡。拨动后切换为手动。如果降挡会让发动机超转，变速箱会拒绝这次操作。','Right shifts up, left shifts down. Using a paddle selects manual mode. A downshift that would over-rev the engine is rejected.')},
    {name:t('制动分配','Brake balance'),id:'BRAKE BALANCE',angle:148,
      text:t('把更多制动力分给前轮，重刹时车尾更稳，前轮也更容易抱死。试着后移一点，再用相同速度刹车。','More front bias steadies the rear but makes front lock-up more likely. Shift the balance back a little and brake from the same speed.')},
    {name:t('仪表屏','Display'),id:'DISPLAY',angle:-48,
      text:t('中央是挡位，两侧显示车速和转速。切换翼面，右下角会在直道 STR 和弯道 COR 之间切换。下方红绿条是刹车和油门。','Gear sits between speed and rpm. Switch the wings and watch STR or COR change at the bottom right. The red and green bars show brake and throttle.')},
    {name:t('转向握把','Steering'),id:'STEERING',angle:-163,
      text:t('拖动握把，松手回正。低速时从中位向任一侧可转半圈，左右打满合计一圈。高速会降低键盘和摇杆的转向幅度。','Drag the rim and release to centre. At low speed the simulated wheel turns half a turn each way. Keys and sticks get gentler at speed.')}
  ]
}


const missionCopy:Record<WheelMission,()=>{title:string,goal:string,tag:string}>={
  pit:()=>({title:t('进站限速','Pit lane'),goal:t('开启限速器，按住 W 油门。将车速稳定在 74–80 km/h 至少 0.9 秒。','Arm the limiter and hold W. Sustain 74–80 km/h for 0.9 seconds.'),tag:'01 / PIT LIMIT'}),
  shift:()=>({title:t('手动升挡','Shift timing'),goal:t('切换手动，按住 W。9000 RPM 以上拉右侧升挡拨片，让转速下降。','Switch to manual, hold W and pull the right paddle above 9,000 rpm.'),tag:'02 / SHIFT WINDOW'}),
  brake:()=>({title:t('制动与锁死','Brake test'),goal:t('前轴制动平衡设为 57.5%。加速到 100 km/h 后按住 S 制动，以停车距离和锁死时长评估。','Set 57.5% front bias. Accelerate to 100 km/h, then brake with S. Measure stopping distance and lock time.'),tag:'03 / BRAKE LOAD'}),
  energy:()=>({title:t('能量释放','Deployment'),goal:t('开启增强释放，按住 W。实际电功率超过 100 kW 持续 0.7 秒，同时消耗电池能量。','Enable deployment and hold W. Sustain more than 100 kW for 0.7 seconds while using battery energy.'),tag:'04 / ERS'})
}
const phases:Record<string,[string,string]>={
 ready:['点击开始，从静止重新测试。','Start a fresh run.'],arm:['先开启进站限速器。','Arm the pit limiter.'],accelerate:['按住 W 加速，观察仪表。','Hold W and watch the LCD.'],
 slow:['先制动回到限速范围。','Brake back to the permitted speed.'],hold:['继续保持。','Maintain the target.'],manual:['切换为手动换挡。','Select manual shifting.'],
 shift:['现在升挡！','Upshift now.'],bias:['把前轴平衡调为 57.5%。','Set 57.5% front brake bias.'],brake:['松开油门，按 S 制动。','Release throttle and brake with S.'],
 stopping:['测量制动距离及锁死。','Measuring distance and wheel lock.'],passed:['通过 · 基于实际仿真状态','Passed · measured simulation'],retry:['未通过，可重新测试。','Retry the run.'],timeout:['超时，请重试。','Timed out. Try again.'],running:['开始操作。','Begin the task.'],boost:['开启增强释放请求。','Enable deployment.']
}

type Action='up'|'down'|'auto'|'forward'|'back'|'reset'|'wing'|'assist'|'exit'
export class WheelGuide{
  private root=document.createElement('section')
  private pages=stations()
  private info:HTMLElement
  private value!:HTMLElement
  private sub!:HTMLElement
  private hint!:HTMLElement
  private index=2
  private msgUntil=0
  private hub=new T.Vector3()
  private size=0
  private cx=0
  private cy=0
  private compact=false
  private pulse?:Animation

  private training=new WheelTraining()
  private trainingActive=true
  private trainClock=0
  private trainFeedback=''
  private chosen=-1
  private controls:WheelControl[]=[]
  private controlButtons:HTMLButtonElement[]=[]
  private positions:number[]=[]
  private picker!:HTMLSelectElement
  private changeControl(i:number,step=1){
    const c=this.controls[i]
    if(!c)return
    if(c.kind==='up'||c.kind==='down')this.act(c.kind)
    else if(c.kind==='biasPlus'||c.kind==='biasMinus'||c.kind==='biasDial')this.act(step<0||c.kind==='biasMinus'?'back':'forward')
    else if(c.kind==='wing')this.act('wing')
    else if(c.kind==='neutral')this.b.neutral()
    else if(c.kind==='pit')this.b.pitLimiter=!this.b.pitLimiter
    else if(c.kind==='boost')this.b.boost=!this.b.boost
    else if(c.kind==='display')this.b.displayPage=(this.b.displayPage+step+3)%3
    else if(c.kind==='toggle')this.positions[i]=1-this.positions[i]
    else if(c.kind==='dial')this.positions[i]=(this.positions[i]+step+12)%12
    else if(c.kind==='press')this.positions[i]++
    const el=this.controlButtons[i]
    if(el&&!this.reduce.matches)el.animate([{backgroundColor:'#e4f5ff70'},{backgroundColor:'transparent'}],{duration:230,easing:'ease-out'})
    this.update()
    this.s.changed=true
  }

  private controlPurpose(c:WheelControl){
    const label=c.label.toUpperCase()
    if(/STRAT|ENGINE|HPP|^PU$/.test(label))return t('动力单元策略通常影响动力输出、能量管理及保护逻辑。具体策略档位未公开；以下仅为可调的教学选择。','Power-unit strategies influence deployment, energy management and protection. Exact team detents are unavailable; this is an adjustable teaching state.')
    if(/DIF|ENTRY|^EXIT$|^MID$/.test(label))return t('差速器类调节通常影响内外后轮之间的扭矩分配及入弯、弯中、出弯平衡。这里不推断车队具体档位。','Differential-related adjustments can affect rear-wheel torque distribution and corner balance. Exact mappings are not assumed.')
    if(/TYRE|FUEL/.test(label))return t('车手可向控制系统选择轮胎或燃油相关设置。这里独立演示选择状态，不以未知标定更改轮胎或燃油模型。','Tyre and fuel-related selections can inform control systems. These teaching detents do not change tyres or fuel through unknown mappings.')
    if(/^RAD$|RADIO/.test(label))return t('无线电按键用于向车队发起通讯。这里展示按键输入，不播放伪造的车手通话。','Radio controls request team communications. This demonstrates the input without fabricated driver recordings.')
    if(/^BW$/.test(label))return t('制动加热控制在部分车队用于改变制动力分配帮助轮胎及刹车升温；此处不猜测真实标定。','Brake-warming controls on some cars alter braking distribution to build temperature. No proprietary calibration is assumed.')
    if(/PADDLE/.test(label))return t('方向盘后部的其他拨片可能控制离合器或辅助功能，具体布局因车队而异。这里可测试实际输入状态。','Additional rear paddles may control clutch or auxiliary operations; layouts differ. This is an input-state demonstration.')
    return ''
  }

  private showControl(i:number,activate=false){
    this.trainingActive=false
    const c=this.controls[i];if(!c)return
    this.chosen=i
    this.picker.value=String(i)
    this.controlButtons.forEach((el,j)=>el.dataset.selected=String(j===i))
    const shift=c.kind==='up'||c.kind==='down'
    const bias=c.kind==='biasPlus'||c.kind==='biasMinus'||c.kind==='biasDial'
    const live=shift||bias||c.kind==='wing'||c.kind==='neutral'||c.kind==='pit'||c.kind==='boost'||c.kind==='display'
    let name=c.label
    if(shift)name=t(c.kind==='up'?'升挡拨片':'降挡拨片',c.label)
    let desc=shift?t('此拨片直接驱动试车台变速箱，自动切换为手动；超转降挡会被保护逻辑拒绝。','This paddle operates the test-stand gearbox in manual mode. Over-rev downshifts are rejected.'):
      bias?t('此控件直接调整试车台前轴制动力比例，可观察车轮锁止与制动稳定性的变化。','This control changes the test-stand front brake bias. Observe wheel lock and braking stability.'):
      c.kind==='neutral'?t('低速停车时切至空挡；动力与车轮断开，可踩油门听发动机自由升转。再次按下或拉升挡拨片恢复一挡。','At parking speed, select neutral to disconnect drive and free-rev. Press again or pull the upshift paddle to return to first.'):
      c.kind==='pit'?t('教学模拟的进站限速目标为 80 km/h；启用后在接近目标时削减动力，已超速仍需主动制动。','The illustrative pit limit is 80 km/h. Engine demand tapers near the target; brake manually if already above it.'):
      c.kind==='boost'?t('教学能量释放模式：有电量时提高试车台电机功率需求，观察电池电量与实际电功率。不是车队专有标定。','Illustrative deployment mode: requests more electric power while charge is available. Observe energy and actual power; not team ECU calibration.'):
      c.kind==='display'?t('切换方向盘屏幕的车速转速、能量和制动数据页面。','Cycle the physical LCD between speed/revs, energy and brake data.'):
      c.kind==='wing'?t('切换试车台直道与弯道翼面模式。','Switch the test stand between straight and corner wing modes.'):
      c.kind==='dial'?t('旋钮可逐档调整。真实车队的挡位映射未公开，此处是独立教学状态，不改变赛车动力参数。','Change this selector by one detent at a time. Team mappings are not public; this teaching state does not modify vehicle physics.'):
      c.kind==='toggle'?t('模拟按键的请求状态；不假设真实车队控制映射，不改变赛车动力参数。','Toggle the illustrative request state. It does not assume team software or modify vehicle physics.'):
      t('按下实体按键可获得即时反馈。此功能仅展示输入状态，真实车队指令映射未公开。','Press the physical button for immediate input feedback. Team command mapping is not public.')
    if(!live)desc=this.controlPurpose(c)||desc
    const stepButton=(k:string,label:string)=>'<button data-wheel-step="'+k+'">'+label+'</button>'
    let actions=stepButton('1',shift?t('操作拨片','Pull paddle'):bias?(c.kind==='biasMinus'?'− 0.5%':'+ 0.5%'):(c.kind==='dial'||c.kind==='display')?t('下一档','Next detent'):(c.kind==='toggle'||c.kind==='pit'||c.kind==='neutral'||c.kind==='boost')?t('切换','Toggle'):t('按下','Press'))
    if(c.kind==='dial'||c.kind==='biasDial'||c.kind==='display')actions+=stepButton('-1',(c.kind==='dial'||c.kind==='display')?t('上一档','Previous detent'):'− 0.5%')
    if(!live)actions+=stepButton('0',t('复位','Reset'))
    const n=this.controls.length
    this.info.innerHTML='<div class="wg-sheet"><small class="wg-id">'+String(i+1).padStart(2,'0')+' / '+n+' · '+(live?t('实际模拟','LIVE SIMULATION'):t('教学示意','ILLUSTRATIVE'))+'</small><h2 aria-live="polite">'+name+'</h2><p>'+desc+'</p><div class="wg-reading"><b></b><span></span></div><div class="wg-actions">'+actions+'</div><div class="wg-status"><span role="status"></span></div></div><div class="wg-nav"><button data-wheel-nav="'+((i+n-1)%n)+'">'+icon('ChevronLeft',16)+t('上一个','Previous')+'</button><button data-wheel-nav="'+((i+1)%n)+'">'+t('下一个','Next')+icon('ChevronRight',16)+'</button></div>'
    this.value=this.info.querySelector('.wg-reading b')!
    this.sub=this.info.querySelector('.wg-reading span')!
    this.hint=this.info.querySelector('.wg-status span')!
    if(activate)this.changeControl(i)
    else this.update()
    this.s.changed=true
  }
  private updateControl(){
    const c=this.controls[this.chosen],b=this.b,n=this.positions[this.chosen]
    if(!c)return
    const write=(el:Element,str:string)=>{if(el.textContent!==str)el.textContent=str}
    let value='',unit='',hint=''
    if(c.kind==='up'||c.kind==='down'){value=gearLabel(b.gear);unit=t('挡位','GEAR');hint=Math.round(b.rpm)+' RPM  ·  '+(b.auto?t('自动','Auto'):t('手动','Manual'))}
    else if(c.kind==='biasPlus'||c.kind==='biasMinus'||c.kind==='biasDial'){value=(b.dynamics.brakeBias*100).toFixed(1);unit=t('% 前轴','% FRONT');hint=t('实际制动平衡','Live brake balance')}
    else if(c.kind==='wing'){value=b.straight?'STR':'COR';unit=t('翼面模式','WING MODE')}
    else if(c.kind==='neutral'){value=gearLabel(b.gear);unit=t('实际挡位','LIVE GEAR');hint=b.speed>3?t('请先停车','Stop first'):Math.round(b.rpm)+' RPM'}
    else if(c.kind==='pit'){value=b.pitLimiter?'ON':'OFF';unit=pitSpeedLimit+' km/h';hint=Math.round(b.speed)+' km/h '+t('当前速度','CURRENT')}
    else if(c.kind==='boost'){value=b.boost?'ON':'OFF';unit=Math.round(b.electricKW)+' kW';hint=t('剩余电量 ','Energy ')+Math.round(b.energy/4*100)+'%'}
    else if(c.kind==='display'){value=['RPM','ERS','BRK'][b.displayPage];unit=t('仪表页','LCD PAGE');hint=t('仪表已切换','LCD page switched')}
    else if(c.kind==='dial'){value=String(n+1);unit=t('/ 12 档','/ 12 DETENTS');hint=t('独立教学状态','Illustrative setting')}
    else if(c.kind==='toggle'){value=n?'ON':'OFF';unit=t('请求','REQUEST');hint=t('独立教学状态','Illustrative request')}
    else {value=String(n);unit=t('次输入','INPUTS');hint=t('按键输入演示','Input feedback')}
    write(this.value,value);write(this.sub,unit);write(this.hint,hint)
  }

  private reduce=matchMedia('(prefers-reduced-motion:reduce)')
  constructor(private s:Studio,private b:Bench,private act:(a:Action)=>void,private direct=false){
    if(direct){this.trainingActive=false;this.index=4}
    this.controls=wheelControls(s.car.team.id)
    this.positions=this.controls.map(()=>0)
    this.root.className='wheel-guide'
    this.root.innerHTML=`<div class="wg-head"><strong>${s.car.team.car} <small></small></strong>
      <div class="wg-head-actions"><select class="wg-picker"></select><button data-guide="exit"></button></div></div>
      ${this.controls.map((c,i)=>`<button class="wg-control" data-wheel-control="${i}" type="button" aria-label="${c.label}" title="${c.label}"></button>`).join('')}
      <div class="wg-info"></div><div class="wg-note"><span></span><small></small></div>`
    this.info=this.root.querySelector('.wg-info')!
    this.controlButtons=Array.from(this.root.querySelectorAll('.wg-control'))
    this.picker=this.root.querySelector('.wg-picker')!
    this.picker.onchange=()=>{const v=this.picker.value;if(v.startsWith('m'))this.showMission(missions[+v.slice(1)]);else if(v.startsWith('p'))this.select(+v.slice(1));else if(v)this.showControl(+v);else this.select(this.index)}
    this.root.onclick=e=>{
      const el=(e.target as Element).closest('button')
      if(!el)return
      const {page,guide,wheelControl,wheelStep,wheelNav,train}=el.dataset
      if(train){
        if(train==='start'){if(this.b.straight)this.act('wing');if(!this.b.brakeAssist)this.act('assist');this.training.start(this.b);this.trainClock=performance.now();this.trainFeedback='';this.showMission(this.training.mission,true)}
        else if(train==='next')this.showMission(missions[(missions.indexOf(this.training.mission)+1)%missions.length])
        else if(train==='pit')this.b.pitLimiter=!this.b.pitLimiter
        else if(train==='boost')this.b.boost=!this.b.boost
        else if(train==='manual'&&this.b.auto)this.act('auto')
        else if(train==='bias-back')this.act('back')
        else if(train==='bias-forward')this.act('forward')
        this.update();this.s.changed=true;return
      }
      if(wheelControl!=null){
        if(this.trainingActive){
          const i=+wheelControl,c=this.controls[i];this.chosen=i
          this.controlButtons.forEach((button,j)=>button.dataset.selected=String(i===j))
          this.trainFeedback=c.label
          this.changeControl(i)
        }else this.showControl(+wheelControl,true)
        return
      }
      if(wheelNav!=null){this.showControl(+wheelNav);return}
      if(wheelStep!=null){if(+wheelStep===0){this.positions[this.chosen]=0;this.update()}else this.changeControl(this.chosen,+wheelStep);return}
      if(page!=null){
        this.select(+page)
        if(!el.isConnected)this.info.querySelector<HTMLButtonElement>(el.className.includes('prev')?'.wg-prev':'.wg-next')?.focus({preventScroll:true})
      }
      if(guide){
        const before=this.b.gear
        this.act(guide as Action)
        if((guide==='up'||guide==='down')&&before===this.b.gear){
          this.hint.textContent=guide==='up'?t('已在最高挡','Top gear'):before===1?t('已在一挡','First gear'):t('转速过高，已保护变速箱','Downshift blocked · over-rev')
          this.msgUntil=performance.now()+1600
        }
        this.update()
      }
    }
    const stage=document.getElementById('stage')!
    stage.classList.add('guided')
    stage.append(this.root)
    this.render()
    s.fixedCamera=this.camera
    s.resize()
  }
  render(){
    this.pages=stations()
    const text=(selector:string,copy:string)=>this.root.querySelector(selector)!.textContent=copy
    text('.wg-head small',this.direct?t('交互方向盘','WHEEL GUIDE · INTERACTIVE'):t('方向盘实训','WHEEL GUIDE · ENGINEER LAB'))
    this.root.querySelector('[data-guide=exit]')!.innerHTML=(this.direct?t('返回','Back'):t('退出导览','Exit guide'))+icon('X',15)
    text('.wg-note span',t('拖动方向盘转向 · 点选标记试用控件','Drag the wheel to steer · Select a marker to try a control'))
    text('.wg-note small',t('功能示意 / 各车队键位有差异','Illustration / layouts vary by team'))
    this.root.setAttribute('aria-label',t('互动方向盘','Interactive steering wheel'))
    this.picker.setAttribute('aria-label',t('选择实体控件','Choose physical control'))
    this.picker.innerHTML='<optgroup label="'+t('任务实训','Engineer missions')+'">'+missions.map((m,i)=>'<option value="m'+i+'">'+missionCopy[m]().title+'</option>').join('')+'</optgroup><optgroup label="'+t('基础导览','Overview')+'">'+this.pages.map((p,i)=>'<option value="p'+i+'">'+p.name+'</option>').join('')+'</optgroup><optgroup label="'+t('实体控件','Physical controls')+' · '+this.controls.length+'">'+this.controls.map((c,i)=>'<option value="'+i+'">'+String(i+1).padStart(2,'0')+' · '+c.label+'</option>').join('')+'</optgroup>'
    this.root.querySelector('.wg-note span')!.textContent=t('直接点击方向盘按键、旋钮、拨片 · 拖动握把转向','Click buttons, knobs and paddles · Drag grips to steer')
    if(this.trainingActive)this.showMission(this.training.mission,true);else if(this.chosen>=0)this.showControl(this.chosen);else this.select(this.index)
  }
  private select(i:number){
    this.trainingActive=false
    this.chosen=-1
    this.picker.value='p'+i
    this.controlButtons.forEach(el=>el.dataset.selected='false')
    this.index=i
    this.msgUntil=0
    const n=this.pages.length,item=this.pages[i],prev=(i+n-1)%n,next=(i+1)%n
    const button=(key:Action,label='')=>`<button data-guide="${key}">${label}</button>`
    const up=button('up',t('升挡 +','Shift +')),lower=button('down',t('降挡 −','Shift −'))
    const actions=[button('auto')+up,lower+up+button('auto'),
      button('back','− 0.5%')+button('forward','+ 0.5%')+button('reset',t('复位','Reset')),
      button('wing'),`<span>${t('按住下方方向键，或直接拖动握把','Hold the arrows below or drag a grip')}</span>`]
    this.info.innerHTML=`<div class="wg-sheet">
      <small class="wg-id">0${i+1} &nbsp; / &nbsp; ${item.id}</small>
      <h2 aria-live="polite">${item.name}</h2><p>${item.text}</p>
      <div class="wg-reading"><b></b><span></span></div>
      <div class="wg-actions">${actions[i]}</div>
      <div class="wg-status">${i===2?button('assist'):''}<span role="status"></span></div>
      </div>
      <div class="wg-nav"><button class="wg-prev" data-page="${prev}">${icon('ChevronLeft',16)}${this.pages[prev].name}</button>
      <button class="wg-next" data-page="${next}">${this.pages[next].name}${icon('ChevronRight',16)}</button></div>`
    this.value=this.info.querySelector('.wg-reading b')!
    this.sub=this.info.querySelector('.wg-reading span')!
    this.hint=this.info.querySelector('.wg-status span')!
    this.pulse?.cancel()
    if(!this.reduce.matches)this.pulse=this.info.firstElementChild!.animate([
      {opacity:.6,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}
    ],{duration:185,easing:'ease-out'})
    this.update()
    this.s.changed=true
  }

  private showMission(m:WheelMission,preserve=false){
    if(!preserve){this.training.select(m);this.trainFeedback=''}
    this.trainingActive=true;this.chosen=-1
    this.picker.value='m'+missions.indexOf(m)
    this.controlButtons.forEach(el=>el.dataset.selected='false')
    const c=missionCopy[m]()
    // Explicit simulator shortcuts do not invent proprietary wheel mappings.
    const shortcuts=m==='pit'?'<button data-train="pit"></button>':
      m==='shift'?'<button data-train="manual"></button>':
      m==='brake'?'<button data-train="bias-back">− 0.5%</button><button data-train="bias-forward">+ 0.5%</button>':
      '<button data-train="boost"></button>'
    this.info.innerHTML='<div class="wg-sheet wg-mission"><div class="wg-mission-tabs">'+missions.map((id,i)=>'<button data-mission="'+i+'" aria-label="'+missionCopy[id]().title+'" aria-pressed="'+(id===m)+'">'+String(i+1).padStart(2,'0')+'</button>').join('')+'</div><small class="wg-id">'+c.tag+' · '+t('真实仿真反馈','LIVE SIMULATION')+'</small><h2>'+c.title+'</h2><p>'+c.goal+'</p><div class="wg-reading"><b></b><span></span></div><div class="wg-progress"><i></i></div><div class="wg-mission-stat"><span></span><span></span></div><div class="wg-status"><span role="status"></span></div><small class="wg-shortcut-label">'+t('试车台快捷控制 · 非专有 ECU 映射','Rig shortcuts · not proprietary ECU mappings')+'</small><div class="wg-actions">'+shortcuts+'</div></div><div class="wg-nav"><button data-train="start">'+t('开始 / 重试','Start / retry')+'</button><button data-train="next">'+t('下一任务','Next mission')+icon('ChevronRight',16)+'</button></div>'
    this.info.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach(button=>button.onclick=()=>this.showMission(missions[+button.dataset.mission!]))
    this.value=this.info.querySelector('.wg-reading b')!
    this.sub=this.info.querySelector('.wg-reading span')!
    this.hint=this.info.querySelector('.wg-status span')!
    this.update();this.s.changed=true
  }
  private updateTraining(){
    const now=performance.now(),sample=this.training.update(this.b,(now-this.trainClock)/1000)
    this.trainClock=now
    const b=this.b,m=this.training.mission
    const write=(el:Element|null,text:string)=>{if(el&&el.textContent!==text)el.textContent=text}
    const writeButton=(id:string,label:string,selected:boolean)=>{
      const el=this.info.querySelector('[data-train="'+id+'"]')
      write(el,label);el?.setAttribute('aria-pressed',String(selected))
    }
    const braking=sample.secondary>0&&m==='brake'
    write(this.value,m==='brake'?sample.value.toFixed(1):String(Math.round(sample.value)))
    write(this.sub,m==='pit'?'km/h':m==='shift'?'RPM':m==='brake'?braking?'m':t('% 前轴','% FRONT'):'kW')
    const stats=this.info.querySelectorAll('.wg-mission-stat span')
    write(stats[0],m==='pit'?t('目标 80 km/h','TARGET 80 km/h'):m==='shift'?t('挡位 ','GEAR ')+gearLabel(b.gear):m==='brake'?t('制动起始 ','BRAKE ENTRY ')+Math.round(sample.secondary)+' km/h':t('电池 ','BATTERY ')+Math.round(b.energy/4*100)+'%')
    write(stats[1],m==='pit'?sample.secondary.toFixed(1)+' s / 0.9 s':m==='shift'?(b.auto?'AUTO':'MAN'):m==='brake'?t('锁死 ','LOCK ')+sample.locked.toFixed(2)+' s':t('实际功率','ACTUAL POWER'))
    const state=this.info.querySelector('.wg-mission') as HTMLElement
    state.dataset.status=sample.status
    const progress=this.info.querySelector('.wg-progress i') as HTMLElement
    progress.style.width=(sample.status==='passed'?100:Math.round(sample.progress*100))+'%'
    write(this.hint,t(...(phases[sample.phase]??phases.running))+(this.trainFeedback?' · '+this.trainFeedback:''))
    writeButton('pit',t('限速器 ','Limiter ')+(b.pitLimiter?'ON':'OFF'),b.pitLimiter)
    writeButton('manual',b.auto?t('切换手动','Select manual'):t('手动激活','Manual active'),!b.auto)
    writeButton('boost',t('增强释放 ','Deploy ')+(b.boost?'ON':'OFF'),b.boost)
  }

  update(){
    if(this.trainingActive){this.updateTraining();return}
    if(this.chosen>=0){this.updateControl();return}
    const b=this.b,i=this.index,d=b.dynamics
    const write=(el:Element,str:string)=>{if(el.textContent!==str)el.textContent=str}
    const action=(key:Action)=>this.info.querySelector<HTMLButtonElement>('[data-guide='+key+']')!
    let value='',unit='',hint=''
    if(i===0||i===1){
      value=i?gearLabel(b.gear):String(Math.round(b.rpm))
      unit=i?t('挡','GEAR'):'RPM'
      write(action('auto'),b.auto?t('切到手动','Manual'):t('切到自动','Auto'))
      hint=b.auto?t('自动换挡','Automatic'):t('手动换挡 · Q / E','Manual · Q / E')
    }else if(i===2){
      const pct=d.brakeBias*100
      value=pct.toFixed(1);unit=t('% 前轴','% FRONT')
      action('back').disabled=pct<=52;action('forward').disabled=pct>=65
      action('assist').setAttribute('aria-pressed',String(b.brakeAssist))
      write(action('assist'),t('辅助收压 ','Taper ')+(b.brakeAssist?t('开','ON'):t('关','OFF')))
      const front=d.tyres.some(w=>w.front&&w.locked),rear=d.tyres.some(w=>!w.front&&w.locked)
      hint=front&&rear?t('前后轮抱死','Both axles locked'):front?t('前轮抱死','Front lock'):rear?t('后轮抱死','Rear lock'):t('制动 ','Brake ')+Math.round(b.brake*100)+'%'
      this.hint.classList.toggle('warn',front||rear)
    }else if(i===3){
      value=b.straight?'STR':'COR'
      unit=b.straight?t('直道模式','Straight'):t('弯道模式','Corner')
      write(action('wing'),b.straight?t('切回弯道翼','Corner mode'):t('切换直道翼','Straight mode'))
      hint=Math.round(b.speed)+' km/h  ·  '+Math.round(b.rpm)+' RPM'
    }else{
      const angle=Math.round(b.steer*lock*180/Math.PI)
      value=Math.abs(angle)+'°'
      unit=angle<0?t('左转','Left'):angle>0?t('右转','Right'):t('回正','Centred')
    }
    write(this.value,value);write(this.sub,unit)
    if(performance.now()>=this.msgUntil)write(this.hint,hint)
  }
  // Frame the actual wheel in the clear space beside/above the caption.
  // The same off-centre projection is used by Studio for pointer steering.
  private camera=(c:T.PerspectiveCamera)=>{
    const a=this.s.car.assemblies,rim=a.handwheel
    if(!rim)return
    const w=this.root.clientWidth,h=this.root.clientHeight
    if(!w||!h)return
    const sheet=this.info
    this.compact=sheet.offsetTop>h*.24
    const left=this.compact?w:sheet.offsetLeft
    const top=this.compact?sheet.offsetTop:h
    this.cx=left*.5;this.cy=this.compact?top*.5+17:top*.5
    this.size=Math.max(60,Math.min(left*(this.compact?.77:.715),(top-(this.compact?64:h<380?46:100))*.98))
    rim.frame.localToWorld(this.hub.copy(rim.centre))
    c.fov=27;c.near=.009;c.far=8
    const dist=rim.size.z*h/(this.size*2*Math.tan(c.fov*Math.PI/360))+rim.size.x*.22
    c.position.set(1,0,0).normalize().multiplyScalar(dist).add(this.hub)
    c.lookAt(this.hub)
    c.setViewOffset(w,h,w*.5-this.cx,h*.5-this.cy,w,h)
  }
  draw(){
    const a=this.s.car.assemblies,rim=a.handwheel
    if(!rim||!this.size)return
    const scale=this.size
    const face=rim.centre.x+rim.size.x*.42
    const P=(y:number,z:number)=>this.s.project(rim.frame.localToWorld(new T.Vector3(face,rim.centre.y+y*rim.size.y,rim.centre.z+z*rim.size.z)))
    const projected=this.controls.map(c=>P(.5-c.v/420,.5-c.u/640))
    for(let i=0;i<projected.length;i++){
      const {x,y}=projected[i],el=this.controlButtons[i]
      let nearest=Infinity
      for(let j=0;j<projected.length;j++)if(j!==i)nearest=Math.min(nearest,Math.hypot(x-projected[j].x,y-projected[j].y))
      const hit=Math.max(5,Math.min(34,nearest*.87,scale*.053))
      el.style.width=el.style.height=hit+'px'
      el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)'
    }
  }
  dispose(){
    this.pulse?.cancel()
    this.root.remove()
    this.s.fixedCamera=undefined
    this.s.camera.clearViewOffset()
    document.getElementById('stage')!.classList.remove('guided')
    this.s.resize()
  }
}
