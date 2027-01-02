import {openRigDialog} from './rig-dialog'
import {pins,surfacePoint} from './anchors'
import {currentRoute,selectRoute} from './route-menu'
import {Tour} from './tour'
import {Opening} from './opening'
import {IntroFilm} from './intro-film'
import {loadFixtures} from './intro-assembly'
import {setupGlass} from './glass'
import {lastCar,rememberCar,type PickCar} from './entry-choice'
import {remote} from './remote'
import {Laboratory} from './lab'
import type {LabLaunch} from './lab-view'
import {TestStand} from './test-stand'
import {Vector3} from 'three'
import {Studio,type Mode,type Pose} from './studio'
import {teams,teamById,type Team} from './teams'
import {tailVariant,tailDates,type TailVariant} from './ftm'
import {parts,type Part} from './car'
import {readScene,sceneLink,type Scene} from './scene-link'
import {label,renderParts,showCredits} from './panels'
import {compare,comparison,comparisonSheet,syncSeparation} from './compare'
import {lineupFor,replaceSlot,maxCars,type Metric} from './compare-data'
import {syncWing} from './wing-panel'
import {wing} from './wing'
import {Archive,sync,local} from './archive'
import {Tunnel} from './wind'
import {sound} from './sound'
import {Replay,chooseRound,seasonGrid,round,sampleLap,setDriver,swapDriver,teammate} from './telemetry'
import {renderGarage} from './team-rail'
import {travel,reveal} from './motion'
import {$,brand,logo,en,icon,keyButton,level,nameOf,t,toast} from './ui'

const modes:Record<Mode,[string,string]>={
  studio:['赛车展厅','Showroom'],parts:['部件拆解','Components'],wind:['虚拟风洞','Wind tunnel'],
  evo:['升级档案','Upgrades'],compare:['车队对比','Compare'],telemetry:['遥测回放','Telemetry'],lab:['实验工坊','Workshop']
}
const views:Record<Exclude<Pose,'plate'>,[string,string]>={hero:['透视','3/4'],side:['侧视','Side'],front:['正视','Front'],rear:['后视','Rear'],top:['俯视','Top'],under:['底视','Under']}
let lab:Laboratory|undefined
let opening:Opening|undefined
let tour:Tour|undefined
function closeTour(){
  tour?.dispose()
  tour=undefined
}
// Use the same garage selection transaction in both immersive views.
const pickShowroomCar:PickCar=async (next,no,signal)=>{
  if(next!==car()){
    await s.setFleet([next],signal)
    s.setWing(0,true)
    s.setMode('studio')
  }
  signal.throwIfAborted()
  setDriver(next,no)
  render()
  rememberCar(next)
}
function startTour(page=1){
  if(stand||opening||tour||s.view!=='studio')return
  freeView=false
  tour=new Tour(s,page,(action,key)=>{
    closeTour()
    if(action==='open'){
      if(!key)void change('parts')
      else{
        selectPart(key)
        if(key==='v6')actions('engine')
      }
    }else camera('hero')
  },share,pickShowroomCar)
}
function switchLanguage(){
  document.documentElement.lang=en()?'zh-CN':'en'
  try{localStorage.setItem('pitlens-language',document.documentElement.lang)}catch{}
  render()
}
function playOpening(intro?:ConstructorParameters<typeof Opening>[5]){
  if(s.view!=='studio'||stand||opening)return
  camera('hero')
  opening=new Opening(s,()=>{opening=undefined},()=>startTour(),switchLanguage,pickShowroomCar,intro)
}
let garageRequest:AbortController|undefined
let queuedGarage:Team|undefined
async function selectCar(next:Team,keepTest=false){
  if(s.showroomSwitching&&garageRequest){queuedGarage=next;return}
  if(busy&&!garageRequest)return
  const card=dock.querySelector<HTMLButtonElement>(`[data-car="${next.id}"]`)
  if(card?.hasAttribute('aria-busy'))return
  // Only the idle showroom can supersede an in-flight swap. Other modes
  // have state such as a live drive or a comparison to tear down once.
  garageRequest?.abort()
  const request=garageRequest=s.view==='studio'&&!stand?new AbortController():undefined
  dock.querySelector('[aria-busy]')?.removeAttribute('aria-busy')
  card?.setAttribute('aria-busy','true')
  await change(s.view,next,undefined,keepTest,undefined,undefined,request?.signal)
  if(request?.signal.aborted)return
  card?.removeAttribute('aria-busy')
  garageRequest=undefined
  if(s.view==='studio'&&car()===next)rememberCar(next)
  const queued=queuedGarage;queuedGarage=undefined
  if(queued&&queued!==car())void selectCar(queued,keepTest)
}
let s:Studio,replay:Replay|undefined,stand:TestStand|undefined
let tunnel:Tunnel|undefined,archive:Archive|undefined
let busy=false,markers=true,freeView=false
let returnWheel:(()=>void)|undefined
const stage=$('#stage'),overlay=$('#overlay'),panel=$('#panel'),dock=$('#dock')
const car=()=>s.car.team
const buttons=(name:string)=>document.querySelectorAll<HTMLButtonElement>(`button[data-${name}]`)
const mark=(button:HTMLElement,state:boolean)=>button.setAttribute('aria-pressed',String(state))

function audioButton(){
  const on=sound.enabled&&!sound.waiting
  return keyButton('sound',on?t('关闭音效','Mute audio'):t('开启音效','Enable audio'),on?'AudioOn':'AudioOff',on)
}
function navigation(){
  const previous=document.querySelector<HTMLElement>('#bar nav [aria-current="page"]')?.getBoundingClientRect()
  const short=en()?['Cars','Parts','Flow','Updates','Compare','Laps','Lab']:['展厅','拆解','风洞','升级','对比','遥测','工坊']
  const list=Object.entries(modes).map(([mode,names],i)=>`<button data-mode="${mode}" aria-label="${t(...names)}" aria-current="${mode===s.view?'page':'false'}"><span>${t(...names)}</span><span>${short[i]}</span>${mode===s.view?'<i aria-hidden="true"></i>':''}</button>`)
  $('#bar').innerHTML=`${brand()}<nav aria-label="${t('实验室','Lab')}">${list.join('')}</nav><div class="utility">
    <button data-do="lang" class="lang" aria-label="${t('Switch to English','切换中文')}">${t('EN','中文')}</button>
    ${audioButton()}
    <button class="square rig-connect" data-do="simulator" title="${t('赛车模拟器','Sim racing rig')}" aria-label="${t('赛车模拟器','Sim racing rig')}">${icon('Wheel',20)}<span>${t('模拟器','Sim rig')}</span></button>
    ${keyButton('share',t('分享当前视图','Share view'),'ShareView')}
    ${keyButton('info',t('关于和资料来源','About & sources'),'Info')}</div>`
  const active=$('nav [aria-current="page"]')
  active.scrollIntoView({block:'nearest',inline:'nearest'})
  if(previous){
    const now=active.getBoundingClientRect()
    travel(active.querySelector('i')!,previous.left-now.left,previous.width/now.width)
  }
}
function tools(){
  const full=document.fullscreenElement
  const glass=!stand&&s.view!=='compare'?' data-glass':''
  const options=Object.entries(views).map(([key,names])=>`<button data-view="${key}" aria-pressed="${!freeView&&!tunnel?.wake&&s.currentPose===key}">${t(...names)}</button>`)
  overlay.insertAdjacentHTML('beforeend',`<div class="tools"${glass}>
    ${s.view==='studio'?keyButton('markers',t('部件标记','Part markers'),markers?'Markers':'EyeOff',markers):''}
    ${keyButton('rotate',t('自动旋转','Auto orbit'),s.rotating?'Pause':'Turntable',s.rotating)}
    <hr>${keyButton('in',t('放大','Zoom in'),'Plus')}${keyButton('out',t('缩小','Zoom out'),'Minus')}
    ${keyButton('home',t('重置视角','Reset view'),'RotateCcw')}
    ${document.fullscreenEnabled?keyButton('full',full?t('退出全屏','Exit fullscreen'):t('全屏','Fullscreen'),full?'Minimize':'Maximize'):''}
    </div><div class="views"${glass}>${options.join('')}</div>`)
}
function updateTools(){
  if(s.view==='lab'){s.resize();return}
  const old=overlay.querySelector('.views[data-glass] [aria-pressed=true]')?.getBoundingClientRect()
  overlay.querySelector('.tools')?.remove();overlay.querySelector('.views')?.remove()
  tools();s.changed=true
  const active=overlay.querySelector<HTMLElement>('.views[data-glass] [aria-pressed=true]')
  if(old&&active){
    const box=active.getBoundingClientRect()
    if(Math.abs(old.left-box.left)>1&&box.width&&old.width){
      const lens=document.createElement('i')
      active.append(lens)
      travel(lens,old.left-box.left,old.width/box.width)
    }
  }
}
const anchors=new WeakMap<HTMLElement,Vector3>()
const visiblePins=(team:Team)=>team.id==='fer'?pins:pins.slice(0,-1)
function markersPosition(){
  if(s.view!=='studio'||opening||tour)return
  const visible=!s.showroomSwitching&&!stand&&markers&&!s.rotating&&!freeView&&['side','hero'].includes(s.currentPose)&&s.rig.zoom<1.25&&!s.moving
  const container=$('#pins')
  if(!container)return
  container.hidden=!visible
  if(!visible)return
  visiblePins(car()).forEach(([key,x,y,z],i)=>{
    const el=container.children[i] as HTMLElement
    // A new overlay is created on team or part changes. Only fit each
    // anchor once, after the car has returned to its assembled pose.
    let point=anchors.get(el)
    if(!point){
      const piece=s.car.specimen(key)
      point=piece&&surfacePoint(piece,x,y,z)
      if(!point){el.hidden=true;return}
      anchors.set(el,point)
    }
    const p=s.project(point)
    el.style.left=p.x+'px';el.style.top=p.y+'px'
    el.hidden=!p.visible
  })
}
function hero(team:Team){
  const lap=sampleLap(team),other=teammate(team)
  const info=visiblePins(team).map(([key,,,,cls])=>`<button data-part="${key}" class="pin ${cls}" aria-label="${nameOf(key)}"><i></i><span>${key==='rear-wing'&&wing(team.id)?(team.id==='mcl'?'H-wing':team.id==='fer'?'Macarena':t('中央抬升','Central lift'))+' · ':''}${nameOf(key)}</span></button>`)
  overlay.innerHTML=`<div class="heading hero">${label(team)}
    <h1 class="${team.car.length>6?'wide':''}">${team.car}</h1>
    <div class="facts"><span>${t('2026 赛季','Season 2026')}</span><i></i>${team.pu} &nbsp;V6 &nbsp;HYBRID</div><div class="hero-tours"><button class="tour-link" data-do="tour">${icon('Layers',16)} ${t('技术导览','Tech tour')}</button><button class="reel" data-do="opening">${icon('Play',13)} ${t('重播发车','Play intro')}</button><button class="reel wheel-link" data-do="wheel-guide">${icon('Wheel',15)} ${t('交互方向盘','Interactive wheel')}</button></div></div>
    <div class="driver"><strong>${lap.number}</strong><div>${lap.driver.split(' ')[0]}<b>${lap.driver.split(' ').slice(1).join(' ')}</b></div>
    <button class="driver-swap" data-glass data-switch="${team.id}" aria-label="${t('切换队友','Switch teammate')} ${other.driver} ${other.number}" title="${other.driver} · ${other.number}">${icon('ArrowLeftRight',14)}${other.abbr} <span>${other.number}</span></button></div>
    <div id="pins" hidden>${info.join('')}</div>
    <div class="hero-action"><button class="primary" data-mode="parts">${t('开始拆解','Explore parts')} ${icon('ArrowUpRight',17)}</button>
      <button class="secondary" data-do="test">${icon('Wheel',20)} ${t('试车台','Test rig')}</button>
      <button class="secondary" data-do="pit">${icon('PitTyre',20)} ${t('进站换胎','Pit stop')}</button>
      <button class="secondary" data-mode="wind">${icon('Airflow',20)} ${t('进入风洞','Wind tunnel')}</button></div>
    <div class="hint">${icon('Mouse',16)}${t('左键旋转 · 右键平移 · 滚轮指向缩放','Drag to orbit · Right-drag to pan · Zoom at cursor')}</div>`
}
function heading(team:Team){
  overlay.innerHTML=`<div class="heading small-head">${label(team)}<h2>${team.car}</h2></div>`
}
function syncNumbers(){
  if(lab?.name!=='online')for(const c of s.fleet)c.numbers.apply(c.team,sampleLap(c.team))
  s.changed=true
}
function render(){
  syncNumbers()
  const team=car()
  const modeChanged=document.body.dataset.mode!==s.view
  const teamChanged=dock.querySelector<HTMLElement>('[aria-pressed=true]')?.dataset.car!==team.id
  document.body.dataset.mode=s.view
  document.body.style.setProperty('--team',team.accent)
  document.title=`APEXFORM · ${team.car} · ${t(...modes[s.view])}`
  s.canvas.setAttribute('aria-label',team.full+' '+team.car+t(' 交互模型',' interactive model'))
  stage.classList.toggle('side-panel',['parts','wind','evo'].includes(s.view))
  navigation();renderGarage(dock,team,sampleLap(team).number)
  panel.innerHTML='';panel.scrollTop=0
  heading(team)
  switch(s.view){
    case 'lab':lab?.render();break
    case 'studio':hero(team);stand?.render();break
    case 'parts':renderParts(s);break
    case 'evo':archive??=new Archive(s);archive.render();break
    case 'wind':tunnel??=new Tunnel(s);tunnel.render();break
    case 'compare':compare(s);break
    case 'telemetry':replay??=new Replay(team,syncNumbers);replay.render();break
  }
  if(s.view!=='telemetry'&&s.view!=='lab')tools()
  s.resize();s.changed=true
  if(modeChanged||teamChanged)reveal(modeChanged)
}
function selectLayer(id:string){
  if(!s.kit||!s.solo)return
  s.layer=s.kit.layers.some(l=>l.id===id)&&s.layer!==id?id:''
  if(s.only){
    if(!s.layer)s.only=false
    s.focus(s.active)
  }
  s.changed=true
  renderParts(s)
}
function selectPart(key:Part,layer?:string,point?:Vector3){
  if(lab){lab.tool.select?.(key,point,layer);return}
  if(stand){
    if(stand.wheel||stand.driver||stand.pit)return
    if(key==='cockpit'||key==='halo')stand.view(!stand.wheel)
    else if(key.includes('wing')||key.includes('plates'))stand.wing()
    return
  }
  if((s.view==='studio'||s.view==='parts')&&key==='cockpit'&&['wheel','display'].includes(layer??'')){openWheelInteraction();return}
  if(layer&&s.solo&&s.kit&&s.active===key){selectLayer(layer);return}
  if(s.view==='compare'){
    if(!s.fleet.every(c=>c.specimen(key))){
      toast(t('只有法拉利模型提供 FTM。','Only the Ferrari has a modelled FTM.'))
      return
    }
    s.solo=true;s.ghost=false;s.rotating=false;freeView=false
    s.focus(key);s.setView('hero');comparison.metric='model';comparison.collapsed=false
    render()
    return
  }
  if(key==='ftm'&&!s.car.tail)return
  if(s.view==='evo'){archive?.dispose();archive=undefined}
  if(s.view!=='parts'){s.setMode('parts');freeView=false;s.solo=key==='rear-wing'&&!!wing(car().id)}
  if(key==='ftm'){
    s.setView('hero');freeView=false
    s.solo=false;s.ghost=false;s.targetExplode=0
  }
  const entering=key!==s.active
  s.rotating=false;s.focus(key)
  if(entering&&s.kit&&s.solo){s.targetSplit=.9;camera('hero')}
  render();panel.scrollTop=0
}
function camera(pose:Pose){
  if(tunnel?.wake)tunnel.setWake(false)
  s.setView(pose);freeView=false
  updateTools()
}
function openWheelInteraction(){
  if(stand||busy||opening||tour||!['studio','parts'].includes(s.view))return
  const state={view:s.view,active:s.active,solo:s.solo,ghost:s.ghost,layer:s.layer,only:s.only,
    split:s.split,targetSplit:s.targetSplit,explode:s.explode,targetExplode:s.targetExplode,
    driving:s.driving,angle:s.angle,currentPose:s.currentPose,rotating:s.rotating,
    rig:{...s.rig},desired:{...s.desired}}
  const poseFree=freeView,scroll=panel.scrollTop,aero=s.targetAero,flip=s.car.flip,tail=s.car.tail?.variant
  returnWheel=()=>{
    s.setMode(state.view)
    s.car.flip=flip
    if(tail!==undefined)s.car.tail?.set(tail)
    Object.assign(s,state)
    s.setWing(aero,true)
    freeView=poseFree
    render()
    panel.scrollTop=scroll
  }
  s.setMode('studio')
  render()
  startTest('guide')
}
function closeWheelInteraction(){
  const restore=returnWheel
  returnWheel=undefined
  endTest()
  restore?.()
}
function startTest(view:Scene['test']='car',duel?:Scene['duel'],grid=false,slot=12,laps=1,performance:Scene['performance']='equal'){
  if(stand||s.view!=='studio')return
  freeView=false
  s.explode=s.targetExplode=0
  s.setView('hero')
  stand=new TestStand(s,()=>{freeView=false;updateTools()},duel,grid,slot,laps,performance,()=>{endTest();camera('hero')})
  if(view==='wheel')stand.view(true)
  if(view==='guide')stand.teach(returnWheel?closeWheelInteraction:undefined)
  if(view==='driver'||view==='tcam')stand.seat(view==='tcam')
  if(view==='pit')stand.enterPit()
  updateTools()
}
function endTest(){
  stand?.dispose()
  stand=undefined
}
function openLab(next:LabLaunch){
  void change('lab',car(),undefined,false,next)
}
async function change(mode:Mode,primary=car(),others?:Team[],keepTest=false,launch?:LabLaunch,duel?:Scene['duel'],signal?:AbortSignal){
  if(busy&&!signal)return
  const drive=mode==='studio'&&s.view==='studio'&&primary!==car()&&garageRequest?.signal===signal&&!!signal&&!stand&&!opening&&!tour
  closeTour()
  busy=true
  const again=keepTest&&!!stand&&mode==='studio'
  const test=stand?.mode
  if(mode==='lab'&&!launch)launch=lab?.snapshot()
  lab?.dispose()
  lab=undefined
  returnWheel=undefined
  endTest()
  const different=primary!==car()
  const requested=others??(s.rivals.length?replaceSlot(s.fleet.map(c=>c.team),0,primary).slice(1):
    [teamById(primary.id==='fer'?'rbr':'fer')])
  const lead=teams.find(t=>t.id===launch?.values?.get('lead')&&(t!==primary||launch?.name==='online'))??teams.find(t=>t!==primary)!
  const lineup=mode==='compare'?lineupFor(primary,requested,teams):
    mode==='studio'&&duel&&others?.length?[primary,others[0]]:
    mode==='lab'&&(launch?.name==='chase'||launch?.name==='online')?[primary,lead]:[primary]
  if(lineup.some((team,i)=>s.fleet[i]?.team!==team))document.body.classList.add('busy')
  try{
    await s.setFleet(lineup,signal,drive?c=>c.numbers.apply(c.team,sampleLap(c.team)):undefined,mode==='lab'&&launch?.name==='online')
    if(mode!=='telemetry')seasonGrid()
    if(different&&mode!=='compare')s.setWing(0,true)
    if(mode!=='telemetry'){replay=undefined;sound.stopRadio(true)}
    else if(different)replay=new Replay(primary,syncNumbers,!!replay?.pair)
    if(different||mode!=='evo'){archive?.dispose();archive=undefined}
    if(mode!=='wind'&&tunnel){tunnel.dispose();tunnel=undefined}
    else if(different&&tunnel)tunnel.changeCar()
    if(mode!==s.view||mode==='studio'||mode==='lab'||different&&mode==='evo'){
      if(mode==='compare')Object.assign(comparison,{metric:'lap',expanded:false,collapsed:false})
      s.setMode(mode);freeView=false
    }else if(mode==='compare'&&s.active)s.focus(s.active)
    else if(different&&s.active)s.focus(s.active==='ftm'&&!s.car.tail?'exhaust':s.active)
    if(mode==='lab')lab=new Laboratory(s,launch??{name:'freeze'},openLab)
    render()
    if(again)startTest(test)
  }catch(error){
    if(signal?.aborted)return
    console.error(error)
    toast(t('未能装配赛车，请确认 cars 文件夹完整。','Model unavailable. Check the cars folder.'))
  }finally{
    if(!signal?.aborted){busy=false;document.body.classList.remove('busy')}
  }
}
function setAero(value:number,immediate=false){
  s.setWing(value,immediate);syncWing(s)
  const slider=$<HTMLInputElement>('#wing-travel')
  if(slider){slider.value=String(Math.round(value*100));level(slider,'%')}
  buttons('aero').forEach(b=>mark(b,Number(b.dataset.aero)===value))
}
function setExplode(value:number){
  s.targetExplode=value;s.changed=true
  if(s.active)s.focus(s.active)
  if(s.view==='compare'){syncSeparation(s);return}
  const action=$('[data-do=explode]')
  action.innerHTML=icon('Boxes',17)+(value>.95?t('组装','Assemble'):t('完全拆开','Explode'))
}
function actions(key:string){
  if(key==='simulator'){stand?.releaseAll();openRigDialog($<HTMLDialogElement>('#dialog'));return}
  if(key==='tour'){startTour();return}
  if(key==='opening'){playOpening();return}
  if(key==='freeze'&&stand&&!stand.pit)openLab(stand.freeze())
  if(key==='test')startTest()
  if(key==='pit'){
    if(s.view==='studio')startTest('pit')
    else void change('studio').then(()=>startTest('pit'))
  }
  if(key==='wheel-test')void change('studio').then(()=>startTest('wheel'))
  if(key==='wheel-guide')openWheelInteraction()
  if(key==='end-test'){if(returnWheel)closeWheelInteraction();else if(!stand?.pauseRace()){endTest();camera('hero')}}
  if(key==='engine'&&s.view==='parts'){
    s.solo=true;s.ghost=false;s.rotating=false
    s.focus('v6');s.targetSplit=0
    camera('hero');renderParts(s);panel.scrollTop=0
    return
  }
  if(key==='plate'&&s.plate){
    void change('studio').then(()=>camera('plate'))
    return
  }
  if(key==='add-car'&&s.view==='compare'&&s.fleet.length<maxCars){
    const next=teams.find(o=>!s.fleet.some(c=>c.team===o))!
    void change('compare',car(),[...s.rivals.map(c=>c.team),next])
  }
  if(key==='sheet-size'||key==='sheet-toggle'){
    if(key==='sheet-toggle')comparison.collapsed=!comparison.collapsed
    else {comparison.expanded=comparison.collapsed||!comparison.expanded;comparison.collapsed=false}
    comparisonSheet(s)
  }
  if(key==='wing-slow'){s.toggleWing();syncWing(s)}
  if(key==='wing-flip'||key==='wing-normal'){
    s.car.flip=key==='wing-flip';s.setWing(0,true);renderParts(s);syncWing(s)
  }
  if(key==='spread'){s.targetSplit=s.targetSplit>.95?0:1;s.changed=true;renderParts(s)}
  if(key==='only'&&s.layer){s.only=!s.only;s.focus(s.active);renderParts(s)}
  if(key==='drive'){
    const focus=document.activeElement?.matches('[data-do=drive]')
    const scroll=panel.scrollTop
    s.driving=!s.driving
    renderParts(s);panel.scrollTop=scroll
    if(focus)panel.querySelector<HTMLButtonElement>('[data-do=drive]')?.focus({preventScroll:true})
  }
  if(key==='lang')switchLanguage()
  if(key==='close')void change('studio')
  if(key==='info'){stand?.releaseAll();showCredits()}
  if(key==='share'){stand?.releaseAll();share()}
  if(key==='dismiss')$<HTMLDialogElement>('#dialog').close()
  if(key==='in'||key==='out')s.zoom(key==='in'?1.2:1/1.2)
  if(key==='rotate'||key==='markers'){
    if(key==='rotate'){s.rotating=!s.rotating;freeView=true}
    if(key==='markers'){
      markers=!markers
      if(markers&&(freeView||!['side','hero'].includes(s.currentPose)||s.desired.zoom>1.24))camera('hero')
    }
    updateTools()
  }
  if(key==='home'&&lab){lab.reset();return}
  if(key==='home')camera(s.view==='wind'||s.view==='compare'&&!s.active?'side':'hero')
  if(key==='full'){
    if(document.fullscreenElement)void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(()=>toast(t('浏览器未允许全屏','Fullscreen unavailable')))
  }
  if(key==='solo'||key==='unselect'||key==='ghost'||key==='explode'){
    if(key==='ghost'){s.ghost=!s.ghost;s.solo=false;s.focus(s.active)}
    if(key==='unselect'){s.focus();s.ghost=false;camera(s.view==='compare'?'side':'hero')}
    if(key==='solo'){
      s.solo=!s.solo;s.ghost=false
      if(s.kit&&s.solo){s.targetSplit=.9;camera('hero');panel.scrollTop=0}
      else s.focus(s.active)
    }
    if(key==='explode'){s.solo=false;setExplode(s.targetExplode>.95?0:1)}
    if(s.view==='compare')render()
    else renderParts(s)
    s.changed=true
  }
}
function events(){
  sound.onRadio=(clip,error)=>{
    const note=$('#on-air')
    note.hidden=!clip||!!error
    if(error)toast(t('原声暂时无法播放。可在「关于」中重试或访问原始链接。','Recording unavailable. Retry or open the source in About.'))
    else if(clip)note.textContent=clip==='monaco'?t('历史电台 · 2021 摩纳哥 · 博塔斯','RADIO · MONACO 2021 · BOTTAS'):t('历史电台 · 2020 阿布扎比 · 里卡多','RADIO · ABU DHABI 2020 · RICCIARDO')
  }
  sound.onState=()=>{
    const button=document.querySelector('[data-do=sound]')
    if(button&&button.classList.contains('on')!==(sound.enabled&&!sound.waiting))button.outerHTML=audioButton()
  }
  const resume=(e:Event)=>{
    if(!sound.waiting||(e.target as Element)?.closest?.('[data-do=sound],[data-radio]'))return
    sound.start()
  }
  // Browsers that suspend autoplay resume the queued opening on the first gesture.
  document.addEventListener('click',resume)
  document.addEventListener('pointerdown',resume)
  document.addEventListener('keydown',resume)
  document.addEventListener('click',e=>{
    const b=(e.target as HTMLElement).closest('button')
    if(!b||(busy&&!(garageRequest&&b.dataset.car))||b.dataset.hold||b.dataset.step)return
    const d=b.dataset
    // Selecting an already-current navigation tab must not reload the
    // experiment or tear down a live peer room. Showroom remains the
    // explicit shortcut out of the driving stand.
    if(d.mode===s.view&&b.matches('#bar nav [aria-current="page"]')&&!(s.view==='studio'&&stand))return
    if(d.do==='sound'||d.radio){
      if(d.do==='sound'||!sound.enabled){sound.toggle();navigation()}
      if(d.radio){
        sound.stopRadio()
        sound.start()
        void sound.radio(d.radio==='monaco'?'monaco':'abuDhabi')
      }else {sound.welcome();sound.click('mode')}
      return
    }
    sound.click(d.mode?'mode':d.part||d.layer||['spread','explode','solo','only'].includes(d.do??'')?'lock':'switch')
    if(d.mode)void change(d.mode as Mode)
    if(d.switch){
      const team=teamById(d.switch)
      swapDriver(team);render()
      if(s.view==='studio'&&team===car())rememberCar(team)
    }
    if(d.car)void selectCar(teamById(d.car),true)
    if(d.metric){comparison.metric=d.metric as Metric;comparison.collapsed=false;comparisonSheet(s)}
    if(d.removeCar!==undefined&&s.fleet.length>2){
      const list=s.fleet.map(c=>c.team).filter((_,i)=>i!==Number(d.removeCar))
      void change('compare',list[0],list.slice(1))
    }
    if(d.layer!==undefined)selectLayer(d.layer)
    if(d.part)selectPart(d.part as Part)
    if(d.tail&&s.car.tail){
      const scroll=panel.scrollTop
      s.car.tail.set(Number(d.tail) as TailVariant)
      s.changed=true;renderParts(s);panel.scrollTop=scroll
    }
    if(d.filing)void change('evo').then(()=>archive?.open(d.filing!,Number(d.index)))
    if(d.sample)void change('telemetry').then(()=>replay?.seek(Number(d.sample)))
    if(d.view)camera(d.view as Pose)
    if(b.id==='wake-compare'&&tunnel){tunnel.setWake(!tunnel.wake);freeView=false;updateTools()}
    if(d.aero)setAero(+d.aero)
    if(d.do)actions(d.do)
  })
  stage.addEventListener('change',e=>{
    const el=e.target as HTMLSelectElement
    if(el.id==='lab-team'&&lab)void change('lab',teamById(el.value))
  })
  panel.addEventListener('input',e=>{
    const el=e.target as HTMLInputElement
    if(el.id==='mechanical-rate'){
      s.setMechanicalRate(el.valueAsNumber)
      level(el,'×')
      el.setAttribute('aria-valuetext',el.value+'×')
    }
    if(el.id==='wing-progress'){s.setWing(el.valueAsNumber/100,true);syncWing(s)}
    if(el.id==='split'){
      level(el,'%');s.targetSplit=el.valueAsNumber/100;s.changed=true
      const spread=$('[data-do=spread]')
      if(spread)spread.lastChild!.textContent=s.targetSplit>.95?t('合拢','Reassemble'):t('拆至最大','Fully separate')
    }
    if(el.id==='explode'){level(el,'%');setExplode(el.valueAsNumber/100)}
  })
  overlay.addEventListener('input',e=>{
    const el=e.target as HTMLInputElement
    if(s.view!=='compare'||busy)return
    if(el.id==='wing-travel')setAero(el.valueAsNumber/100,true)
    if(el.id!=='explode')return
    if(s.solo){
      s.solo=false
      const toggle=$('[data-do=solo]')
      if(toggle){mark(toggle,false);toggle.innerHTML=icon('Focus',15)+t('仅看部件','Isolate')}
    }
    setExplode(el.valueAsNumber/100)
  })
  overlay.addEventListener('change',e=>{
    const el=e.target as HTMLSelectElement
    if(s.view!=='compare'||busy)return
    if(el.id==='comparison-part'){
      if(el.value)selectPart(el.value as Part)
      else actions('unselect')
    }
    if(el.hasAttribute('data-compare')){
      const next=replaceSlot(s.fleet.map(c=>c.team),Number(el.dataset.compare),teamById(el.value))
      void change('compare',next[0],next.slice(1))
    }
  })
  $('#dialog').onclick=e=>{if(e.target===$('#dialog'))$<HTMLDialogElement>('#dialog').close()}
  document.onfullscreenchange=()=>{if(s.view!=='telemetry')updateTools()}
  document.addEventListener('keydown',e=>{
    if(s.showroomSwitching&&e.key==='Escape'){s.skipShowroomSwap();e.preventDefault();return}
    if(opening||tour||busy||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return
    if(stand?.pauseKey(e))return
    if(stand&&e.key==='Escape'){if(returnWheel)closeWheelInteraction();else if(stand.guide)stand.closeGuide();else actions('end-test');return}
    if(e.code==='KeyF'&&stand&&!stand.pit&&!e.repeat&&!(e.target as HTMLElement).matches('input,select,textarea')){
      e.preventDefault();actions('freeze');return
    }
    if(stand?.key(e))return
    if(lab?.tool.key?.(e)){e.preventDefault();return}
    if(e.key==='Escape'&&s.view!=='studio'){if((s.view==='parts'||s.view==='compare')&&s.active)actions('unselect');else void change('studio');return}
    if((e.target as HTMLElement).matches('input,select,textarea,button,summary'))return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      const next=teams[(teams.indexOf(car())+(e.key==='ArrowLeft'?-1:1)+teams.length)%teams.length]
      void selectCar(next)
    }
    if(e.key==='0')actions('home')
    if(e.key==='='||e.key==='+')s.zoom(1.2)
    if(e.key==='-')s.zoom(1/1.2)
  })
  s.onMove=()=>{if(!freeView||$('.tools .on[data-do=rotate]')){freeView=true;if(s.view!=='telemetry')updateTools()}}
  s.onFrame=(dt,elapsed)=>{if(opening)return opening.tick(Math.min(elapsed,.12));if(tour)return tour.tick(Math.min(elapsed,.09));replay?.tick(dt);return lab?.tool.tick?.(dt)??stand?.tick(dt)??tunnel?.tick(dt)??false}
  s.onDraw=()=>{lab?.tool.draw?.();stand?.guide?.draw();markersPosition();if(s.view==='parts'&&s.active==='rear-wing')syncWing(s)}
}

function share(){
  const dialog=$<HTMLDialogElement>('#dialog')
  const {view:mode}=s,team=car(),[second,...extra]=s.rivals
  const other=second&&sampleLap(second.team)
  const driver=sampleLap(team).number
  const url=sceneLink({team:team.id,mode,tour:tour?.page,lab:lab?.snapshot(),test:stand?.mode,duel:stand?.level,grid:stand?.grid,slot:stand?.slot,laps:stand?.raceLaps,performance:stand?.performance,route:stand?currentRoute():undefined,part:s.active,pose:s.currentPose,solo:s.solo,ghost:s.ghost,
    split:Math.round(100*s.targetSplit),layer:s.layer,only:s.only,
    language:document.documentElement.lang,round:round.slug,driver:driver===team.no?undefined:driver,
    extra:extra.map(c=>c.team.id),extraDrivers:extra.map(c=>sampleLap(c.team).number===c.team.no?undefined:sampleLap(c.team).number),
    metric:comparison.metric,secondary:second?.team.id,rivalDriver:other?.number===second?.team.no?undefined:other?.number,
    explode:Math.round(100*s.targetExplode),aero:Math.round(100*s.targetAero),conventional:!s.car.flip,
    date:s.active==='ftm'&&s.car.tail?tailDates[s.car.tail.variant]:undefined,
    pair:!!replay?.pair,time:replay?.time,...tunnel?.settings,...archive?.reference})
  dialog.innerHTML=`<div class="modal share-modal"><div class="panel-title"><h2>${t('分享当前视图','Share this view')}</h2>${keyButton('dismiss',t('关闭','Close'),'X')}</div>
    <h3>${team.car} · ${t(...modes[mode])}${s.active?' · '+nameOf(s.active):''}</h3>
    <p>${t('任何拿到链接的人都能在浏览器打开。保留车队、场景与主要设置，视角采用选中的预设。','Anyone with the link can open the public site. It keeps the team, scene, main settings and selected camera preset.')}</p>
    <input id="share-url" aria-label="${t('公开链接','Public link')}" readonly>
    <div class="part-actions"><button class="soft" id="copy-link">${icon('Copy',15)}${t('复制链接','Copy link')}</button><a class="plain" href="${url}" target="_blank" rel="noopener noreferrer">${t('新标签页查看','Open in new tab')}</a></div>
    <small id="copy-status" role="status"></small></div>`
  const input=$<HTMLInputElement>('#share-url')
  input.value=url;input.onfocus=()=>input.select()
  $('#copy-link').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(url)
      $('#copy-link').innerHTML=icon('Check',15)+t('已复制','Copied')
    }catch{
      input.focus();input.select()
      $('#copy-status').textContent=t('链接已选中，可按 Ctrl+C 或长按复制。','Press Ctrl+C or touch and hold to copy the link.')
    }
  }
  dialog.showModal()
  dialog.scrollTop=0
}
const route=()=>readScene(location.hash,teams.map(o=>o.id),parts)
async function openScene(scene:Scene){
  const team=teamById(scene.team),second=scene.secondary?teamById(scene.secondary):undefined
  document.documentElement.lang=scene.language??'zh-CN'
  // Older Monza replay links omitted the round. Keep substitute-specific
  // links playable without treating them as season driver selections.
  const archived=scene.mode==='telemetry'&&((team.id==='rbr'&&scene.driver===30)||(team.id==='vca'&&scene.driver===22))
  chooseRound(scene.round??(archived?'italy':undefined))
  if(scene.mode!=='telemetry')seasonGrid()
  setDriver(team,scene.driver)
  if(second)setDriver(second,scene.rivalDriver)
  replay=undefined
  const others=second?[second,...(scene.extra??[]).map(teamById)]:undefined
  others?.slice(1).forEach((c,i)=>setDriver(c,scene.extraDrivers?.[i]))
  await change(scene.mode,team,others,false,scene.lab,scene.duel)
  if(car()!==team||s.view!==scene.mode)return
  if(scene.mode==='parts'){
    if(scene.part==='ftm'&&!s.car.tail)scene.part='exhaust'
    if(scene.part==='ftm')s.car.tail?.set(tailVariant(scene.date??''))
    s.targetExplode=(scene.explode??(scene.part==='ftm'?0:58))/100
    s.solo=!!scene.solo&&!!scene.part
    s.ghost=!!scene.ghost&&!s.solo
    s.car.flip=!(scene.conventional&&scene.part==='rear-wing')
    s.focus(scene.part as Part|undefined)
    if(s.kit&&s.solo){
      s.targetSplit=(scene.split??0)/100
      s.layer=s.kit.layers.find(l=>l.id===scene.layer)?.id??''
      s.only=!!s.layer&&!!scene.only
      // Reframe even when the link clears an isolated component. Its
      // close-up magnification would otherwise carry over to the whole kit.
      s.focus(s.active)
    }
    s.setWing((scene.aero??0)/100,true)
    renderParts(s)
  }else if(scene.mode==='telemetry'){
    const data=new Replay(team,syncNumbers,scene.pair)
    replay=data;data.render()
    data.seek(scene.time??0)
  }else if(scene.mode==='evo'&&scene.date)archive?.openDate(scene.date,scene.row??0)
  else if(scene.mode==='wind'){
    if(scene.aero)setAero(scene.aero>=50?1:0)
    tunnel?.configure(scene.airspeed,scene.density,scene.band,scene.colours,scene.fan,scene.fog,scene.thin,scene.pace,scene.wake)
    updateTools()
  }else if(scene.mode==='compare'){
    const key=scene.part as Part|undefined
    const part=key&&s.fleet.every(c=>c.specimen(key))?key:undefined
    s.targetExplode=(scene.explode??0)/100
    s.solo=!!part&&!!scene.solo
    s.ghost=false
    s.focus(part);s.setView(scene.pose??'side')
    s.setWing((scene.aero??0)/100,true)
    Object.assign(comparison,{metric:scene.metric??'lap',collapsed:false,expanded:false})
    render()
  }
  if(scene.mode==='studio'&&scene.tour&&!scene.test){startTour(scene.tour);return}
  if(scene.mode==='studio'&&scene.test){
    if(scene.route)selectRoute(scene.route)
    startTest(scene.test,scene.duel,scene.grid,scene.slot,scene.laps,scene.performance)
  }
  if(scene.pose&&scene.mode!=='lab'&&scene.mode!=='evo'&&scene.mode!=='compare')camera(scene.pose)
}
async function main(){
  const scene=route()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  sound.prepareRadio()
  const saved=lastCar()
  const team=scene?teamById(scene.team):saved.team
  if(!scene)setDriver(team,saved.number)
  let language='zh-CN'
  try{if(localStorage.getItem('pitlens-language')==='en')language='en'}catch{}
  document.documentElement.lang=scene?(scene.language??'zh-CN'):language
  const loader=$('#loading')
  $('#load-brand').innerHTML=logo
  const film=!scene&&!reduced?new IntroFilm(loader,sound.enabled,team.pu):undefined
  const fixtures=film?loadFixtures().catch(error=>{console.warn('Opening tools unavailable',error)}):undefined
  if(film)$('#load-skip').textContent=t('跳过','Skip')
  function stage(n:number,label:string){
    $('#load-step').textContent=label
    loader.dataset.step=String(n)
  }
  stage(1,t('准备展厅','Preparing studio'))
  // Let the first paint precede shader and environment setup.
  await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
  if(film)document.body.classList.add('launching')
  s=new Studio($('#viewer'),team)
  stage(2,t('读取赛车与流场','Loading car and flow'))
  await s.init(selectPart,()=>stage(3,t('装配零部件','Assembling components')))
  setupGlass()
  events()
  if(scene)await openScene(scene)
  else render()
  window.addEventListener('hashchange',()=>{
    if(location.hash.startsWith('#remote/')){location.reload();return}
    const next=route()
    if(next&&!busy)void openScene(next)
  })
  const completeLoading=(preserveTail=false)=>{
    if(loader.classList.contains('ready'))return
    stage(4,t('装配完成','Ready'))
    loader.classList.add('ready')
    loader.querySelector<HTMLButtonElement>('#load-skip')!.hidden=true
    loader.classList.remove('skip-visible')
    const tail=film?.dispose(preserveTail)
    window.setTimeout(()=>loader.remove(),650)
    const welcome=()=>{sound.welcome();if(sound.waiting)navigation()}
    if(tail)void tail.then(finished=>{if(finished)welcome();else if(sound.waiting)navigation()})
    else welcome()
  }
  if(film){
    const model=await fixtures
    if(model)playOpening({model,film,done:completeLoading})
    else{playOpening();s.draw();completeLoading()}
  }else{
    s.draw()
    completeLoading()
    if(reduced)loader.remove()
  }
  if(local){
    const check=()=>void sync(changed=>archive?.notify(changed))
    check();setInterval(()=>{if(!document.hidden)check()},15*60*1000)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
  }
}
if(location.hash.startsWith('#remote/'))remote()
else main().catch(e=>{
  console.error(e)
  $('#loading').classList.add('load-error')
  $('#load-step').textContent=t('模型加载失败，请用支持 WebGL 2 的浏览器打开，并保留同级 cars 文件夹。','Open in a WebGL 2 browser with the cars folder next to the page.')
})
