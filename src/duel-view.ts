import {Bench} from './bench'
import {DrivePath} from './drive-path'
import {Duel} from './duel'
import {levels,type Level} from './race-line'
import type {Practice} from './practice'
import type {Studio} from './studio'
import {t} from './ui'
import {sound} from './sound'

const names=(level:Level)=>level==='club'?t('入门','Club'):level==='sport'?t('竞技','Sport'):t('专业','Pro')
const clock=(s:number)=>Math.floor(s/60)+':'+(s%60).toFixed(2).padStart(5,'0')

export class DuelView{
  readonly game:Duel
  private root=document.createElement('section')
  private car
  private shadow
  private rank:HTMLElement
  private gap:HTMLElement
  private call:HTMLElement
  private bar:HTMLElement
  private elapsed=0
  private hits=0
  private alert=0
  constructor(s:Studio,private practice:Practice,player:Bench,level:Level,retry:(pace:Level)=>void){
    const car=this.car=s.rivals[0]
    const front=car.specimen('front-wheels')!.center,rear=car.specimen('rear-wheels')!.center
    const p=new DrivePath(rear.x-front.x,rear.x,2*Math.abs(front.z),2*Math.abs(rear.z))
    const b=new Bench(car.team.id,p)
    b.dynamics.compound=car.compound??'soft'
    const game=this.game=practice.duel=new Duel(player,b,level)
    this.shadow=s.shadow.clone()
    s.scene.add(this.shadow,car.root)
    this.root.className='duel-hud'
    this.root.dataset.state='grid'
    this.root.innerHTML=`<div class="duel-row"><strong></strong><span>${car.team.car}</span><b></b></div>
      <div class="duel-progress"><i></i></div><div class="duel-call"></div>
      <div class="duel-select">${levels.map(l=>`<button data-level="${l}" aria-pressed="${l===level}">${names(l)}</button>`).join('')}</div>
      <button class="duel-retry">${t('再跑一圈','Race again')}　↻</button>`
    this.root.onclick=e=>{
      const button=(e.target as HTMLElement).closest('button')
      if(button)retry(button.dataset.level as Level||game.level)
    }
    this.rank=this.root.querySelector('strong')!
    this.gap=this.root.querySelector('b')!
    this.call=this.root.querySelector('.duel-call')!
    this.bar=this.root.querySelector('i')!
    document.getElementById('stage')!.append(this.root)
    this.paint()
    this.position()
  }
  private paint(){
    const g=this.game,a=g.player
    const state=g.result?'done':g.started?'race':'grid'
    this.root.dataset.state=state
    this.rank.textContent=(g.result?g.result==='won':g.gap<0)?'P1':'P2'
    this.gap.textContent=(g.gap>=0?'+':'−')+Math.abs(g.gap).toFixed(1)+' m'
    this.bar.style.transform='scaleX('+Math.max(0,Math.min(1,g.timer.number-1+g.timer.progress/g.line.course.lap))+')'
    const slow=a.speed>g.hint+8
    const warning=this.alert>0||slow
    this.call.classList.toggle('warn',state==='race'&&warning)
    if(g.result){
      const title=g.result==='won'?t('胜出','WIN'):g.result==='lost'?t('对手胜出','P2'):g.result==='out'?t('未完赛','DNF'):t('救援退赛','Recovered')
      this.rank.textContent=title
      this.gap.textContent=clock(g.result==='won'?g.playerTime:g.result==='lost'?g.rivalTime:g.time)
      this.call.textContent=names(g.level)+'  ·  '+g.hits+t(' 次接触',' contacts')+'  ·  +'+g.penalty+' s'
    }else if(!g.started){
      this.call.textContent=t('一圈定胜负 · 踩油门发车','One lap · Throttle to start')
    }else{
      const cue=this.alert>0?t('接触','Contact'):g.passingSide>0?t('左侧有车','Car left'):g.passingSide<0?t('右侧有车','Car right'):
        slow?t('刹车','Brake'):a.dynamics.draft>.18?t('尾流加速','Slipstream'):t('第 ','S')+g.timer.sector+t(' 段','')
      this.call.textContent=cue+(slow?'  ↓ '+Math.round(g.hint)+' km/h':'  ·  '+clock(g.time))+(g.penalty?'  +'+g.penalty+'s':'')
    }
  }
  private position(){
    const b=this.game.rival,p=this.practice.path,q=b.dynamics.path
    const root=this.car.root
    root.position.set(q.x-p.x,0,q.z-p.z)
    root.rotation.y=q.heading
    this.shadow.position.set(root.position.x,-.005,root.position.z)
    this.shadow.rotation.z=q.heading
    root.visible=this.shadow.visible=Math.hypot(q.x-p.x,q.z-p.z)<410
    if(root.visible){
      this.car.steer(b.steer)
      for(const {pivot,spin,radius} of this.car.wheels){
        const {x,z}=pivot.position
        spin.rotation.z=(spin.rotation.z+b.dynamics.tyres[(x<0?0:2)+(z>0?0:1)].travel/radius)%(2*Math.PI)
      }
    }
  }
  step(dt:number){
    const g=this.game
    if(g.result)return
    g.step(dt)
    this.position()
    this.elapsed+=dt;this.alert-=dt
    if(this.hits!==g.hits){this.hits=g.hits;this.alert=.65;sound.click('lock')}
    if(this.elapsed>.075||g.result||g.started&&this.root.dataset.state==='grid'){this.paint();this.elapsed=0}
    if(g.result){sound.stopEngine();sound.click(g.result==='won'?'lock':'mode')}
  }
  recover(){this.game.finish('recovered');sound.stopEngine();this.paint()}
  dispose(){
    this.game.player.dynamics.draft=0
    this.root.remove()
    this.practice.duel=undefined
    this.shadow.removeFromParent()
    const c=this.car
    c.root.removeFromParent();c.root.visible=true
    c.root.position.set(0,0,0);c.root.rotation.y=0
    c.roll(0);c.steer(0)
  }
}
