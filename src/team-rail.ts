import {teams,type Team} from './teams'
import {teamName} from './ui'
import {canMove,travel} from './motion'
import thumbs from '../data/thumbs.json'

function centre(rail:HTMLElement,selected:HTMLElement,smooth=false){
  const left=selected.offsetLeft+(selected.offsetWidth-rail.clientWidth)/2
  rail.scrollTo({left,behavior:smooth?'smooth':'instant'})
}

function build(dock:HTMLElement){
  const rail=document.createElement('div')
  rail.className='garage'
  for(const team of teams){
    const card=document.createElement('button')
    card.dataset.car=team.id
    card.style.setProperty('--accent',team.accent)
    card.title=team.full+' · '+team.car
    card.innerHTML=`<i class="bay" aria-hidden="true"></i>
      <div class="silhouette"><img src="${thumbs[team.id]}" alt="" draggable="false"></div>
      <div class="identity"><b></b><span></span><small>${team.car}</small></div>`
    rail.append(card)
  }
  dock.append(rail)
  const edges=()=>{
    rail.classList.toggle('more-left',rail.scrollLeft>2)
    rail.classList.toggle('more-right',rail.scrollLeft+rail.clientWidth<rail.scrollWidth-2)
  }
  rail.addEventListener('scroll',edges,{passive:true})
  new ResizeObserver(()=>{
    const selected=rail.querySelector<HTMLElement>('[aria-pressed=true]')
    if(selected&&rail.clientWidth)centre(rail,selected)
    edges()
  }).observe(rail)
  // A physical wheel can reach every car on small laptop windows too.
  rail.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||rail.scrollWidth<=rail.clientWidth)return
    rail.scrollLeft+=e.deltaY*(e.deltaMode===1?22:1)
    e.preventDefault()
  },{passive:false})
  return rail
}

export function renderGarage(dock:HTMLElement,team:Team,number:number){
  const rail=dock.querySelector<HTMLElement>('.garage')??build(dock)
  const cards=Array.from(rail.querySelectorAll('button'))
  const selected=cards[teams.indexOf(team)]
  const current=cards.find(el=>el.getAttribute('aria-pressed')==='true')
  const moving=current&&selected!==current&&canMove()&&rail.clientWidth>0
  const prev=moving?cards.map(el=>[el.offsetLeft,el.offsetWidth]):[]
  cards.forEach((card,i)=>{
    const active=card===selected,name=teamName(teams[i])
    card.setAttribute('aria-pressed',String(active))
    card.setAttribute('aria-label',active?`${name} · ${team.car} · #${number}`:name)
    card.querySelector('span')!.textContent=name
    card.querySelector('b')!.textContent=active?String(number):''
  })
  if(!rail.clientWidth)return
  const left=selected.offsetLeft,w=selected.offsetWidth
  if(moving){
    const [x,width]=prev[cards.indexOf(current)]
    travel(selected.querySelector('.bay')!,x-left,width/w)
    // Move each illustration from its previous centre. The selected car
    // comes forward while the others make space without scaling the text.
    const layout=cards.map(el=>[el.offsetLeft,el.offsetWidth])
    cards.forEach((card,i)=>{
      const [ox,ow]=prev[i],[x,w]=layout[i]
      const shift=ox-x+(ow-w)/2
      const art=card.querySelector<HTMLElement>('.silhouette')!
      art.getAnimations().forEach(a=>a.cancel())
      if(Math.abs(shift)<1&&ow===w)return
      art.animate([
        {transform:`translateX(${shift}px) scale(${ow/w})`},
        {transform:'none'}
      ],{duration:415,easing:'cubic-bezier(.2,.93,.27,1.04)'})
    })
  }
  if(rail.scrollWidth>rail.clientWidth&&(current!==selected||left<rail.scrollLeft||left+w>rail.scrollLeft+rail.clientWidth)){
    centre(rail,selected,!!moving)
  }
}
