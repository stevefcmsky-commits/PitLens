
/** The approved five-second opening film plays while the actual showroom loads.
 * It never decides which team's car is selected and cannot keep the user here
 * after assets are ready (Escape / Skip), or trap them on a missing video. */
export class IntroFilm {
  readonly video=document.createElement('video')
  private events=new AbortController()
  private failed=false
  private ended=false
  private resources=false
  private final=false
  private onReady?:()=>void
  private watchdog=0
  private skipTimer=0
  private skip:HTMLButtonElement

  constructor(private loader:HTMLElement, soundEnabled:()=>boolean){
    const v=this.video,{signal}=this.events
    this.skip=loader.querySelector<HTMLButtonElement>('#load-skip')!
    loader.classList.add('film-mode')
    loader.dataset.film='loading'
    loader.dataset.resourcesReady='0'
    v.id='load-film'
    v.playsInline=true
    v.preload='auto'
    v.muted=!soundEnabled()
    v.setAttribute('aria-hidden','true')
    v.tabIndex=-1
    v.src='./intro/pitlens-opening.mp4'
    loader.prepend(v)
    const visible=()=>{
      if(this.ended)return
      loader.classList.add('film-visible')
      loader.dataset.film='playing'
    }
    v.addEventListener('loadeddata',visible,{signal})
    v.addEventListener('playing',visible,{signal})
    v.addEventListener('ended',()=>this.finish('ended'),{signal})
    v.addEventListener('error',()=>this.finish('unavailable'),{signal})
    // Browsers may block unmuted autoplay. Don't delay the scene for audio.
    const play=()=>v.play().catch(()=>{
      if(this.ended)return
      v.muted=true
      return v.play().catch(()=>this.finish('unavailable'))
    })
    void play()
    // A suspended or buffering movie is not a reason to extend loading.
    this.watchdog=window.setTimeout(()=>this.finish('timeout'),6500)
    const reveal=()=>{
      if(!this.resources||this.ended)return
      loader.classList.add('skip-visible')
      window.clearTimeout(this.skipTimer)
      this.skipTimer=window.setTimeout(()=>{
        if(document.activeElement!==this.skip&&!this.skip.matches(':hover'))loader.classList.remove('skip-visible')
      },2400)
    }
    loader.addEventListener('pointermove',reveal,{passive:true,signal})
    this.skip.addEventListener('focus',reveal,{signal})
    this.skip.addEventListener('blur',()=>loader.classList.remove('skip-visible'),{signal})
    this.skip.onclick=()=>{if(this.resources)this.finish('skipped')}
    loader.addEventListener('pointerdown',e=>{
      reveal()
      if(e.isTrusted&&soundEnabled()&&!this.ended&&v.muted){v.muted=false;void play()}
    },{passive:true,signal})
    window.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
      if(e.key==='Escape'){
        // Registered before the showroom's Escape action. Never enter an
        // unfinished showroom.
        e.preventDefault();e.stopImmediatePropagation()
        if(this.resources)this.finish('skipped')
        return
      }
      // Prevent the live opening's accelerator from activating behind the
      // film; a focused Skip button remains accessible by keyboard.
      if(e.code==='Space'||e.key==='Enter'||e.key===' '){
        e.stopImmediatePropagation()
        if(e.target!==this.skip)e.preventDefault()
      }
    },{capture:true,signal})
    document.addEventListener('visibilitychange',()=>{
      if(this.ended)return
      if(document.hidden)v.pause()
      else void play()
    },{signal})
  }

  ready(onReady:()=>void){
    this.resources=true
    this.loader.dataset.resourcesReady='1'
    this.onReady=onReady
    if(this.ended)this.complete()
    else{
      this.skip.hidden=false
      this.loader.classList.add('film-ready')
    }
  }

  private finish(reason:'ended'|'skipped'|'unavailable'|'timeout'){
    if(this.ended)return
    this.ended=true
    this.failed=reason==='unavailable'||reason==='timeout'
    this.video.pause()
    window.clearTimeout(this.watchdog)
    this.loader.dataset.film=reason
    if(this.failed)this.loader.classList.remove('film-visible')
    if(!this.resources)this.loader.classList.add('film-waiting')
    this.complete()
  }

  private complete(){
    if(!this.resources||!this.ended||this.final)return
    this.final=true
    this.skip.hidden=true
    this.loader.classList.remove('skip-visible','film-waiting')
    this.events.abort()
    window.clearTimeout(this.watchdog)
    window.clearTimeout(this.skipTimer)
    this.video.pause()
    this.onReady?.()
  }

  /** Used only if the surrounding scene aborts early. Retain the last frame
   * under the loader's visual fade; the video is removed with the loader. */
  dispose(){
    this.events.abort()
    window.clearTimeout(this.watchdog)
    window.clearTimeout(this.skipTimer)
    this.video.pause()
  }
}
