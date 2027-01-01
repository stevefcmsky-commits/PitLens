// Bake the bezel once. Neutral channels keep the centre of the lens flat.
// Only the backdrop is sampled, so glyphs and the charge bar stay sharp.
function lens(id:string,w:number,h:number){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const ctx=canvas.getContext('2d')
  if(!ctx)return ''
  const map=ctx.createImageData(w,h),r=Math.min(w,h)/2
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=x+.5-Math.max(r,Math.min(w-r,x+.5))
    const dy=y+.5-Math.max(r,Math.min(h-r,y+.5))
    const d=Math.hypot(dx,dy),i=(y*w+x)*4
    const t=Math.max(0,Math.min(1,(d/r-.65)/.35))
    const bend=125*t*t*(3-2*t)/(d||1)
    map.data[i]=128-bend*dx
    map.data[i+1]=128-bend*dy
    map.data[i+3]=255
  }
  ctx.putImageData(map,0,0)
  return `<filter id="glass-${id}" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage href="${canvas.toDataURL()}" width="100%" height="100%" preserveAspectRatio="none" result="bezel"/>
    <feDisplacementMap in="SourceGraphic" in2="bezel" scale="11" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`
}

export function setupGlass(){
  if(CSS.supports('backdrop-filter','url(#glass-pill)')&&matchMedia('(pointer:fine)').matches){
    document.body.insertAdjacentHTML('beforeend',`<svg width="0" height="0" aria-hidden="true" style="position:absolute;pointer-events:none"><defs>
      ${lens('pill',144,48)}${lens('wide',336,48)}${lens('tall',48,300)}
    </defs></svg>`)
    document.documentElement.classList.add('lenses')
  }
  const still=matchMedia('(prefers-reduced-motion:reduce), (prefers-reduced-transparency:reduce), (forced-colors:active)')
  let frame=0
  const shine=(e:PointerEvent)=>{
    if(still.matches||!(e.target instanceof Element))return
    const el=e.target.closest<HTMLElement>('[data-glass]')
    if(!el||el.closest('[data-state=running]'))return
    cancelAnimationFrame(frame)
    frame=requestAnimationFrame(()=>{
      if(!el.isConnected)return
      const rect=el.getBoundingClientRect()
      el.style.setProperty('--shine-x',Math.round(e.clientX-rect.left)+'px')
      el.style.setProperty('--shine-y',Math.round(e.clientY-rect.top)+'px')
    })
  }
  document.addEventListener('pointermove',shine,{passive:true})
  document.addEventListener('pointerdown',shine,{passive:true})
}
