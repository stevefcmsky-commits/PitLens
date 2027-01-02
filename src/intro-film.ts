import {seconds} from './intro-motion'
import type {Team} from './teams'
import {introAudioURL} from './intro-audio'

// The prerecorded Foley follows the five-second picture, with a short engine tail. Its load
// time and autoplay permission must never control picture or Skip.
export class IntroFilm {
  private events=new AbortController()
  private audio?:HTMLAudioElement
  private skip:HTMLButtonElement
  private timer=0
  private elapsed=0
  private last?:number
  private finish?:()=>void
  private started=false
  private tailEvents?:AbortController
  private tailTimer=0
  private tailResolve?:(finished:boolean)=>void

  constructor(private loader:HTMLElement,enabled:boolean,pu:Team['pu']){
    const {signal}=this.events
    this.skip=loader.querySelector<HTMLButtonElement>('#load-skip')!
    loader.dataset.resourcesReady='0'
    if(enabled){
      this.audio=new Audio(introAudioURL(pu))
      this.audio.preload='auto'
    }
    const reveal=()=>{
      if(!this.finish)return
      loader.classList.add('skip-visible')
      clearTimeout(this.timer)
      this.timer=window.setTimeout(()=>loader.classList.remove('skip-visible'),2000)
    }
    loader.addEventListener('pointermove',reveal,{passive:true,signal})
    loader.addEventListener('pointerdown',e=>{
      reveal()
      if(e.isTrusted&&this.audio?.paused&&e.target!==this.skip)this.play()
    },{passive:true,signal})
    this.skip.addEventListener('click',()=>this.finish?.(),{signal})
    window.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
      if(e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation()
        if(!e.repeat)this.finish?.()
      }else if(e.code==='Space'||e.key==='Enter'||e.key===' '){
        e.stopImmediatePropagation()
        if(e.target!==this.skip)e.preventDefault()
      }
    },{capture:true,signal})
    document.addEventListener('visibilitychange',()=>{
      this.last=undefined
      if(document.hidden)this.audio?.pause()
      else if(this.started)this.play()
    },{signal})
  }

  ready=false
  reveal(finish:()=>void){
    if(this.events.signal.aborted)return
    this.finish=finish
    // Required assets are available: Escape/Skip must already work, even
    // while the opaque loader covers the last GPU/compositor warm-up.
    this.loader.dataset.resourcesReady='1'
    this.skip.hidden=false
  }
  begin(){
    if(!this.finish||this.events.signal.aborted)return
    this.loader.classList.add('assembling')
    this.ready=true
  }
  private play(){
    const audio=this.audio
    if(!this.finish||!this.ready||!audio||audio.error||document.hidden||this.elapsed>=seconds)return
    audio.currentTime=this.elapsed
    void audio.play().catch(()=>{/* Remain silent until a user gesture. */})
  }
  progress(){
    if(!this.finish)return 0
    const now=performance.now()
    if(!this.started){this.started=true;this.play()}
    if(this.last!==undefined)this.elapsed+=Math.min(.12,(now-this.last)/1000)
    this.last=now
    const a=this.audio
    if(a&&!a.paused&&a.readyState>=2&&Math.abs(a.currentTime-this.elapsed)>.15)a.currentTime=this.elapsed
    return Math.min(this.elapsed/seconds,1)
  }
  // Only a normal completion may let an already-playing ignition finish.
  // Skip, a blocked autoplay, or a hidden document never starts a new tail.
  dispose(preserveTail=false):Promise<boolean>|undefined{
    this.events.abort();clearTimeout(this.timer)
    this.finish=undefined
    const a=this.audio
    if(!preserveTail||!a||a.paused||a.ended||a.error||document.hidden||a.duration<=seconds+.04){
      this.stopTail()
      return
    }
    this.tailEvents=new AbortController()
    const {signal}=this.tailEvents
    const done=new Promise<boolean>(resolve=>this.tailResolve=resolve)
    a.addEventListener('ended',()=>this.endTail(true),{once:true,signal})
    a.addEventListener('error',()=>this.endTail(false),{once:true,signal})
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stopTail()},{signal})
    window.addEventListener('pagehide',()=>this.stopTail(),{signal})
    // Bound the sound if decoding stalls; do not block the hero or input.
    this.tailTimer=window.setTimeout(()=>this.stopTail(),Math.min(1600,Math.max(150,(a.duration-a.currentTime)*1000+250)))
    return done
  }
  private endTail(finished:boolean){
    clearTimeout(this.tailTimer);this.tailEvents?.abort();this.tailEvents=undefined
    if(!finished)this.audio?.pause()
    const done=this.tailResolve;this.tailResolve=undefined;done?.(finished)
  }
  stopTail(){this.endTail(false)}
}
