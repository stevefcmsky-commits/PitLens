import type {DrivingPad} from './gamepad'
import {icon,t} from './ui'
import {type Compound,Service,compounds,corners} from './service'
import {PitModel} from './pit-model'
import type {Studio} from './studio'
import {sound} from './sound'

const labels=()=>[t('左前','FL'),t('右前','FR'),t('左后','RL'),t('右后','RR')]
const choices=()=>[t('软胎','Soft'),t('中胎','Medium'),t('硬胎','Hard'),t('半雨胎','Intermediate'),t('全雨胎','Wet'),t('带钉雪胎','Studded snow')]
const stages=()=>[t('卸轮','Remove'),t('装轮','Fit'),t('锁紧','Lock'),t('已锁','Locked')]
export class Pit{
  service=new Service()
  private pit: PitModel
  private root=document.createElement('section')
  private markers=document.createElement('div')
  private previous=''
  private stamp=''
  private previousReset?:()=>void
  private previousRender?:()=>void
  constructor(private studio:Studio,private exit:()=>void,previous?:Compound){
    this.pit=new PitModel(studio.car)
    if(previous==='medium')this.service.compound='soft'
    this.root.id='pit'
    this.markers.id='wheel-stations'
    document.getElementById('stage')!.append(this.root,this.markers)
    this.root.onclick=e=>{
      const {stop,tyre}=(e.target as HTMLElement).closest('button')?.dataset??{}
      const s=this.service
      if(stop==='leave'){exit();return}
      if(tyre&&s.phase==='ready')s.compound=tyre as Compound
      if(stop==='manual'||stop==='auto')s.start(stop==='auto')
      if(stop==='lower')s.lower()
      if(stop==='finish')s.auto=true
      this.update()
    }
    this.markers.onclick=e=>{
      const index=(e.target as HTMLElement).closest('button')?.dataset.station
      if(index!==undefined)this.act(+index)
    }
    this.render()
    this.previousReset=studio.onReset
    studio.onReset=()=>this.resetView()
    this.previousRender=studio.beforeRender
    studio.pitOrbit=true
    studio.beforeRender=()=>this.placeStations()
    this.resetView()
    studio.resize()
  }
  private resetView(){
    const studio=this.studio
    studio.setView('hero')
    const portrait=this.markers.clientWidth<this.markers.clientHeight
    Object.assign(studio.desired,{x:-.17,y:.35,yaw:portrait?Math.PI*.5:-.18,elevation:portrait?1.48:1.01,zoom:portrait?1.17:1})
    Object.assign(studio.rig,studio.desired)
  }
  private placeStations(){
    if(this.service.phase!=='work')return
    const {clientWidth:width,clientHeight:height}=this.markers
    const buttons=this.markers.querySelectorAll<HTMLButtonElement>('[data-station]')
    const halfWidth=buttons[0].offsetWidth/2,halfHeight=buttons[0].offsetHeight/2
    const top=halfHeight+(height<250?39:78)
    const bottom=height-halfHeight-(height<250?37:53)
    const limit=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))
    const points=Array.from(buttons,(button,index)=>{
      const hub=this.pit.label(index)
      const anchor=this.studio.project(hub)
      // Project an outboard point on the same axle to keep the label clear of the wheel.
      hub.x*=1.18
      hub.z*=2.3
      const outside=this.studio.project(hub)
      const dx=outside.x-anchor.x,dy=outside.y-anchor.y
      const distance=Math.hypot(dx,dy)||1
      const gap=Math.max(halfWidth+26,Math.min(120,distance))
      const x=anchor.x+gap*dx/distance, y=anchor.y+gap*dy/distance
      return {button,anchor,x,y}
    })
    // Keep every station reachable at grazing angles and under pinch zoom.
    const constrain=()=>{
      for(const p of points){
        p.x=limit(p.x,halfWidth+8,width-halfWidth-8)
        p.y=limit(p.y,top,bottom)
      }
    }
    constrain()
    for(let pass=0;pass<8;pass++){
      let moved=false
      for(const [i,a] of points.entries())for(let j=i+1;j<points.length;j++){
        const b=points[j],dx=b.x-a.x,dy=b.y-a.y
        const overlapX=2*halfWidth+10-Math.abs(dx),overlapY=2*halfHeight+9-Math.abs(dy)
        if(overlapX<=0||overlapY<=0)continue
        const flowX=overlapX<overlapY||bottom-top<2*halfHeight+9
        const axis=flowX?'x':'y'
        const shift=(flowX?overlapX:overlapY)*(b[axis]>=a[axis]?1:-1)*.55
        a[axis]-=shift;b[axis]+=shift
        moved=true
      }
      if(!moved)break
      constrain()
    }
    for(const {button,anchor,x,y} of points){
      button.style.left=x+'px'
      button.style.top=y+'px'
      const line=button.querySelector('i')!
      const dx=anchor.x-x,dy=anchor.y-y
      line.style.width=Math.hypot(dx,dy)+'px'
      line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
      line.hidden=!anchor.visible||anchor.x<0||anchor.x>width||anchor.y<0||anchor.y>height
    }
  }
  render(){
    this.root.innerHTML=`<div class="stop-clock"><strong>0.00</strong> S <b>0 / 4</b></div>
      <div class="tyre-choice">${(Object.keys(compounds) as Compound[]).map((id,i)=>`<button data-tyre="${id}" style="--rubber:${compounds[id]}"><i></i>${choices()[i]}</button>`).join('')}</div>
      <div class="pit-next"></div><div class="pit-help" role="status"></div>`
    this.markers.innerHTML=corners.map((_,i)=>`<button data-station="${i}"><i></i><small>${labels()[i]}</small><b></b></button>`).join('')+`
      <div class="pit-title">PIT STOP <b>${this.studio.car.team.car}</b>
        <button data-radio="abuDhabi" title="${t('2020 阿布扎比站 · 里卡多','Abu Dhabi 2020 · Ricciardo')}">${icon('Radio',15)} Box, box</button></div><button data-stop="leave" aria-label="${t('退出换胎','Exit service')}">${icon('X',19)}</button>
      <button data-stop="view" aria-label="${t('重置换胎视角','Reset pit view')}" title="${t('重置视角','Reset view')}">${icon('RotateCcw',16)}</button>
      <small class="pit-orbit-hint">${t('拖动旋转 · 滚轮或双指缩放','Drag to orbit · Scroll or pinch to zoom')}</small>`
    this.markers.querySelector<HTMLButtonElement>('[data-stop=leave]')!.onclick=this.exit
    this.markers.querySelector<HTMLButtonElement>('[data-stop=view]')!.onclick=()=>this.resetView()
    this.previous='';this.stamp=''
    this.update()
  }
  act(i:number){
    if(this.service.operate(i)){
      if(this.service.tyres[i].stage!==1)sound.wrench()
      this.update()
    }
  }
  gamepad(pad:DrivingPad){
    const s=this.service
    const hint=this.markers.querySelector<HTMLElement>('.pit-orbit-hint')!
    if(!hint.dataset.pad)for(let i=0;i<4;i++){
      const tile=this.markers.querySelector<HTMLButtonElement>('[data-station="'+i+'"] small')!
      if(!tile.dataset.pad){tile.dataset.pad='1';tile.textContent=['← ','↑ ','↓ ','→ '][i]+labels()[i]}
    }
    hint.dataset.pad='1'
    const ready=s.phase==='ready'
    const action=ready?t('LB/RB 选胎 · A 手动 · X 自动','LB/RB Tyre · A Manual · X Auto'):
      s.phase==='work'&&!s.auto&&!s.ready?t('十字键操作四轮 · X 自动完成','D-pad Wheels · X Auto finish'):t('A 放行 / 出站','A Lower / Leave')
    if(hint.textContent!==action)hint.textContent=action
    if(ready){
      const options=Object.keys(compounds) as Compound[]
      const step=+pad.pressed(5)- +pad.pressed(4)
      s.compound=options[(options.indexOf(s.compound)+step+options.length)%options.length]
      if(pad.pressed(0)||pad.pressed(2))s.start(pad.pressed(2))
      if(step||pad.pressed(0)||pad.pressed(2))this.update()
    }else if(s.phase==='work'&&!s.auto){
      if(pad.pressed(2))s.auto=true
      if(pad.pressed(0)&&s.ready)s.lower()
      for(const [i,key] of [14,12,13,15].entries())if(pad.pressed(key))this.act(i)
    }else if(s.phase==='done'&&pad.pressed(0))this.exit()
  }
  key(e:KeyboardEvent){
    if(e.code==='KeyP'){if(!e.repeat)this.exit();return true}
    if(/^Digit[1-4]$/.test(e.code)){if(!e.repeat)this.act(Number(e.code.slice(-1))-1);return true}
    return !['Tab','Enter','Space'].includes(e.code)
  }
  private update(){
    const s=this.service
    const key=[s.phase,s.compound,s.auto,s.ready].join()
    if(this.previous!==key){
      this.previous=key
      const ready=s.phase==='ready'
      for(const b of this.root.querySelectorAll<HTMLButtonElement>('[data-tyre]')){
        b.setAttribute('aria-pressed',String(b.dataset.tyre===s.compound))
        b.disabled=!ready
      }
      const action=(id:string,caption:string,dim=false)=>`<button data-stop="${id}" class="${dim?'':'bright'}">${caption}</button>`
      const [hint,buttons]=s.phase==='approach'?[t('进站制动中','Braking to a stop'),'']:
        ready?[t('选择新胎，再举升赛车。','Select tyres, then lift the car.'),action('manual',t('举升开始','Lift car'))+action('auto',t('自动演示','Auto'),true)]:
        s.phase==='up'?[t('前后千斤顶同步举升','Raising both jacks'),'']:
        s.phase==='down'?[t('正在落车','Lowering the car'),'']:
        s.phase==='done'?[t('四轮锁紧 · 可以出站','All four locked · Clear to go'),action('leave',t('出站','Exit pit'))]:
        s.ready?[t('四轮锁紧，等待落车。','All locked. Lower the jacks.'),action('lower',t('落车放行','Lower car'))]:
        s.auto?[t('四个轮位自动换胎中','Changing all four tyres'),'']:
        [t('点车轮旁的按钮，依次卸轮、装轮、锁紧。','Tap each station to remove, fit and lock.'),action('finish',t('自动完成','Auto finish'),true)]
      this.root.querySelector('.pit-next')!.innerHTML=buttons
      this.root.querySelector('.pit-help')!.textContent=hint
    }
    const signature=s.tyres.map(w=>w.stage+Number(w.running)*10).join()+s.phase
    if(signature!==this.stamp){
      this.stamp=signature
      this.root.querySelector('.stop-clock b')!.textContent=s.tyres.filter(w=>w.stage===3).length+' / 4'
      for(const [i,w] of s.tyres.entries()){
        const button=this.markers.querySelector<HTMLButtonElement>('[data-station="'+i+'"]')!
        button.hidden=s.phase!=='work'
        button.disabled=w.running||s.auto||w.stage===3
        button.classList.toggle('locked',w.stage===3)
        button.querySelector('b')!.textContent=stages()[w.stage]+(w.running?'…':'')
      }
    }
  }
  tick(dt:number,speed:number){
    const s=this.service,phase=s.phase
    const action=s.tyres.map(w=>w.running)
    s.tick(dt,speed)
    if(phase!==s.phase)sound.click('lock')
    for(const [i,w] of s.tyres.entries()){
      if(!action[i]&&w.running&&w.stage!==1&&(!s.auto||!i))sound.wrench()
      ;(this.markers.children[i] as HTMLElement).style.setProperty('--pct',w.running?(w.progress*100)+'%':'0%')
    }
    this.root.querySelector('strong')!.textContent=s.seconds.toFixed(2)
    this.update()
    return this.pit.tick(s)
  }
  dispose(){
    this.studio.beforeRender=this.previousRender
    this.studio.onReset=this.previousReset
    this.studio.pitOrbit=false
    this.pit.dispose()
    this.root.remove();this.markers.remove()
  }
}
