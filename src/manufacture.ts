import type {Part} from './car'
import {heading,note,action,type Experiment,type LabShell} from './lab-view'
import {t,toast,en,escape} from './ui'
import {AssemblyStage} from './assembly-stage'
import {durations,smooth,stepsFor,workshopTiming,workshopOrder} from './fitting'
import {componentCatalogue,type ComponentInfo} from './component-catalogue'
import {sampleLap} from './telemetry'
import {sound} from './sound'

export class Manufacture implements Experiment{
  private steps:ReturnType<typeof stepsFor>
  private label(i:number){return t(this.steps[i][0],this.steps[i][1])}
  private order=[0]
  private selected=1
  private progress=0
  private running=false
  private auto=false
  private entering=0
  private stage:AssemblyStage
  private installed=new Set<Part>()
  private catalogue:ComponentInfo[]
  private infoKey=''
  private infoStep=0
  private manualInfo=false
  private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  private follow=!this.reduced
  private previousMove?:()=>void
  private undo=false
  private stepKey=''
  private shotAge=0
  private dolly=0
  private camera?:{from:LabShell['s']['desired'],to:LabShell['s']['desired']}
  // Centre and elevate each shot around the work being done. Once the
  // viewer orbits by hand they keep control until Follow is re-enabled.
  private seatViews:Record<number,[number,number,number,number,number,number]>={
    1:[-.26,.33,0,-.58,.34,2.42],
    2:[.40,.62,0,.43,.39,2.85],
    3:[1.33,.60,0,.81,.38,2.40],
    7:[.25,.76,0,.45,.50,1.35]
  }
  private prepViews:Record<number,[number,number,number,number,number,number]>={
    1:[-.27,.50,.73,-.58,.55,2.52],
    2:[1.26,1.10,0,.44,.38,2.11],
    3:[1.78,.90,0,.85,.36,2.31],
    7:[.25,1.10,.43,.45,.54,1.32]
  }
  private shot(){
    const i=this.selected
    const precision=workshopTiming(i,this.progress)
    const [x,y,z,yaw,elevation,zoom]=((this.seatViews[i]&&(precision.fit>.5?this.seatViews[i]:this.prepViews[i]))??[
      [0,.76,0,-.55,.42,.90],
      [-.24,.51,0,-.29,.09,1.84],[.66,.82,0,.41,.48,2.03],
      [1.53,.79,0,.82,.36,1.85],[0,.53,0,-.32,.18,.90],
      [0,.67,0,-.39,.65,.95],[-.52,1.31,0,-.56,.54,1.57],
      [.25,1.09,0,.46,.46,1.02],[-2.14,.56,0,-.73,.27,1.42],
      [2.01,1.13,0,.76,.34,1.52],[0,.65,0,-.47,.52,.84]
    ][i]??[0,.51,0,-.62,.23,1.02])
    this.dolly=0
    this.shotAge=0
    this.camera={from:{...this.ui.s.desired},to:{x,y,z,yaw,elevation,zoom}}
  }
  constructor(private ui:LabShell,p:URLSearchParams){
    this.steps=stepsFor(ui.s.car.team.id)
    this.catalogue=componentCatalogue(ui.s.car.team.id,part=>ui.s.car.assemblies.kitFor(part))
    for(const id of (p.get('built')??'').split('.')){
      const i=+id
      if(this.steps[i]&&this.ready(i)&&!this.order.includes(i))this.order.push(i)
    }
    this.selected=this.next()
    this.stage=new AssemblyStage(ui.s)
    this.previousMove=ui.s.onMove
    ui.s.onMove=()=>{
      this.previousMove?.()
      if(!this.follow)return
      this.follow=false;this.camera=undefined
      ui.hud.querySelector('[data-act=follow]')?.setAttribute('aria-pressed','false')
    }
    ui.s.beforeRender=()=>this.pose()
    this.reset()
  }
  settings(){return {built:this.order.join('.')}}
  private ready(i:number){return this.steps[i][3].every(k=>this.order.includes(k))}
  private next(){return this.steps.findIndex((_,i)=>!this.order.includes(i)&&this.ready(i))}
  reset(){
    const s=this.ui.s
    s.setView('hero');Object.assign(s.desired,{y:.77,elevation:.41,zoom:.84})
    if(this.follow||this.selected<0)this.shot()
    if(this.camera){Object.assign(s.desired,this.camera.to);this.camera=undefined}
    Object.assign(s.rig,s.desired)
  }
  private pose(){
    this.stage.draw(this.installed,this.steps[this.selected]?.[2]??[],this.progress,smooth(this.entering),this.selected)
  }
  private get info(){return this.catalogue.find(c=>c.key===this.infoKey)??this.catalogue[0]}
  private useInfo(key:string,manual=true){
    const item=this.catalogue.find(c=>c.key===key)
    if(!item)return
    this.manualInfo=manual
    this.infoKey=key;this.infoStep=item.step
    this.stage.inspect(manual?item.part:undefined,manual?item.layer:undefined)
    this.renderInspector()
    this.ui.s.changed=true
  }
  private defaultInfo(){
    if(this.manualInfo)return
    const i=this.selected<0?this.steps.length-1:this.selected
    const item=this.catalogue.find(c=>c.step===i&&!c.layer)
    if(item){this.infoStep=i;this.infoKey=item.key}
  }
  private inspector(){
    const current=this.info
    const entries=this.catalogue.filter(c=>c.step===this.infoStep)
    const groups=entries.filter(c=>!c.layer)
    const opt=(item:ComponentInfo)=>'<option value="'+item.key+'" '+(item.key===current.key?'selected':'')+'>'+escape(t(...item.name))+'</option>'
    return '<header><h3>'+t('零件说明','Component guide')+'</h3><button type="button" data-act="info-follow" aria-pressed="'+!this.manualInfo+'">'+t('跟随工序','Follow operation')+'</button></header>'+
      '<label class="lab-select">'+t('工序','Operation')+'<select data-dial="component-step" aria-label="'+t('选择工序内容','Choose component operation')+'">'+this.steps.map((_,i)=>'<option value="'+i+'" '+(i===this.infoStep?'selected':'')+'>'+escape(String(i+1).padStart(2,'0')+' · '+this.label(i))+'</option>').join('')+'</select></label>'+
      '<label class="lab-select">'+t('部件','Component')+'<select data-dial="component-info" aria-label="'+t('选择部件或内部子件','Choose a component or subassembly')+'">'+groups.map(g=>'<optgroup label="'+escape(t(...g.name))+'">'+opt(g)+entries.filter(x=>x.part===g.part&&x.layer).map(opt).join('')+'</optgroup>').join('')+'</select></label>'+
      '<article class="component-description" data-component-key="'+current.key+'"><small>'+escape(this.label(current.step)+(current.layer?' / '+t(...current.parent):''))+'</small><strong data-component-title>'+escape(t(...current.name))+'</strong><p data-component-note>'+escape(t(...current.note))+'</p><button type="button" data-act="open-component">'+t('在拆解中查看','Inspect in Components')+'</button></article>'
  }
  private renderInspector(){
    const el=this.ui.panel.querySelector<HTMLElement>('.assembly-inspector')
    if(el)el.innerHTML=this.inspector()
  }
  input(id:string,value:string){
    if(id==='component-step'){
      const item=this.catalogue.find(c=>c.step===+value&&!c.layer)
      if(item)this.useInfo(item.key)
    }
    if(id==='component-info')this.useInfo(value)
  }
  select(part:Part,_point?:unknown,layer?:string){
    const item=this.catalogue.find(c=>c.part===part&&c.layer===layer)??this.catalogue.find(c=>c.part===part&&!c.layer)
    if(item){this.useInfo(item.key);this.ui.panel.scrollTop=0}
  }
  private openComponent(){
    const {team}=this.ui.s.car,info=this.info,driver=sampleLap(team).number
    const params=new URLSearchParams({driver:String(driver),built:this.order.join('.')})
    if(en())params.set('lang','en')
    // The Back button returns to this exact built state, not step one.
    history.replaceState(null,'','#'+team.id+'/lab/build?'+params)
    params.delete('built');params.set('solo','1')
    if(info.layer){params.set('split','85');params.set('layer',info.layer);params.set('only','1')}
    location.hash='#'+team.id+'/parts/'+info.part+'?'+params
  }
  render(){
    const {panel,deck,hud,s}=this.ui
    const n=this.order.length,done=this.selected<0
    this.installed=new Set(this.order.flatMap(i=>this.steps[i][2]))
    this.defaultInfo()
    this.stepKey=''
    hud.innerHTML=`<div class="lab-stamp"><div class="lab-state">${s.car.team.car}　${n} / ${this.steps.length}</div><b>${done?t('装配完成','Car complete'):this.label(this.selected)}</b></div>
    <div class="assembly-status"><small></small>
      <div>${this.steps.map((_,i)=>`<i class="${this.order.includes(i)?'built':this.selected===i?'working':''}"></i>`).join('')}</div>
    </div><div class="assembly-camera">${action('follow',t('跟随镜头','Follow'),'Focus',this.follow)}</div>`
    const scroll=panel.scrollTop
    panel.innerHTML=heading('06   /   ASSEMBLY',t('整车装配','Assembly'),t('从生存舱开始，自选可安装的组件。带锁的项目会提示前置步骤。','Start from the survival cell. Select any ready part or tap a lock for its requirements.'))+
      `<section class="assembly-inspector">${this.inspector()}</section>`+
      `<div class="build-list">${this.steps.map((_,i)=>`<button data-act="select" data-value="${i}" aria-pressed="${i===this.selected}" ${this.order.includes(i)?'disabled':''}><span>${String(i+1).padStart(2,'0')}</span>${this.label(i)}<b>${this.order.includes(i)?'✓':this.ready(i)?'＋':t('待解锁','Locked')}</b></button>`).join('')}</div>`+
      note('流程按模型分组设计，实际生产顺序与装配公差各队不同。','Assembly order follows model groups. Team procedures and tolerances vary.')
    panel.scrollTop=scroll
    deck.innerHTML=action('undo',t('撤回','Undo'),'RotateCcw')+action('reset',t('重置','Reset'))+
      action('auto',done?t('重播','Replay'):this.auto&&this.running?t('暂停','Pause'):t('自动','Auto'))+
      `<button data-act="fit" class="lab-primary">${done?t('查看整车','View car'):this.running?t('暂停','Pause'):this.progress?t('继续','Resume'):t('安装组件','Fit part')}</button>`
    deck.querySelector<HTMLButtonElement>('[data-act=undo]')!.disabled=n===1
    this.status()
    s.changed=true
  }
  private status(){
    const el=this.ui.hud.querySelector<HTMLElement>('.assembly-status')
    if(!el)return
    el.style.setProperty('--fit',String(this.progress))
    const motion=workshopTiming(this.selected,this.progress)
    const pkg=this.steps[this.selected]?.[2].find(part=>workshopOrder[part])
    const order=pkg&&workshopOrder[pkg]?.filter(id=>this.ui.s.car.assemblies.kitFor(pkg)?.layers.some(l=>l.id===id))
    const id=order?.[Math.min(order.length-1,Math.floor(motion.phase*order.length))]
    const detail=pkg&&id&&this.ui.s.car.assemblies.kitFor(pkg)?.layers.find(l=>l.id===id)
    if(!this.manualInfo&&this.running&&detail&&pkg&&motion.phase<1){
      const key=pkg+'/'+detail.id
      if(this.infoKey!==key)this.useInfo(key,false)
    }
    const sub=this.running&&motion.phase<1&&detail?t('子件安装 · ','Subassembly · ')+t(...detail.name):''
    const state=(this.undo?'':sub)||(this.running&&!this.undo&&motion.phase===1&&motion.transfer>0?t('转运至生存舱下方','Transfer beneath tub'):'')||(this.selected<0?t('装配完成','Complete'):this.undo?t('拆出','Removing'):
      !this.running?(this.progress?t('已暂停','Paused'):t('待安装','Ready')):
      motion.fit<.48?t('移入','Approach'):motion.fit<.68?t('对位','Align'):motion.fit<.84?t('就位','Seat'):t('锁定','Lock'))
    if(state!==this.stepKey){this.stepKey=state;el.querySelector('small')!.textContent=state}
  }
  private begin(){
    sound.start()
    if(this.follow)this.shot()
    this.running=true
    if(!this.progress&&[2,4,6,7].includes(this.selected))sound.fitting('hoist',1.15)
  }
  act(id:string,value:string){
    if(id==='open-component'){this.openComponent();return}
    if(id==='info-follow'){this.manualInfo=false;this.stage.inspect();this.defaultInfo();this.renderInspector();this.ui.s.changed=true;return}
    if(id==='follow'){
      this.follow=!this.follow
      if(this.follow)this.shot()
      else this.camera=undefined
      this.render();return
    }
    if(id==='fit'&&this.selected<0){this.ui.s.rotating=!this.ui.s.rotating;return}
    this.ui.s.rotating=false
    if(id==='select'){
      const i=+value
      if(!this.steps[i]||this.order.includes(i))return
      if(!this.ready(i)){
        toast(t('请先安装 ','Fit first · ')+this.steps[i][3].filter(k=>!this.order.includes(k)).map(i=>this.label(i)).join(' · '))
        return
      }
      if(this.selected===i)return
      this.selected=i;this.manualInfo=false;this.stage.inspect()
    }
    sound.stopFitting()
    if(id==='auto'||id==='fit'){
      if(this.undo&&id==='auto')this.undo=false
      if(this.selected<0){this.order=[0];this.selected=1;this.entering=this.progress=0}
      if(this.running&&(id==='fit'||this.auto)){
        this.running=false
      }else{
        if(id==='auto')this.auto=true
        this.begin()
      }
    }else{
      this.running=this.auto=this.undo=false
      this.progress=this.entering=0
      if(id==='reset'){this.order=[0];this.selected=1;this.manualInfo=false;this.stage.inspect()}
      if(id==='undo'&&this.order.length>1){
        this.selected=this.order.pop()!;this.manualInfo=false;this.stage.inspect()
        this.undo=true;this.progress=this.entering=1
        this.begin()
      }
      if(this.follow)this.shot()
    }
    this.render()
  }
  key(e:KeyboardEvent){
    if(e.code!=='Space'||(e.target as HTMLElement).matches('select,input,button'))return false
    if(!e.repeat)this.act('fit','')
    return true
  }
  tick(dt:number){
    if(this.camera){
      const {from,to}=this.camera
      this.shotAge+=dt
      const u=smooth(this.reduced?1:this.shotAge/.74)
      for(const k of Object.keys(to) as (keyof typeof to)[])this.ui.s.desired[k]=from[k]+u*(to[k]-from[k])
      if(u===1)this.camera=undefined
    }
    if(this.selected<0)return !!this.camera
    if(this.entering<1){
      this.entering=Math.min(1,this.entering+dt/(this.reduced?.08:.35))
      return true
    }
    if(!this.running)return !!this.camera
    const i=this.selected,prev=this.progress
    const rate=this.reduced?1.32:1
    this.progress=Math.max(0,Math.min(1,prev+dt*rate*(this.undo?-1.75:1)/durations[i]))
    if(this.follow&&!this.reduced&&!this.camera){
      const next=smooth((this.progress-.14)/.84)
      const [from,to]=[this.prepViews[i],this.seatViews[i]]
      if(from&&to){
        const fit=workshopTiming(i,this.progress).fit
        const k=smooth((fit-.07)/.85)
        const [x,y,z,yaw,elevation,zoom]=from.map((v,j)=>v+(to[j]-v)*k)
        Object.assign(this.ui.s.desired,{x,y,z,yaw,elevation,zoom})
      }else this.ui.s.desired.yaw+=(next-this.dolly)*(i%2?.26:-.26)
      if(!from||!to)this.ui.s.desired.zoom*=Math.exp((next-this.dolly)*(i===10?-.08:.12))
      this.dolly=next
    }
    const passed=(at:number)=>prev<at&&this.progress>=at
    const pan=[0,-.18,.1,.37,0,-.26,-.21,.18,-.48,.48,0][i]
    if(passed(.20))sound.fitting(i%2?'clip':'rail',1+(i%4)*.065,pan)
    if(passed(.63))sound.fitting([2,3,4,10].includes(i)?'engage':i===6?'latch':'pin',.9+(i%5)*.08,pan)
    if(passed(.81)&&(i===5||i===10))sound.wrench()
    if(passed(.845))sound.fitting(i===10?'engage':'latch',.84+i*.02,-pan)
    if(passed(.925)&&[5,6,7,8,9,10].includes(i))sound.fitting('pin',1.13,pan)
    if(this.undo&&prev>.94&&this.progress<=.94)sound.fitting('pin',.85)
    this.status()
    if(this.undo&&this.progress===0){
      this.running=this.undo=false
      this.render()
    }else if(!this.undo&&this.progress===1){
      this.order.push(this.selected)
      this.selected=this.next()
      this.progress=this.entering=0
      this.running=this.auto&&this.selected>=0
      if(this.selected<0){
        this.auto=false
        sound.fitting('engage',.79)
        if(this.follow)this.shot()
        else this.ui.s.desired.zoom=1
      }else{
        if(this.follow)this.shot()
        if(this.running)this.begin()
      }
      this.render()
    }
    return true
  }
  dispose(){
    sound.stopFitting()
    this.ui.s.rotating=false;this.ui.s.onMove=this.previousMove
    this.stage.dispose()
  }
}
