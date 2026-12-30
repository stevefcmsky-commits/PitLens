import * as T from 'three'

export const tailDates=['2026-05-01','2026-06-26','2026-09-04'] as const
export type TailVariant=0|1|2
export function tailVariant(date:string):TailVariant{
  return date===tailDates[2]?2:date===tailDates[1]?1:0
}

// A two-over-two weave, mapped continuously along the curved surface.
function carbonWeave(){
  const size=64,pixels=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const top=((Math.floor(x/8)+Math.floor(y/8))%4)<2
    const v=top?x:y
    const shade=Math.round((top?92:68)+13*Math.cos((v-3.5)*Math.PI/4)+5*(v%2))
    pixels.set([shade,shade+2,shade+5,255],4*(x+y*size))
  }
  const map=new T.DataTexture(pixels,size,size)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.generateMipmaps=true
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,roughness:.34,metalness:.28,side:T.DoubleSide})
}
function mapCarbon(g:T.BufferGeometry){
  const pos=g.getAttribute('position'),uv=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)-2.16,y=pos.getY(i)-.51,z=pos.getZ(i)
    uv.push(38*(.92*x-.72*z+.2*y),38*(.54*x+.75*z+1.13*y))
  }
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
}

// A teaching reconstruction of the Ferrari RV-TAIL pieces, referenced to
// this show car's pipe lip at (2.162, .584, 0). No dimensions are measured.
export class ExhaustWing{
  readonly group=new T.Group()
  private central=new T.Group()
  private slotted=new T.Group()
  private fullSides=new T.Group()
  private shortSides=new T.Group()
  private carbon=carbonWeave()
  private titanium=new T.MeshStandardMaterial({color:0x887767,roughness:.32,metalness:.76})
  variant:TailVariant=0
  constructor(){
    this.group.add(this.central,this.slotted,this.fullSides,this.shortSides)
    // Chordwise and spanwise loft. The underside and rounded leading edge
    // form a closed section, with a hollow slot between the two Monza strips.
    this.foil(this.central,-.066,.066,0,1,0)
    this.foil(this.slotted,-.066,.066,0,.54,0)
    this.foil(this.slotted,-.066,.066,.66,1,0)
    for(const sign of [-1,1]){
      for(const [container,extent] of [[this.fullSides,.134],[this.shortSides,.105]] as const){
        for(const level of [1,2])this.foil(container,sign*.058,sign*extent,0,1,level)
      }
      const cheek=new T.Shape()
      cheek.moveTo(2.132,.481)
      cheek.lineTo(2.173,.526)
      cheek.quadraticCurveTo(2.202,.543,2.248,.589)
      cheek.lineTo(2.254,.586)
      cheek.lineTo(2.229,.504)
      cheek.lineTo(2.193,.48)
      cheek.closePath()
      const panel=new T.Mesh(new T.ExtrudeGeometry(cheek,{depth:.003,bevelEnabled:true,bevelThickness:.0006,bevelSize:.0005,bevelSegments:2}),this.carbon)
      mapCarbon(panel.geometry)
      panel.position.z=sign*.058-.0015
      this.group.add(panel)
      for(const [x,y] of [[2.17,.493],[2.208,.511],[2.23,.56]]){
        const bolt=new T.Mesh(new T.CylinderGeometry(.003,.003,.004,12),this.titanium)
        bolt.rotation.x=Math.PI/2;bolt.position.set(x,y,sign*.0605)
        this.group.add(bolt)
      }
    }
    this.set(0)
  }
  private foil(parent:T.Group,start:number,end:number,from:number,to:number,level:number){
    const verts:number[]=[],idx:number[]=[]
    const rows=level?12:32,edges=32
    for(let i=0;i<=rows;i++){
      const z=T.MathUtils.lerp(start,end,i/rows)
      const span=level?(Math.abs(z)-.058)/.076:Math.abs(z)/.066
      for(let j=0;j<edges;j++){
        const angle=2*Math.PI*j/edges
        const u=(1-Math.cos(angle))*.5,t=from+(to-from)*u
        const thickness=(.75+.35*Math.cos(angle))*Math.sin(angle)*(level?.0019:.0034)*Math.sqrt(to-from)
        let x,y
        if(!level){
          x=2.168+.077*t+.008*span*span*t
          y=.516+.025*t+.033*t*t+.012*span*span*t+thickness
        }else{
          x=2.135+.069*t+.012*(level-1)+.014*span*span
          y=.473+.027*(level-1)+.012*t+.022*t*t-.011*span+thickness
        }
        verts.push(x,y,z)
        const a=i*edges+j,b=i*edges+(j+1)%edges
        if(i<rows)idx.push(a,a+edges,b,b,a+edges,b+edges)
      }
    }
    for(const edge of [0,rows*edges]){
      for(let i=1;i<edges-1;i++)idx.push(edge,edge+i+(edge?1:0),edge+i+(edge?0:1))
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setIndex(idx);g.computeVertexNormals();mapCarbon(g)
    parent.add(new T.Mesh(g,this.carbon))
  }
  set(variant:TailVariant){
    this.variant=variant
    this.central.visible=variant===0
    this.slotted.visible=variant===2
    this.fullSides.visible=variant!==2
    this.shortSides.visible=variant===2
  }
}
