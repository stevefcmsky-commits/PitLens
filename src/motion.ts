const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const settle='cubic-bezier(.19,.9,.23,1)'
export const canMove=()=>!reduced.matches&&!document.body.classList.contains('launching')

// Interpolate from the outgoing tab even though the navigation is rebuilt.
// Only the decoration moves; hit areas stay at their final locations.
export function travel(el:HTMLElement,dx:number,ratio:number){
  if(!canMove()||!Number.isFinite(ratio)||!ratio||Math.abs(dx)<1)return
  el.animate([
    {transform:`translateX(${dx}px) scaleX(${ratio})`,opacity:.54},
    {transform:'none',opacity:1}
  ],{duration:390,easing:settle})
}

export function reveal(changedMode:boolean){
  if(!canMove()||document.getElementById('loading'))return
  const enter=(selector:string,from:string,delay=0)=>{
    for(const el of document.querySelectorAll(selector)){
      el.animate([{opacity:.12,translate:from},{opacity:1,translate:'0 0'}],
        {duration:350,delay,easing:settle,fill:'backwards'})
    }
  }
  enter('#overlay .heading','0 10px')
  enter('#overlay .driver','0 9px',28)
  if(!changedMode)return
  enter('#panel',matchMedia('(max-width:760px)').matches?'0 9px':'10px 0')
  enter('#lab-strip,.comparison-bar','0 -6px')
  enter('#lab-deck,.comparison-grid','0 9px',36)
  enter('#overlay .tools, #overlay .hero-action','0 7px',32)
  enter('#overlay .views','0 7px',60)
}
