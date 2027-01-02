import {sound} from './sound'
import {DrivingPad} from './gamepad'
import {MobileDrive} from './mobile-drive'
import {t} from './ui'
import {action} from './lab-view'

export type Key='left'|'right'|'gas'|'brake'
const keys:Record<string,Key>={KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',Space:'brake'}
export const startButton=(title:string)=>`<button data-act="challenge" class="lab-primary">${title}　→</button>`
export function challengeDeck(gas=true){
  const button=(id:Key,label:string,key:string)=>`<button type="button" data-hold="${id}" aria-pressed="false">${label}<kbd>${key}</kbd></button>`
  return `<div class="trial-pad">${button('left','←','A')}${button('right','→','D')}${button('brake',t('制动','Brake'),'S')}${gas?button('gas',t('油门','Gas'),'W'):''}</div>`+action('quit',t('退出','Exit'))
}

export class Controls {
  private abort=new AbortController()
  private held=new Map<string|number,Key>()
  private pad=new DrivingPad()
  private mobile:MobileDrive
  private lastSample=0
  pointerDriving=false
  gas=0
  brake=0
  steer=0
  constructor(private deck:HTMLElement){
    const {signal}=this.abort
    this.mobile=new MobileDrive(deck)
    deck.addEventListener('pointerdown',e=>{
      const b=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-hold]')
      if(!b||e.button!==0)return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      this.pointerDriving=true
      this.held.set(e.pointerId,b.dataset.hold as Key)
    },{signal})
    for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)
      deck.addEventListener(event,e=>this.held.delete((e as PointerEvent).pointerId),{signal})
    window.addEventListener('keyup',e=>this.held.delete(e.code),{signal})
    window.addEventListener('blur',()=>this.clear(),{signal})
    document.addEventListener('visibilitychange',()=>this.clear(),{signal})
    this.pad.poll()
  }
  key(e:KeyboardEvent){
    const k=keys[e.code]
    if(!k)return false
    if(!e.repeat){this.pointerDriving=false;this.mobile.noteInput('desktop');this.held.set(e.code,k)}
    return true
  }
  get analog(){return ![...this.held.values()].some(k=>k==='gas'||k==='brake')&&!!(this.pad.gas||this.pad.brake)}
  get deploy(){return this.pad.pressed(0)}
  get shift(){return this.pad.pressed(5)?1:this.pad.pressed(4)?-1:0}
  get rigSteering(){return this.pad.rig&&![...this.held.values()].some(k=>k==='left'||k==='right')?this.pad.steer:undefined}
  clear(){
    this.held.clear();this.pad.guard()
    this.gas=this.brake=this.steer=0
  }
  sample(){
    if(document.hidden||document.querySelector('dialog[open]')){this.mobile.pause();this.clear();return false}
    this.mobile.mount()
    const now=performance.now(),dt=this.lastSample?Math.min(.1,(now-this.lastSample)/1000):1/60
    this.lastSample=now
    this.pad.poll()
    if(this.pad.gas||this.pad.brake||this.pad.steer){this.pointerDriving=false;this.mobile.noteInput('desktop')}
    if(this.mobile.mode==='touch')this.pointerDriving=true
    let left=false,right=false
    this.brake=this.pad.brake;this.gas=this.pad.gas
    for(const k of this.held.values()){
      if(k==='left')left=true
      if(k==='right')right=true
      if(k==='brake'||k==='gas')this[k]=1
    }
    const tilt=this.mobile.sample(dt)
    this.steer=left||right?Number(right)-Number(left):this.pad.rig?this.pad.steer:this.pad.steer||tilt
    if(this.brake)this.gas=0
    for(const b of this.deck.querySelectorAll<HTMLButtonElement>('[data-hold]')){
      const k=b.dataset.hold as Key
      const on=String(k==='left'?this.steer<0:k==='right'?this.steer>0:!!this[k])
      if(b.getAttribute('aria-pressed')!==on)b.setAttribute('aria-pressed',on)
    }
    return true
  }
  dispose(){this.mobile.dispose();this.clear();this.abort.abort()}
}

export function record(key:string,score:number,lower=false){
  try{
    const id='pitlens-best-'+key
    const best=Number(localStorage.getItem(id))
    if(best>0&&(lower?best<=score:best>=score))return best
    localStorage.setItem(id,String(score))
  }catch{/* Records are optional. */}
  return score
}

export class TrialEngine {
  private gear=0
  update(v:number,gas:number){
    const kmh=v*3.6
    const limits=[111,140,175,210,245,283,319,359]
    if(this.gear<7&&kmh>limits[this.gear])this.gear++
    else if(this.gear>0&&kmh<limits[this.gear-1]-8)this.gear--
    sound.engine(Math.min(12000,Math.max(3200,kmh/limits[this.gear]*11800)),gas,this.gear+1,false,{longitudinal:v})
  }
}
