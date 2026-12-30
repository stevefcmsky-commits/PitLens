// Sweep each car's own upper body from the roll hoop to the exhaust.
// The spine and the broad shoulders share a surface and projection so a
// graphic crossing the fin cannot be cut in two by intersecting castings.
// Stations are [x, lower edge, width, shoulder, neck width, barrel, crown
// width, roof, fin]. Widths are half-spans in the axle-centred frame.
export function cowl(w,stations,uv){
  const {interpolate,mesh,paint,carbon,tube,metal,shaft}=w
  const profile=interpolate(stations,7)
  const shape=([x,base,b,shoulder,n,barrel,c,roof,fin])=>{
    const gap=Math.max(.0007,fin-roof)
    return interpolate([[.003,base],[b*.75,base],[b,base+(shoulder-base)*.38],
      [b*.99,base+(shoulder-base)*.76],[b*.947,shoulder-.018],
      [b*.86,shoulder],[n+(b*.86-n)*.25,shoulder+.034],[n,barrel],
      [c,roof-.043],[c*.83,roof-.019],[c*.49,roof-.0055],
      [.018,roof],[.009,roof+gap*.067],[.0064,roof+gap*.82],
      [.005,fin],[0,fin+.001]],4)
  }
  const contours=profile.map(shape)
  for(const hand of [-1,1]){
    const rows=contours.map((section,i)=>section.map(([z,y])=>[profile[i][0],y,z*hand]))
    mesh('engine-cover',paint,rows,uv,hand<0)
    // Roll the leading rim into the fixed intake with a dark inner return.
    const lip=rows[0]
    const inner=lip.map(([x,y,z])=>[x+.014,.78+(y-.78)*.9,z*.895])
    mesh('engine-cover',carbon,[lip,inner],undefined,hand<0)
    // An opening at the tail and a thin seam along the removable fairing.
    const rim=rows.at(-1)
    mesh('engine-cover',carbon,[rim,rim.map(([x,y,z])=>[x-.044,y*.91+.035,z*.89])],undefined,hand>0)
    const seam=rows.slice(2,-4).map(row=>row[18])
    tube('engine-cover',carbon,.00165,seam,false,60)
    for(let i=2;i<seam.length;i+=10){
      const [x,y,z]=seam[i]
      shaft('engine-cover',metal,[x,y+.009,z-.007*hand],[x,y+.009,z+.0004*hand],.0036,10)
    }
  }
}

// Cross-sections for the two hand-built bodies. The shoulder line and
// undercut are independent. Follow the skin when adding the cooling exits.
export function sidepod(w,s,stations,finish,exits){
  const {interpolate,mesh,paint,black,carbon,side,tube}=w
  const key=side(s,'sidepods')
  const sections=interpolate(stations,7)
  const ring=([x,inside,outside,high,low,cut,dip,sweep])=>{
    const width=outside-inside,h=high-low
    const p=(u,y)=>[x+(2*u-1)*sweep,y,s*(inside+width*u)]
    const roof=u=>p(u,high-dip*Math.sin(Math.PI*u/.90)**2)
    const top=Array.from({length:26},(_,i)=>roof(.9*i/25))
    const wall=interpolate([[.9,0],[.951,.014],[.984,.06],[1,.141],[.996,.277],[.968,.435],
      [.933-cut*.36,.65],[.903-cut*.73,.833],[.793-cut,.972],[.62-cut*.89,1],
      [.216,.925],[.033,.717],[-.012,.31],[-.01,.099],[0,0]],3).map(([u,f])=>p(u,high-h*f))
    return {top,wall,roof}
  }
  const surface=sections.map(ring)
  // Split a recessed panel along existing station edges. Overlaid sheets
  // fight for depth in a distant top view, especially on mobile GPUs.
  const rows=surface.map(row=>row.top)
  const bay=exits.find(([,end,,,,rise])=>!rise&&end>.8)
  if(bay){
    const [start,end,u0,u1]=bay
    const i=sections.findIndex(row=>row[0]>=start)
    const j=sections.findIndex(row=>row[0]>=end)
    const a=Math.round(25*u0/.9),b=Math.round(25*u1/.9)
    mesh(key,finish,rows.slice(0,i+1),undefined,s>0)
    mesh(key,finish,rows.slice(j),undefined,s>0)
    const mid=rows.slice(i,j+1)
    mesh(key,finish,mid.map(r=>r.slice(0,a+1)),undefined,s>0)
    mesh(key,finish,mid.map(r=>r.slice(b)),undefined,s>0)
    const inset=mid.map((r,k)=>r.slice(a,b+1).map(([x,y,z],q)=>
      [x,y-(k&&k<mid.length-1&&q&&q<b-a?.006:0),z]))
    mesh(key,black,inset,undefined,s>0)
    for(const edge of [a,b])tube(key,carbon,.003,mid.map(r=>r[edge]))
  }else mesh(key,finish,rows,undefined,s>0)
  mesh(key,paint,surface.map(row=>row.wall),w.flank,s>0)
  const rim=[...surface[0].top,...surface[0].wall.slice(1)]
  const tail=[...surface.at(-1).top,...surface.at(-1).wall.slice(1)]
  // Roll the inlet into a real recess. The rim is also the leading edge
  // of the sidepod, so no detached scoop or paper-thin black cover.
  function recess(edge,depth,profiles){
    const mean=edge.reduce((sum,v)=>sum.map((n,i)=>n+v[i]/edge.length),[0,0,0])
    return profiles.map(([dx,scale])=>edge.map(([x,y,z])=>
      [x+depth*dx,mean[1]+(y-mean[1])*scale,mean[2]+(z-mean[2])*scale]))
  }
  mesh(key,black,recess(rim,.145,[[0,1],[-.044,.974],[-.05,.897],[.07,.826],[.61,.747],[1,.49],[1.02,0]]),undefined,s<0)
  mesh(key,carbon,recess(tail,.025,[[0,1],[.05,.898],[.32,0]]),undefined,s>0)
  tube(key,carbon,.0037,rim.slice(0,-1),true,74)
  // Interpolate the same sampled roof used by the outer skin.
  const at=(x,u,lift)=>{
    const hi=sections.findIndex(a=>a[0]>=x),lo=hi-1
    const k=(x-sections[lo][0])/(sections[hi][0]-sections[lo][0])
    const a=surface[lo].roof(u),b=surface[hi].roof(u)
    return a.map((v,i)=>v+(b[i]-v)*k+(i===1?lift:0))
  }
  for(const [x0,x1,u0,u1,skew,rise,mat] of exits){
    if(!rise)continue
    const strip=(a,h)=>Array.from({length:17},(_,i)=>{
      const t=i/16,f=Math.sin(Math.PI*t)**.43
      const x=x0+skew*t+(x1-x0)*(.5+(a-.5)*(.88+.12*f))
      return at(x,u0+(u1-u0)*t,.0018+h*f)
    })
    const n=Math.ceil((x1-x0)/.013)
    mesh(key,black,Array.from({length:n+1},(_,i)=>strip(i/n,0)),undefined,s>0)
    mesh(key,mat,[strip(0,0),strip(.34,rise*.34),strip(.65,rise)],undefined,s>0)
    mesh(key,black,[strip(.65,rise),strip(.65,0)],undefined,s>0)
  }
  tube(key,carbon,.0016,surface.slice(6,-10).map(({roof})=>roof(.86)))
  // Panel fixings sit on the sampled surface, also when the shell is isolated.
  for(let i=12;i<surface.length-13;i+=6){
    const [x,y,z]=surface[i].roof(.807)
    w.shaft(key,w.metal,[x,y-.002,z],[x,y+.001,z],.0036,10)
    w.shaft(key,black,[x,y+.001,z],[x,y+.0015,z],.0017,6)
  }
}

// The floor edge sweeps in behind the tyre and then drops towards the diffuser.
// The thin turned-up lip is joined to the outer edge of the floor itself.
export function floorEdge(w,s,stations){
  const {interpolate,mesh,carbon,black,tube}=w
  const skin=interpolate(stations,6).map(([x,y,width,lift])=>
    [[.295,y],[width-.119,y+.004],[width-.046,y+.008],[width-.021,y+.011+lift*.24],
      [width-.01,y+.012+lift*.66],[width,y+.012+lift],[width-.002,y+.005+lift],
      [width-.015,y-.002+lift*.44],[width-.053,y-.009],[.295,y-.014],[.295,y]].map(([z,v])=>[x,v,z*s]))
  mesh('floor',carbon,skin,undefined,s>0)
  tube('floor',black,.0034,skin.map(row=>row[5]))
}

export function footplate(w,s,stations){
  const {interpolate,mesh,side,carbon}=w
  const span=interpolate(stations,5)
  const rows=span.map(([z,x,y,chord,h])=>Array.from({length:25},(_,j)=>{
    const a=j*Math.PI/12,u=(1-Math.cos(a))/2
    return [x+chord*u,y+h*u*u+.006*Math.sin(a),z*s]
  }))
  mesh(side(s,'front-plates'),carbon,rows,undefined,s<0)
}
