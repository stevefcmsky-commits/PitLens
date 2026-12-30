import * as T from 'three'
import {ducts} from './ducts.mjs'

// Skin open compound sections. The radiator face is an inclined plane,
// so the two endpoints of its top edge need not share the inlet x.
export function channels(shop){
  const {begin,box,cyl,ring,pipe,add,sleeve,iron,silver,dark,bronze,rubber,bright}=shop
  const mm=xyz=>xyz.map(v=>v/1000)
  const line=(w,h,exponent,f)=>Array.from({length:40},(_,i)=>{
    const a=i*Math.PI/20,p=v=>Math.sign(v)*Math.abs(v)**exponent
    return f(p(Math.cos(a))*w,p(Math.sin(a))*h)
  })
  function passage(sections,seams){
    const curves=sections[0].map((_,i)=>new T.CatmullRomCurve3(sections.map(section=>new T.Vector3(...section[i]))))
    const pos=[],faces=[],N=curves.length
    for(let j=0;j<=28;j++){
      const rim=curves.map(c=>c.getPoint(j/28).toArray())
      for(const [i,pt] of rim.entries()){
        pos.push(...pt)
        const u=j*N+i,v=j*N+(i+1)%N
        if(j)faces.push(u,v,u-N,v,v-N,u-N)
      }
      if(seams.includes(j))pipe(j===0?iron:rubber,j===0?.004:.0026,[...rim,rim[0]],N)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(faces);g.computeVertexNormals();add(g,dark)
    for(const i of [1,19])pipe(iron,.0022,curves[i].getPoints(20).map(v=>v.toArray()),20)
  }
  for(const [id,{core,inlet,hoses,snorkel}] of Object.entries(ducts)){
    const [cx,cy,cz,length,width]=mm(core),angle=core[5]*Math.PI/180
    const a=length/2,b=width/2
    const spot=(x,y,z)=>[cx+x*Math.cos(angle)-y*Math.sin(angle),cy+x*Math.sin(angle)+y*Math.cos(angle),cz+z]
    begin('sidepods_core_'+id)
    for(const s of [-1,1]){
      box(iron,...spot(0,0,b*s),length,.078,.009,0,0,angle)
      box(silver,...spot((a+.005)*s,0,0),.036,.079,width+.01,0,0,angle,.01)
      for(let i=-2;i<=2;i++)cyl(bright,...spot((a+.005)*s,.042,i*b*.403),.006,.007,0,angle,6)
      box(dark,...spot(0,0,(b+.007)*s),length+.044,.028,.008,0,0,angle)
    }
    box(rubber,cx,cy,cz,length-.026,.059,width-.008,0,0,angle)
    const nx=Math.floor((a-.013)/.0039),nz=Math.floor((b-.007)/.0095)
    for(let j=-nz;j<=nz;j++)box(silver,...spot(0,0,.0095*j),length-.02,.068,.002,0,0,angle)
    for(let i=-nx;i<=nx;i++)box(iron,...spot(.0039*i,0,0),.0014,.065,width-.01,0,0,angle)
    // Fit brackets to each radiator's sloping rails. Both cores and the
    // plumbing behind the openings are inferred from the available volume.
    const alpine=id==='alp',haas=id==='haa'
    if(alpine||haas){
      for(const hand of [-1,1]){
        const z=hand*(b+.008)
        for(const u of alpine?[-a*.79,a*.59]:[-a*.74,0,a*.74]){
          box(iron,...spot(u,0,z),.028,.079,.009,0,0,angle,.003)
          for(const y of [-.027,.027]){
            cyl(bright,...spot(u,y,z+hand*.005),.004,.005,Math.PI/2,0,6)
          }
        }
        const x=(a+.005)*hand
        const [px,py,pz]=spot(x,haas?.013:0,b+.005)
        sleeve(bronze,px,py,pz,.003,.009,.018,'z',12)
        cyl(silver,px,py,pz+.01,.006,.006,Math.PI/2,0,6)
        if(alpine)pipe(dark,.004,[-1,0,1].map(i=>spot(x+hand*.018,.011,b*i*.94)),14)
        else for(const y of [-.012,.012])box(iron,...spot(x+hand*.018,y,0),.005,.007,width,0,0,angle,.002)
      }
    }
    begin('sidepods_lines_'+id)
    for(const s of [-1,1]){
      const [x,y,z]=spot(s*(a+.005),0,-b)
      cyl(bronze,x,y,z-.019,.022,.043,Math.PI/2,0,12)
      const route=hoses[s===1?1:0].map(mm)
      pipe(rubber,.017,[[x,y,z-.039],...route],26)
      for(const d of [.027,.035])ring(bright,x,y,z-d,.02,.002,'z')
      const [u,v,r]=route.at(-1)
      if(alpine||haas){
        // A ferrule, union and clamp at the inner end of each hose.
        for(const off of [-.012,.009])ring(bright,u+off,v,r,.02,.002)
        cyl(dark,u+.025,v,r,.019,.01,0,Math.PI/2,6)
      }
      sleeve(silver,u,v,r,.011,.02,.034)
      sleeve(bronze,u+.019,v,r,.011,.017,.011,'x',12)
    }
    begin('sidepods_duct_'+id)
    const sections=inlet.map(([x,y,z,w,h,sweep,rake,p])=>line(w,h,p,(u,v)=>mm([x+sweep*u+rake*v,y+v,z+u])))
    sections.push(line(b,a-.012,.5,(u,v)=>spot(v,.039,u)))
    passage(sections,[0,1,9,16,28])

    // Model the path down to the illustrative compressor. Attach to the
    // engine cover inspection, separate from the standard rotating parts.
    begin('engine-cover_inlet_'+id)
    const airway=snorkel.map(([x,y,w,h,taper,p])=>line(w,h,p,(u,v)=>mm([x,y+v,u*(1+taper*v/h)])))
    airway.push(line(49,48,.97,(u,v)=>mm([685+.56*v,613+.82*v,u])),
      line(43,43,1,(u,v)=>mm([775+.23*v,515+.975*v,u])),
      line(42,42,1,(u,v)=>mm([842,502+v,u])))
    passage(airway,[0,2,20,25,28])
    for(const x of [.823,.836])ring(bright,x,.502,0,.043,.002)
    if(alpine||haas){
      // Sample both faces from the same cross sections as the duct. The
      // divider angle follows the outer roll hoop of this car.
      begin('engine-cover_divider_'+id)
      const edges=alpine?[[63,34],[55,30],[49,29]]:[[54,12],[48,11],[44,12]]
      for(const sign of [-1,1]){
        const strip=edges.map(([base,crown],j)=>{
          const [x,y,w,h,t,p]=snorkel[j]
          const boundary=(z,d)=>mm([x,y+d*h*(1-(z/w)**(2/p))**(p/2),sign*z*(1+d*t)])
          return [boundary(base,-1),boundary(crown,1)]
        })
        const skin=new T.BufferGeometry()
        skin.setAttribute('position',new T.Float32BufferAttribute(strip.flat(2),3))
        skin.setIndex([0,2,1,1,2,3,2,4,3,3,4,5])
        skin.computeVertexNormals()
        add(skin,dark)
        for(const row of [strip[0],strip.at(-1)])pipe(iron,row===strip[0]?.0045:.0023,row,8)
        for(const edge of [0,1])pipe(iron,.003,strip.map(pair=>pair[edge]),14)
      }
      if(haas)pipe(iron,.0035,[[-.039,.891,-.042],[-.039,.89,0],[-.039,.891,.042]],14)
    }
  }
  // Items visible in F1i's uncovered A526 and MCL40 photographs.
  // Only their approximate locations are known. Hoses are illustrative.
  begin('sidepods_reservoir_alp')
  const centreX=.204,centreY=.296,centreZ=.455
  const tank=(x,r,h,m,n=32)=>cyl(m,centreX+x,centreY,centreZ,r,h,0,Math.PI/2,n)
  tank(0,.043,.234,dark)
  for(const side of [-1,1]){
    add(new T.SphereGeometry(.043,28,16).scale(.69,1,1),dark,centreX+side*.117,centreY,centreZ)
    tank(side*.081,.045,.014,iron)
    const x=centreX+side*.081
    const top=.412+(x-.088)*Math.tan(8*Math.PI/180)-.032
    box(iron,x,(top+.336)/2,centreZ,.016,top-.336,.016)
    box(silver,x,top-.006,centreZ,.018,.012,.079,0,0,.14,.002)
    for(const z of [-.029,.029])cyl(bright,x,top-.013,centreZ+z,.004,.006,0,0,6)
    ring(rubber,centreX+side*.092,centreY,centreZ,.043,.002)
  }
  tank(.153,.015,.032,bronze,8)
  tank(.172,.009,.019,silver,6)
  pipe(iron,.004,[[.383,.296,.455],[.427,.296,.447],[.445,.314,.399],[.457,.319,.303],[.482,.352,.24]])

  begin('engine-cover_auxiliary_mcl')
  const tilt=-.89
  const centre=(u,v,z)=>[1.102+u*Math.cos(tilt)-v*Math.sin(tilt),.59+u*Math.sin(tilt)+v*Math.cos(tilt),z]
  box(dark,...centre(0,0,0),.224,.042,.184,0,0,tilt)
  for(let i=-24;i<=24;i++)box(iron,...centre(i*.0045,0,0),.0016,.047,.181,0,0,tilt)
  for(let i=-8;i<=8;i++)box(silver,...centre(0,0,i*.011),.219,.05,.0018,0,0,tilt)
  for(const s of [-1,1]){
    box(silver,...centre(s*.119,0,0),.022,.055,.194,0,0,tilt,.007)
    box(iron,...centre(0,0,s*.094),.229,.053,.006,0,0,tilt)
    const start=centre(s*.119,0,s*.08)
    pipe(rubber,.011,[start,[start[0]+.042,start[1]-.011,s*.097],[1.197,.49,s*.113],[1.255,.397,s*.096]])
    cyl(bronze,1.255,.397,s*.096,.015,.023,0,0,8)
  }
}
