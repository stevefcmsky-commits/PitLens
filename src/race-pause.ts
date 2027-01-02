import {t} from './ui'
export type PauseAction='resume'|'restart'|'quit'|'fullscreen'|'rewind'
export class RacePause {
  readonly root=document.createElement('section')
  readonly trigger=document.createElement('button')
  private buttons:HTMLButtonElement[]=[]
  private previous?:HTMLElement
  constructor(private stage:HTMLElement,private action:(action:PauseAction)=>void){
    this.trigger.className='race-pause-trigger';this.trigger.type='button';this.trigger.setAttribute('aria-label',t('暂停比赛','Pause race'));this.trigger.title=t('暂停 · Esc / 手柄菜单','Pause · Esc / Start');this.trigger.innerHTML='<i></i><i></i><span>'+t('暂停','PAUSE')+'</span><kbd>ESC</kbd>'
    this.trigger.onclick=()=>action('resume');stage.append(this.trigger)
    this.root.className='race-pause-menu';this.root.hidden=true;this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label',t('比赛暂停菜单','Race paused'))
    this.root.innerHTML=`<article><header><span>APEXFORM / RACE CONTROL</span><strong>${t('比赛暂停','RACE PAUSED')}</strong><p>${t('赛车、AI、天气和计时均已暂停','Car, rivals, weather and timing are paused.')}</p></header>
      <div class="race-pause-actions">
      <button data-pause-act="resume"><b>${t('继续比赛','Resume race')}</b><kbd>ESC / A</kbd></button>
      <button data-pause-act="rewind"><b>${t('回退约 5 秒','Rewind 5 seconds')}</b><small></small></button>
      <button data-pause-act="restart"><b>${t('重新发车','Restart at grid')}</b></button>
      <button data-pause-act="fullscreen"><b>${t('退出全屏','Exit fullscreen')}</b></button>
      <button data-pause-act="quit"><b>${t('退出比赛','Leave race')}</b></button>
      </div><p class="race-pause-status" role="status"></p><footer>${t('键盘方向键 / 手柄方向键选择，A 确认，B 返回','Arrow keys / D-pad to select · A confirm · B back')}</footer></article>`
    this.buttons=[...this.root.querySelectorAll<HTMLButtonElement>('[data-pause-act]')]
    for(const b of this.buttons)b.onclick=()=>action(b.dataset.pauseAct as PauseAction)
    stage.append(this.root)
  }
  get open(){return !this.root.hidden}
  show(rewind:number,immersive:boolean){
    if(!this.open){this.previous=document.activeElement instanceof HTMLElement?document.activeElement:undefined;this.root.hidden=false;this.stage.classList.add('race-paused');this.buttons[0].focus({preventScroll:true})}
    this.refresh(rewind,immersive)
  }
  refresh(rewind:number,immersive:boolean){
    const b=this.buttons[1];b.disabled=rewind<.2;b.querySelector('small')!.textContent=b.disabled?t('暂无历史','No history yet'):rewind.toFixed(1)+' s'
    this.buttons[3].querySelector('b')!.textContent=immersive?t('退出全屏','Exit fullscreen'):t('进入全屏','Enter fullscreen')
  }
  note(text:string){this.root.querySelector('.race-pause-status')!.textContent=text}
  hide(){if(!this.open)return;this.root.hidden=true;this.note('');this.stage.classList.remove('race-paused');if(this.previous?.isConnected)this.previous.focus({preventScroll:true});this.previous=undefined}
  move(step:number){const valid=this.buttons.filter(b=>!b.disabled),i=valid.indexOf(document.activeElement as HTMLButtonElement);valid[(i+step+valid.length)%valid.length]?.focus({preventScroll:true})}
  confirm(){const b=document.activeElement;if(this.buttons.includes(b as HTMLButtonElement)&&!(b as HTMLButtonElement).disabled)(b as HTMLButtonElement).click()}
  key(e:KeyboardEvent){
    if(!this.open)return false
    if(e.key==='Escape'){e.preventDefault();if(!e.repeat)this.action('resume');return true}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='Tab'){e.preventDefault();this.move(e.key==='ArrowUp'||e.key==='Tab'&&e.shiftKey?-1:1);return true}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)this.confirm();return true}
    e.preventDefault();return true
  }
  dispose(){this.hide();this.trigger.remove();this.root.remove()}
}
