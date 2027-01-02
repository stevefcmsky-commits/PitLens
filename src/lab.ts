import {Incident} from './incident'
import {Crew} from './crew'
import {Manufacture} from './manufacture'
import {Garage} from './garage'
import {Chase} from './chase'
import {OnlineRace} from './online-race'
import {Photo} from './photo'
import {teams} from './teams'
import {teamName,t,icon,keyButton,level,$} from './ui'
import {Freeze} from './freeze'
import type {LabShell,LabLaunch,Experiment} from './lab-view'
import type {Studio} from './studio'
import {params} from './lab-view'

type Tool={title:[string,string],icon:Parameters<typeof icon>[0],create:new (shell:LabShell,config:URLSearchParams)=>Experiment}
const tools:Record<string,Tool>={
  online:{title:['联机对决','Online race'],icon:'Flag',create:OnlineRace},
  freeze:{title:['时间冻结','Freeze'],icon:'Timer',create:Freeze},
  photo:{title:['摄影棚','Photo'],icon:'Camera',create:Photo},
  chase:{title:['双车追逐','Slipstream'],icon:'Wind',create:Chase},
  setup:{title:['自由调校','Setup'],icon:'Gauge',create:Garage},
  incident:{title:['故障模拟','Damage'],icon:'Flag',create:Incident},
  build:{title:['整车装配','Assembly'],icon:'Boxes',create:Manufacture},
  phone:{title:['手机方向盘','Controller'],icon:'Gauge',create:Crew},
  engineer:{title:['工程师席','Pit wall'],icon:'Radio',create:Crew}
}

export class Laboratory{
  readonly tool:Experiment
  name:string
  private strip=document.createElement('div')
  private deck=document.createElement('section')
  private stage=$('#stage')
  private events=new AbortController()
  constructor(private s:Studio,launch:LabLaunch,show:(next:LabLaunch)=>void){
    const stage=this.stage
    this.name=Object.hasOwn(tools,launch.name)?launch.name:'freeze'
    stage.dataset.experiment=this.name
    this.strip.id='lab-strip'
    this.deck.id='lab-deck'
    stage.append(this.strip,this.deck)
    const shell={s,deck:this.deck,stage,hud:$('#overlay'),panel:$('#panel'),show}
    this.tool=new tools[this.name].create(shell,launch.values??new URLSearchParams())
    const {signal}=this.events
    stage.addEventListener('click',e=>{
      const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button')
      if(!b)return
      const {act,value,experiment}=b.dataset
      if(experiment&&this.name!==experiment){
        if(this.tool instanceof Crew&&(experiment==='phone'||experiment==='engineer')){this.name=stage.dataset.experiment=experiment;this.tool.change(experiment);this.render()}
        else show({name:experiment})
      }
      if(act)this.tool.act(act,value??'')
    },{signal})
    const adjust=(e:Event)=>{
      const el=e.target as HTMLInputElement
      if(el.id==='lab-menu'&&e.type==='change'&&el.value!==this.name){this.strip.querySelector<HTMLButtonElement>('[data-experiment="'+el.value+'"]')?.click();return}
      if(!el.dataset.dial)return
      if(el.type==='range'&&el.parentElement?.matches('.range'))level(el,el.dataset.unit??'')
      this.tool.input?.(el.dataset.dial,el.value,e.type==='change')
    }
    stage.addEventListener('input',adjust,{signal})
    stage.addEventListener('change',adjust,{signal})
    s.onReset=()=>this.reset()
  }
  reset(){
    if(this.tool.reset)this.tool.reset()
    else this.s.setView('hero')
  }
  render(){
    const s=this.s
    this.strip.innerHTML=`<div class="lab-car"><i></i><select id="lab-team" aria-label="${t('选择赛车','Select a car')}">${teams.map(team=>`<option value="${team.id}" ${s.car.team===team?'selected':''}>${team.car} · ${teamName(team)}</option>`).join('')}</select>${icon('ChevronDown',14)}</div>
    <div class="lab-tabs" role="group" aria-label="${t('选择实验','Choose an experiment')}">
      ${Object.entries(tools).map(([name,item])=>`<button data-experiment="${name}" aria-pressed="${name===this.name}">${icon(item.icon,16)}${t(...item.title)}</button>`).join('')}
    </div>
    <label class="lab-menu">${icon('ChevronDown',15)}<select id="lab-menu" aria-label="${t('全部实验','All tools')}">${Object.entries(tools).map(([key,tool])=>`<option value="${key}" ${key===this.name?'selected':''}>${t(...tool.title)}</option>`).join('')}</select></label>
    <div class="lab-utilities">${keyButton('home',t('重置镜头','Reset camera'),'RotateCcw')}${document.fullscreenEnabled?keyButton('full',t('全屏切换','Toggle fullscreen'),document.fullscreenElement?'Minimize':'Maximize'):''}</div>`
    this.strip.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
    document.title='APEXFORM · '+s.car.team.car+' · '+t(...tools[this.name].title)
    this.tool.render()
    this.s.changed=true
  }
  snapshot():LabLaunch{return {name:this.name,values:params(this.tool.settings())}}
  dispose(){
    this.events.abort()
    const s=this.s
    this.tool.dispose()
    this.strip.remove();this.deck.remove()
    delete this.stage.dataset.experiment
    s.onReset=undefined
    s.beforeRender=undefined
    s.renderLab=undefined
    s.car.roll(0);s.car.steer(0);s.setWing(0,true)
    s.explode=s.targetExplode=0
    s.angle=0;s.rotating=false
    s.changed=true
  }
}
