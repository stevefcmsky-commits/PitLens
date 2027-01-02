// Native fullscreen needs a trusted user gesture. Always enable the same
// in-page immersive race layout, even when a browser rejects the native API.
export class RaceFullscreen {
  active=false
  private owned=false
  private engaged=false
  private exiting=false
  private disposed=false
  private hadNative=false
  private change=()=>{
    const full=!!document.fullscreenElement
    if(this.hadNative&&!full&&this.active&&!this.exiting)this.onExit?.()
    this.hadNative=full
    if(!full)this.owned=false
    this.resize()
  }
  constructor(private resize:()=>void,private onExit?:()=>void){document.addEventListener('fullscreenchange',this.change)}
  showImmersive(){if(this.disposed)return;this.engaged=this.active=true;document.body.classList.add('race-immersive');this.resize()}
  enter(immersive=true){
    if(this.disposed)return
    this.engaged=true;if(immersive)this.showImmersive()
    this.hadNative=!!document.fullscreenElement
    if(!this.hadNative&&document.fullscreenEnabled&&document.documentElement.requestFullscreen){
      void document.documentElement.requestFullscreen().then(()=>{
        if(this.engaged&&!this.disposed){this.owned=true;this.hadNative=!!document.fullscreenElement}
        else if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
      }).catch(()=>{/* In-page immersion is already active. */})
    }
  }
  leave(explicit=false){
    this.engaged=this.active=false;document.body.classList.remove('race-immersive');this.resize()
    if(document.fullscreenElement&&(explicit||this.owned)){
      this.exiting=true;void document.exitFullscreen().catch(()=>{}).finally(()=>{this.exiting=false})
    }
    this.owned=false
  }
  dispose(){this.disposed=true;this.leave();document.removeEventListener('fullscreenchange',this.change)}
}
