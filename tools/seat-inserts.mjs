// Local coordinates from each imported seat, in mm. They are registration
// points in the artwork, not measured dimensions or team homologation data.
// Upper shoulder webbing exit, lateral centre, pad projection, taper, crown.
const seats={
  fer:[17,569,0,182,21,84],
  mcl:[39,614,0,196,27,75],
  mer:[71,586,0,201,15,91],
  rbr:[-38,590,0,167,26,78],
  amr:[32,612,0,164,23,87],
  wil:[-169,716,-12,156,18,64],
  alp:[-210,689,0,217,23,53],
  haa:[-183,702,0,207,27,51],
  vca:[-44,578,0,254,19,68],
  aud:[27,626,0,188,17,69],
  cad:[35,592,0,174,22,81]
}

export function seatInserts(id,{set,box,cyl,pipe,foam,facing,black,alloy,tab}){
  const [x,y,z,reach,flare,crown]=seats[id].map(v=>v/1000)
  const formed=id==='alp'||id==='haa',bull=id==='vca'
  const height=y+crown
  set('cockpit_tub_'+id)
  // The fabricated seats and VCARB have their own backing pads.
  if(!formed&&!bull){
    box(foam,x-.016,height-.018,z,.058,.106,.269,0,0,-.17,.02)
    box(facing,x-.045,height-.014,z,.024,.084,.218,0,0,-.17,.011)
  }
  for(const sign of [-1,1]){
    const side=w=>z+sign*w
    const edge=formed?.154:bull?.137:.157
    const start=x+(formed?.03:bull?-.044:-.006)
    const rise=formed?.099:bull?.054:.15
    const center=start-reach/2
    const inset=side(edge+flare*.36)
    // Layered bolster: rolled crown, softer cheek face and a bound seam.
    box(foam,center,height-.038,inset,reach,.092,.049,0,sign*flare/reach,rise,.022)
    box(facing,center-.003,height-.039,side(edge+flare*.36-.019),reach*.86,.069,.027,0,sign*flare/reach,rise,.013)
    pipe(black,.0021,[.1,.33,.72,.9].map(t=>[start-reach*t,height+.001+reach*(.5-t)*rise,side(edge+flare*(t-.14)-.016)]),7)
    // Two-part shoulder-belt guide with a clear slot for the webbing.
    set('cockpit_belts_'+id)
    const c=formed?.084:bull?.094:.103
    const half=formed||bull?.031:.042
    const dx=formed?-.015:bull?-.031:-.033
    const dy=formed?-.023:bull?-.012:-.007
    const tilt=formed?1.02:bull?.31:.18
    const u=x+dx,v=y+dy
    for(const j of [-1,1]){
      box(black,u,v,side(c+j*half),.026,.023,.008,0,0,tilt,.003)
      box(alloy,u-Math.sin(tilt)*j*.008,v+Math.cos(tilt)*j*.008,side(c),.009,.005,2*half,.0,0,tilt,.002)
    }
    if(formed){
      // The mounting points and belt paths of VF-26 and A526 differ.
      const a=x-.15,b=y-.173
      box(alloy,a-.004,b+.002,side(.081),.006,.01,.051,0,0,.82)
      box(tab,a-.038,b-.035,side(.079),.021,.004,.033,0,0,.86,.002)
      for(const j of [-1,1])cyl(black,a-.005,b+.003,side(.081+j*.022),.0024,.012,0,.82,8)
    }
    set('cockpit_tub_'+id)
  }
}