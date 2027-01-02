import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type {Group} from 'three'
import models from '../assets/field.glb'
import {GridRace} from './grid-race'
import {classify,entryBadge,teamPoints,type PerformanceMode} from './race-roster'
import {sampleLap} from './telemetry'
import {teamById} from './teams'
import {sceneLink} from './scene-link'
import {trackEditor} from './track-editor'
import {trackSeed} from './custom-track'
import type {Route} from './course'
import {gridModel,rollGrid,type GridModel} from './grid-visual'
import {Bench} from './bench'
import {DrivePath} from './drive-path'
import {carRailFootprint} from './guardrail-model'
import {Duel} from './duel'
import {levels,type Level} from './race-line'
import type {Practice} from './practice'
import type {Studio} from './studio'
import {t} from './ui'
import {sound} from './sound'

const names=(level:Level)=>level==='club'?t('入门','Club'):level==='sport'?t('竞技','Sport'):t('专业','Pro')
const description=(level:Level)=>level==='club'?t('宽松制动与较慢起步','Wider braking margin & slower reactions'):level==='sport'?t('主动超车与防守','Active passing & defending'):t('快速起步、晚刹与反击','Fast starts, late braking & counterattacks')
const clock=(s:number)=>Math.floor(s/60)+':'+(s%60).toFixed(2).padStart(5,'0')

let field:Promise<Group>|undefined
export class DuelView{
  private pack:GridModel[]=[]
  private grid?:GridRace
  private countdown?:HTMLButtonElement
  private editor?:HTMLDialogElement
  private frames=0
  private disposed=false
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
  constructor(s:Studio,private practice:Practice,player:Bench,level:Level,retry:(pace:Level,slot?:number,laps?:number,performance?:PerformanceMode)=>void,grid=false,slot=12,laps=1,performance:PerformanceMode='equal',onStart?:()=>void){
    const car=this.car=s.rivals[0]
    const front=car.specimen('front-wheels')!.center,rear=car.specimen('rear-wheels')!.center
    const p=new DrivePath(rear.x-front.x,rear.x,2*Math.abs(front.z),2*Math.abs(rear.z))
    p.railShape=carRailFootprint(car)
    const b=new Bench(car.team.id,p)
    b.dynamics.compound=car.compound??'soft'
    const game=this.game=practice.duel=grid
      ?new GridRace(player,b,level,s.car.team.id,slot,{laps,performance,number:sampleLap(s.car.team).number}):new Duel(player,b,level)
    this.shadow=s.shadow.clone()
    if(game instanceof GridRace)this.grid=game
    else {car.showRacer(true);s.scene.add(this.shadow,car.root)}
    this.root.className='duel-hud'
    this.root.dataset.state='grid'
    this.root.innerHTML=`<div class="duel-row"><strong></strong><span>${grid?' / 22':car.team.car}</span><b></b></div>
      <div class="duel-progress"><i></i></div><div class="duel-call"></div>
      <div class="duel-select">${levels.map(l=>`<button data-level="${l}" aria-pressed="${l===level}" title="${description(l)}">${names(l)}</button>`).join('')}</div>
      <button class="duel-retry">${t('再跑一圈','Race again')}　↻</button>`
    if(game instanceof GridRace){
      const options=document.createElement('div');options.className='race-options'
      options.innerHTML=`<label>${t('圈数','LAPS')} <select data-race-laps aria-label="${t('比赛圈数','Race laps')}">${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${i+1===laps?'selected':''}>${i+1}</option>`).join('')}</select></label><label>${t('性能','PERFORMANCE')} <select data-race-performance aria-label="${t('赛车性能','Car performance')}"><option value="equal" ${performance==='equal'?'selected':''}>${t('均衡','Equalized')}</option><option value="reference" ${performance==='reference'?'selected':''}>${t('排位参考','Qualifying-based')}</option></select></label>`
      this.root.append(options)
      const route=game.line.course.route
      const track=document.createElement('div');track.className='race-track-choice';track.innerHTML=`<label><span></span><input aria-label="${t('赛道编号','Circuit ID')}" type="number" min="10000" max="99999" value="${route.seed}"></label><button data-race-track>${t('自建','Custom')}</button><button data-race-shuffle>${t('随机','Shuffle')}</button>`
      track.querySelector('span')!.textContent=route.design?.name??t('赛道','CIRCUIT')
      this.root.append(track)
      const selectTrack=(r:Route)=>{const hash=new URL(sceneLink({team:s.car.team.id,mode:'studio',secondary:car.team.id,test:'driver',driver:game.playerNumber,route:r,duel:level,grid:true,slot:game.start,laps,performance,language:document.documentElement.lang})).hash;if(location.hash===hash)window.dispatchEvent(new HashChangeEvent('hashchange'));else location.hash=hash}
      track.querySelector<HTMLInputElement>('input')!.onchange=e=>{const seed=Number((e.target as HTMLInputElement).value);if(Number.isInteger(seed)&&seed>=10000&&seed<=99999)selectTrack({profile:'circuit',seed})}
      track.querySelector<HTMLButtonElement>('[data-race-shuffle]')!.onclick=e=>{e.stopPropagation();selectTrack({profile:'circuit',seed:10000+Math.floor(Math.random()*90000)})}
      track.querySelector<HTMLButtonElement>('[data-race-track]')!.onclick=e=>{e.stopPropagation();if(!this.editor?.open)this.editor=trackEditor(route.design,d=>selectTrack({profile:'circuit',seed:trackSeed(d),design:d}))}
      options.querySelector<HTMLSelectElement>('[data-race-laps]')!.onchange=e=>retry(level,game.start,+(e.target as HTMLSelectElement).value,performance)
      options.querySelector<HTMLSelectElement>('[data-race-performance]')!.onchange=e=>retry(level,game.start,laps,(e.target as HTMLSelectElement).value as PerformanceMode)
      const standings=document.createElement('ol');standings.className='race-classification';standings.setAttribute('aria-label',t('比赛排名','Race standings'));this.root.append(standings)
      const points=document.createElement('section');points.className='race-team-points';points.hidden=true;this.root.append(points)
      const select=document.createElement('select')
      select.setAttribute('aria-label',t('发车位置','Grid position'))
      for(let i=1;i<=22;i++)select.add(new Option('P'+i,String(i),false,i===game.start))
      select.onchange=()=>retry(level,+select.value,laps,performance)
      this.root.querySelector('.duel-select')!.prepend(select)
      const button=this.countdown=document.createElement('button')
      button.textContent=t('装配车阵…','Loading grid…')
      button.disabled=true;button.className='grid-lights'
      this.root.append(button)
      field??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(models.buffer,'').then(g=>g.scene)
      field.then(template=>{
        if(this.disposed)return
        for(const d of game.drivers){
          const group=template.getObjectByName(d.id)!.clone() as Group
          const shade=s.shadow.clone()
          shade.position.set(0,-.005,0)
          group.add(shade)
          this.pack.push(gridModel(group,d.id,d.number));s.scene.add(group)
        }
        this.position()
        button.disabled=false
        button.textContent=t('启动发车灯','Start lights')
        this.root.dataset.cars=String(this.pack.length+1)
        this.root.dataset.wheels=String(this.pack.reduce((count,m)=>count+m.wheels.length,0))
        s.changed=true
      }).catch(()=>{button.textContent=t('加载失败 · 重新发车','Load failed · Restart');field=undefined})
    }
    this.root.onclick=e=>{
      const button=(e.target as HTMLElement).closest('button')
      if(button&&button===this.countdown){onStart?.();this.grid!.arm();return}
      if(button)retry(button.dataset.level as Level||level,undefined,laps,performance)
    }
    this.rank=this.root.querySelector('strong')!
    this.gap=this.root.querySelector('b')!
    this.call=this.root.querySelector('.duel-call')!
    this.bar=this.root.querySelector('i')!
    document.getElementById('stage')!.append(this.root)
    this.paint()
    this.position()
  }
  ready(gas:number){
    if(!this.grid)return true
    const g=this.grid,el=this.countdown!
    if(g.green)return true
    const ok=g.ready(gas)
    if(!g.lights)return false
    if(ok){el.hidden=true;this.paint();return true}
    if(this.frames!==g.red){
      this.frames=g.red;sound.click('switch')
      el.textContent='● '.repeat(g.red)+'○ '.repeat(5-g.red)
      el.classList.add('armed')
      this.root.querySelector<HTMLElement>('.duel-select')!.style.display='none'
    }
    if(g.penaltyStart)this.call.textContent=t('抢跑　+3 秒','Jump start　+3 s')
    else this.call.textContent=t('等灯灭，再踩油门','Wait for lights out')
    return false
  }
  private paint(){
    const g=this.game,a=g.player
    const state=g.result?'done':g.started?'race':'grid'
    this.root.dataset.state=state
    this.rank.textContent=(g.result?g.result==='won':g.gap<0)?'P1':'P2'
    if(this.grid)this.rank.textContent='P'+this.grid.rank
    this.gap.textContent=(g.gap>=0?'+':'−')+Math.abs(g.gap).toFixed(1)+' m'
    this.bar.style.transform='scaleX('+Math.max(0,Math.min(1,(g.timer.number-1+g.timer.progress/g.line.course.lap)/(this.grid?.laps??1)))+')'
    if(this.grid){
      const grid=this.grid,progress=(g.timer.number-1)*g.line.course.lap+g.timer.progress
      this.root.querySelector('.duel-row span')!.textContent=' / 22 · L'+Math.min(grid.laps,g.timer.number)+'/'+grid.laps
      this.root.dataset.laps=String(grid.laps)
      const rows=classify([{id:grid.playerTeam,number:grid.playerNumber,label:'YOU',progress,finish:Number.isFinite(g.playerTime)?g.playerTime-g.penalty:null,penalty:g.penalty},...grid.drivers.map(d=>({id:d.id,number:d.number,label:'AI',progress:d.at,finish:Number.isFinite(d.finish)?d.finish:null,penalty:0,compound:d.tyres.compound,wear:d.tyres.wear,pit:d.tyres.phase,stops:d.tyres.stops}))])
      const points=teamPoints(rows),teamList=this.root.querySelector<HTMLElement>('.race-team-points')!
      teamList.hidden=!points
      if(points)teamList.innerHTML='<header>'+t('车队积分 · 模拟赛','TEAM POINTS · SIMULATED RACE')+'</header>'+points.map((r,i)=>`<div><span>${i+1} ${teamById(r.id).name}</span><b>${Number(r.points.toFixed(2))}</b></div>`).join('')
      const list=this.root.querySelector('.race-classification')!
      list.innerHTML=rows.map((r,i)=>`<li class="${r.label==='YOU'?'you':''}"><span>${i+1}  #${r.number} ${r.id.toUpperCase()}</span><b title="${r.compound??r.label}${r.wear!==undefined?` · ${Math.round(r.wear*100)}% wear · ${r.stops??0} stops`:''}">${entryBadge(r)}</b><small>${r.finish!==null?clock(r.finish+r.penalty):'L'+Math.max(1,Math.min(grid.laps,1+Math.floor(r.progress/g.line.course.lap)))}</small></li>`).join('')
    }
    const slow=a.speed>g.hint+8
    const warning=this.alert>0||slow
    this.call.classList.toggle('warn',state==='race'&&warning)
    if(g.result){
      const title=g.result==='won'?t('胜出','WIN'):g.result==='lost'?t('对手胜出','P2'):g.result==='out'?t('未完赛','DNF'):t('救援退赛','Recovered')
      if(this.grid&&Number.isFinite(g.playerTime)){
        this.gap.textContent=clock(g.playerTime);this.call.textContent=t('完赛　','Finish　')+'P'+this.grid.start+' → P'+this.grid.rank+'　+'+g.penalty+' s';return
      }
      this.rank.textContent=title
      this.gap.textContent=clock(g.result==='won'?g.playerTime:g.result==='lost'?g.rivalTime:g.time)
      this.call.textContent=names(g.level)+'  ·  '+g.hits+t(' 次接触',' contacts')+'  ·  +'+g.penalty+' s'
    }else if(!g.started){
      this.call.textContent=this.grid?t('发车位　/　对手难度','Grid　/　Difficulty'):t('一圈定胜负 · 踩油门发车','One lap · Throttle to start')
    }else{
      const cue=this.alert>0?t('接触','Contact'):g.passingSide>0?t('左侧有车','Car left'):g.passingSide<0?t('右侧有车','Car right'):
        slow?t('刹车','Brake'):a.dynamics.draft>.18?t('尾流加速','Slipstream'):t('第 ','S')+g.timer.sector+t(' 段','')
      this.call.textContent=cue+(slow?'  ↓ '+Math.round(g.hint)+' km/h':'  ·  '+clock(g.time))+(g.penalty?'  +'+g.penalty+'s':'')
    }
  }
  private position(){
    if(this.grid){
      const p=this.practice.path
      let rolling=0
      for(let i=0;i<this.pack.length;i++){
        const model=this.pack[i],group=model.root,d=this.grid.drivers[i],q=d.car.dynamics.path
        group.position.set(q.x-p.x,0,q.z-p.z)
        group.rotation.y=q.heading
        group.visible=group.position.lengthSq()<320**2
        rolling+=rollGrid(model,d)
      }
      this.root.dataset.rollingWheels=String(rolling)
      return
    }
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
  checkpoint(){return {elapsed:this.elapsed,hits:this.hits,alert:this.alert,spin:this.car.wheels.map(w=>w.spin.rotation.z)}}
  restoreCheckpoint(saved:ReturnType<DuelView['checkpoint']>){
    this.elapsed=saved.elapsed;this.hits=saved.hits;this.alert=saved.alert
    this.position();this.car.wheels.forEach((w,i)=>w.spin.rotation.z=saved.spin[i]);this.paint()
  }
  postponeStart(ms:number){if(this.grid&&!this.grid.green)this.grid.lights?.postpone(ms)}
  recover(){this.game.finish('recovered');sound.stopEngine();this.paint()}
  dispose(){
    this.game.player.dynamics.draft=0
    this.root.remove()
    this.practice.duel=undefined
    this.disposed=true
    if(this.editor?.open)this.editor.close()
    for(const model of this.pack){model.racer?.dispose();model.root.removeFromParent()}
    this.shadow.removeFromParent()
    const c=this.car
    c.clearRacer();c.root.removeFromParent();c.root.visible=true
    c.root.position.set(0,0,0);c.root.rotation.y=0
    c.roll(0);c.steer(0)
  }
}
