import {detailHardware} from './module-detail.mjs'
import {seatInserts} from './seat-inserts.mjs'
import {induction} from './induction.mjs'
import {coolers} from './coolers.mjs'
import {rockers} from './rockers.mjs'
import {channels} from './channels.mjs'
import {teams} from '../src/teams.ts'
// Build lightweight teaching cutaways. Each moving piece has its own pivot;
// all stationary faces of a material share one primitive.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {NodeIO,Document} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dedup,prune,meshopt,weld} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {piston,rodLength,borePitch,valvePhase,valveLift,gearsFor,toothCounts,totalTeeth} from '../src/kinematics.ts'

const doc=new Document(),scene=doc.createScene(),buf=doc.createBuffer()
doc.getRoot().setDefaultScene(scene)
const pi=Math.PI,turn=pi*2,q=pi/2
function metal(name,hex,metallic=.7,roughness=.33,glow=0){
  const c=new T.Color(hex)
  return doc.createMaterial(name).setBaseColorFactor([...c.toArray(),1]).setMetallicFactor(metallic)
    .setRoughnessFactor(roughness).setEmissiveFactor(c.multiplyScalar(glow).toArray()).setDoubleSided(true)
}
const silver=metal('Cast alloy',0xc0c5c7,.8,.33)
const bright=metal('Machined steel',0xe6e6e0,.89,.2)
const iron=metal('Steel',0x7f868c)
const dark=metal('Gunmetal',0x353b44,.62,.42)
const rubber=metal('Insulator',0x161b22,.07,.53)
const copper=metal('Copper',0xde8040,.8,.29)
const bronze=metal('Bronze',0xbb9060)
const burnt=metal('Manifold',0x977c66,.66,.42)
const red=metal('Oxide red',0xb62a21,.4,.4)
const orange=metal('HV cable',0xff680b,.15,.35)
const led=metal('LED',0xf4190c,.11,.29,1.24)
const batches=new Map()
let key
function add(g,material,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  if(!batches.has(key))batches.set(key,new Map())
  const set=batches.get(key)
  if(!set.has(material))set.set(material,{pos:[],normal:[],index:[]})
  const {pos,normal,index}=set.get(material),offset=pos.length/3
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
  for(const v of g.attributes.position.array)pos.push(v)
  for(const v of g.attributes.normal.array)normal.push(v)
  if(g.index)for(const i of g.index.array)index.push(i+offset)
  else for(let i=0;i<g.attributes.position.count;i++)index.push(i+offset)
}
const box=(m,x,y,z,w,h,d,rx=0,ry=0,rz=0,r=0)=>add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,x,y,z,rx,ry,rz)
const cyl=(m,x,y,z,r,h,rx=0,rz=0,n=24,base=r,open=false)=>add(new T.CylinderGeometry(r,base,h,n,1,open),m,x,y,z,rx,0,rz)
const shaft=(m,x,y,z,r,h,n=32)=>cyl(m,x,y,z,r,h,0,q,n)
const ring=(m,x,y,z,r,t,axis='x')=>add(new T.TorusGeometry(r,t,8,36),m,x,y,z,axis==='y'?q:0,axis==='x'?q:0)
const pipe=(m,r,points,steps=16)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),steps,r,10),m)
function circle(n,draw,offset=0){
  for(let i=0;i<n;i++){
    const a=turn*i/n+offset
    draw(Math.cos(a),Math.sin(a),a,i)
  }
}

// Revolved section. Coordinates are [distance along the axis, radius].
function lathe(m,x,y,z,profile,axis='x',segments=40){
  const g=new T.LatheGeometry(profile.map(([d,r])=>new T.Vector2(r,d)),segments)
  add(g,m,x,y,z,axis==='z'?q:0,0,axis==='x'?-q:0)
}
function sleeve(m,x,y,z,inner,outer,length,axis='x',n=40){
  const h=length/2
  lathe(m,x,y,z,[[-h,inner],[-h,outer],[h,outer],[h,inner],[-h,inner]],axis,n)
}

// Alternative packaging for the five power-unit families. The visible cable
// runs are illustrative. They follow the coil connectors and the intake side
// of the head, not confidential manufacturer drawings.
function ignition({id,pu},s,yz,bank,tube){
  const [feed,track,lift]=({
    Ferrari:[1,-.029,.318],Mercedes:[-1,-.033,.32],
    Honda:[1,.027,.324],'Red Bull Ford':[-1,.029,.317],Audi:[1,-.025,.326]
  })[pu]
  const exit={fer:.165,haa:.148,cad:.155,mcl:.161,mer:.169,alp:.15,wil:.142,rbr:.167,vca:.147,amr:.158,aud:.151}[id]*feed
  key='v6_covers_'+id
  const path=(x,d=lift,t=track)=>[x,...yz(d,t)]
  const far=-feed*.126
  pipe(rubber,.0053,[path(far),path(0),path(exit*.76),path(exit,lift+.005),path(exit+feed*.024,.311,track*.7)],18)
  bank(dark,exit+feed*.029,.311,track*.7,.026,.02,.024,.003)
  bank(silver,exit+feed*.021,.311,track*.7,.004,.022,.026)
  for(const k of [-1,1]){
    const x=k*borePitch*.55
    bank(iron,x,(lift+.303)/2,track,.009,lift-.291,.015,.002)
    tube(bright,x,lift+.007,track,.003,.003,6)
  }
  for(let j=0;j<3;j++){
    const {x}=piston(2*j+Number(s>0),0)
    pipe(rubber,.0032,[path(x,.311,0),path(x,.32,track*.23),path(x+.01*feed,lift,track)],8)
    bank(dark,x,.313,track*.28,.014,.017,.013,.002)
    bank(bronze,x,.32,track*.31,.009,.004,.006)
  }
}
function engine(){
  key='v6_case'
  box(dark,0,-.074,0,.37,.041,.148,0,0,0,.013)
  box(iron,0,-.055,0,.375,.008,.156)
  for(let i=-7;i<=7;i++)box(iron,i*.023,-.08,0,.005,.033,.151)
  for(const x of [-1.5,-.5,.5,1.5].map(v=>v*borePitch)){
    box(iron,x,0,0,.016,.12,.082,0,0,0,.01)
    sleeve(silver,x,0,0,.023,.036,.019)
    for(const sign of [-1,1])cyl(bright,x,-.06,sign*.069,.006,.015,0,0,6)
    key='v6_crank'
    shaft(bright,x,0,0,.0225,.021)
    key='v6_case'
  }
  for(const s of [-1,1]){
    const a=s*pi/4,k=Math.SQRT1_2
    // d increases along the bore. t runs across its bank, positive outboard.
    const yz=(d,t=0)=>[k*(d-t),s*k*(d+t)]
    const bank=(m,x,d,t,w,h,b,r=0)=>box(m,x,...yz(d,t),w,h,b,a,0,0,r)
    const tube=(m,x,d,t,r,h,n=14)=>cyl(m,x,...yz(d,t),r,h,a,0,n)
    key='v6_covers'
    bank(dark,0,.276,0,.361,.005,.11)
    for(const side of [-1,1])for(let j=-3;j<=3;j++)tube(bright,j*.056,.302,.046*side,.004,.007,6)
    key='v6_injection'
    shaft(iron,0,...yz(.268,-.079),.008,.321,14)
    for(const end of [-1,1]){
      shaft(bright,end*.159,...yz(.268,-.079),.01,.013,6)
      shaft(bronze,end*.168,...yz(.268,-.079),.006,.007,12)
    }
    key='v6_heads'
    for(const d of [.182,.201])bank(d===.182?silver:iron,0,d,0,.362,.012,.118,.004)
    for(let j=-3;j<=3;j+=2){
      const x=j*borePitch/2+s*.011
      bank(silver,x,.23,0,.012,.067,.087,.004)
      bank(iron,x,.266,0,.015,.016,.086,.004)
      for(const side of [-1,1])tube(bright,x,.273,.035*side,.004,.008,6)
    }
    for(const side of [-1,1]){
      key='v6_cam'+(s>0?1:0)+(side>0?'1':'0')
      shaft(bright,0,0,0,.0075,.388)
      shaft(bronze,-.19,0,0,.015,.011)
      shaft(iron,-.199,0,0,.006,.007,6)
      for(let j=-3;j<=3;j+=2)shaft(bronze,j*borePitch/2+s*.011,0,0,.012,.013)
      for(let j=0;j<3;j++){
        const index=2*j+Number(s>0),{x}=piston(index,0)
        const phase=valvePhase(index,side<0,0)+a+pi
        for(const dx of [-.017,.017]){
          // A narrow lobe on the base circle. The high point meets the follower at peak lift.
          const outline=new T.Shape()
          circle(48,(c,t,ang,i)=>{
            const r=.01+valveLift(ang-phase)
            outline[i?'lineTo':'moveTo'](-t*r,c*r)
          })
          outline.closePath()
          add(new T.ExtrudeGeometry(outline,{depth:.011,bevelEnabled:false}).translate(0,0,-.0055).rotateY(q),iron,x+dx)
        }
      }
    }
    for(let j=0;j<3;j++){
      const index=2*j+Number(s>0),{x}=piston(index,0)
      key='v6_case'
      if(s<0){
        tube(iron,x,.119,0,.045,.116,36)
        for(let i=0;i<6;i++)tube(silver,x,.074+i*.018,0,.048,.005,32)
      }else{
        // Leave the near side of each liner cut away for a clear sight line.
        add(new T.CylinderGeometry(.041,.041,.108,24,1,true,q,pi),iron,x,...yz(.119),a)
        for(const dx of [-.047,.047])tube(iron,x+dx,.118,0,.003,.117)
      }
      for(const side of [-1,1]){
        for(const dx of [-.017,.017]){
          key='v6_heads'
          tube(bronze,x+dx,.218,side*.017,.007,.022)
          tube(iron,x+dx,.217,side*.017,.009,.015)
          key='v6_valve'+index+(side>0?'1':'0')
          tube(bright,x+dx,.211,side*.017,.0026,.068)
          tube(silver,x+dx,.178,side*.017,side>0?.014:.0165,.003,24)
          tube(dark,x+dx,.244,side*.017,.01,.012)
          tube(bright,x+dx,.249,side*.017,.01,.002)
        }
      }
      key='v6_heads'
      tube(bright,x,.218,0,.004,.069)
      tube(bronze,x,.247,0,.007,.015,6)
      // A direct injector between the intake valves, clear of the plug.
      key='v6_injection'+index
      const angle=a-s*Math.atan(.5)
      const injector=(m,d,r,h,n=12)=>cyl(m,x,...yz(d,-.034-(d-.178)*.5),r,h,angle,0,n)
      injector(bright,.189,.003,.026)
      injector(bronze,.207,.006,.02)
      injector(iron,.232,.0075,.04)
      injector(bright,.252,.009,.01,6)
      injector(silver,.261,.005,.014)
      box(rubber,x+.009,...yz(.242,-.066),.016,.017,.013,angle,0,0,.003)
      key='v6_covers'
      bank(rubber,x,.306,0,.03,.012,.029,.004)
      if(j===0)for(const team of teams)ignition(team,s,yz,bank,tube)
      key='v6_manifold'
      pipe(bronze,.017,[[x,...yz(.195,.052)],[x,.084,s*.216],[x+.056,.015+j*.041,s*.253],[.19,.024+j*.042,s*(.242-j*.03)],[.247,.066,s*.211],[.282,.098,s*.191]],26)
      cyl(burnt,x,.096,s*.187,.023,.024,q,0,24)
      ring(silver,x,.096,s*.198,.022,.002,'z')
      key='v6_intake'
      pipe(iron,.022,[[x+.032*s,...yz(.191,-.049)],[x+.017*s,.207,.064*s],[x,.248,.052*s],[x,.29,.051*s]],14)
      cyl(bright,x,.251,.052*s,.026,.011)
    }
    key='v6_manifold'
    pipe(burnt,.032,[[.258,.074,.208*s],[.307,.11,.183*s],[.353,.125,.116*s],[.418,.12,0]],21)
    ring(silver,.27,.086,s*.201,.033,.002)
    key='v6_case'
    shaft(dark,s*.179,0,0,.065,.033)
    sleeve(silver,s*.198,0,0,.023,.049,.018)
    circle(10,(c,t)=>shaft(bright,s*.198,.056*c,.056*t,.0045,.009,6))
    key='v6_crank'
    shaft(bright,s*.19,0,0,.0225,.063)
    for(let j=-1;j<=1;j++){
      const x=j*borePitch+s*.031
      shaft(iron,x,0,0,.0225,.018)
    }
  }
  // Unite both banks below the shaft and meet the hot scroll's inlet.
  key='v6_manifold'
  pipe(burnt,.034,[[.409,.12,0],[.478,.128,-.004],[.549,.162,-.081],[.56,.246,-.202],[.56,.309,-.199],[.56,.31685,-.162]],32)
  ring(bright,.56,.31685,-.165,.033,.002,'z')
  key='v6_crank'
  shaft(copper,-.223,0,0,.019,.014,12)
  for(let i=0;i<6;i++){
    const {x,pinY,pinZ}=piston(i,0)
    const angle=Math.atan2(pinZ,pinY),dx=i%2?.019:-.019
    shaft(bright,x,pinY,pinZ,.021,.022)
    shaft(iron,x+dx,pinY,pinZ,.023,.016)
    shaft(iron,x-dx*.51,pinY,pinZ,.021,.004)
    box(iron,x+dx,0,0,.018,.08,.043,angle,0,0,.005)
    shaft(dark,x+dx,-pinY,-pinZ,.029,.018)
    key='v6_rod'+i
    box(iron,0,rodLength/2,0,.006,rodLength*.66,.019)
    for(const s of [-1,1]){
      box(silver,0,rodLength/2,.009*s,.013,rodLength*.65,.004)
      cyl(bright,0,-.012,s*.024,.0036,.022,0,0,6)
    }
    sleeve(silver,0,0,0,.0211,.028,.018,'x',24)
    sleeve(silver,0,rodLength,0,.0093,.014,.017,'x',24)
    key='v6_piston'+i
    lathe(silver,0,0,0,[[-.019,.034],[-.019,.039],[.009,.039],[.009,.038],[.022,.038],[.023,.04],[.024,.04],[.024,.029],[.021,.026],[.021,0]],'y')
    for(const d of [.011,.016,.02]){
      cyl(dark,0,d,0,.0397,.0036,0,0,36)
      cyl(d===.011?bronze:bright,0,d,0,.04,.0018,0,0,36)
    }
    sleeve(iron,0,0,0,.005,.0092,.079,'x',24)
    key='v6_crank'
  }
}
function turbo(){
  key='turbo_case'
  sleeve(dark,0,0,0,.021,.034,.099)
  for(const x of [-.043,-.029,0,.029,.043])sleeve(iron,x,0,0,.022,.039,.005)
  cyl(bronze,0,.042,0,.013,.028,0,0,6)
  sleeve(silver,0,.056,0,.006,.01,.011,'y')
  for(const s of [-1,1]){
    key='turbo_bearings'
    sleeve(bronze,.038*s,0,0,.009,.016,.029)
    sleeve(silver,.047*s,0,0,.016,.023,.007)
    circle(12,(c,t)=>shaft(iron,.052*s,c*.019,t*.019,.0028,.008,10))
    key=s<0?'turbo_cold':'turbo_hot'
    const m=s>0?burnt:silver,x=s*.09
    const R=s<0?.053:.048,L=s<0?.033:.037
    // Vary the section and centreline together to form the two scrolls.
    const scroll=new T.BufferGeometry(),points=[],faces=[]
    for(let i=0;i<=84;i++){
      const t=i/84,a=turn*t+.11,r=.011+.018*t
      circle(20,(c,w,b,j)=>{
        const d=R+.004+r*(1+c)
        points.push(x+r*w,Math.cos(a)*d*s,-Math.sin(a)*d*s)
        const u=i*20+j,v=i*20+(j+1)%20
        if(i)faces.push(u,v,v-20,u,v-20,u-20)
      })
    }
    scroll.setAttribute('position',new T.Float32BufferAttribute(points,3))
    scroll.setIndex(faces);scroll.computeVertexNormals()
    add(scroll,m)
    const d=R+.033
    pipe(m,.029,[[x,d*s,.009*s],[x,d*s,-.02*s],[x,d*.91*s,-.083*s],[x,d*.85*s,-.132*s]])
    sleeve(iron,x,d*.85*s,-.135*s,.026,.033,.012,'z')
    sleeve(m,x,d*.85*s,-.151*s,.026,.029,.022,'z')
    ring(bright,x,d*.85*s,-.162*s,.03,.003,'z')
    lathe(m,0,0,0,[[.099,.06],[.111,.064],[.121,.045],[.143,.043],[.145,.039],[.119,.039],[.096,.055],[.099,.06]].map(([a,r])=>[s*a,r]))
    ring(bright,s*.144,0,0,.043,.003)
    sleeve(iron,.061*s,0,0,.012,R+.015,.012)
    ring(dark,.057*s,0,0,R+.011,.003)
    circle(12,(c,t)=>shaft(bright,.053*s,c*(R+.008),t*(R+.008),.004,.008,6))
    key='turbo_rotor'
    // Twisted impeller blades follow the hub radius out to the shroud.
    const bladeMat=s>0?bronze:bright
    lathe(bladeMat,0,0,0,[[.071,.009],[.071,R],[.075,R],[.079,.032],[.092,.017],[.116,.009],[.071,.009]].map(([a,r])=>[s*a,r]))
    circle(s<0?14:11,(c,t,a,index)=>{
      const blade=new T.BufferGeometry(),pos=[],indices=[]
      for(let i=0;i<=12;i++){
        const u=i/12*(s<0&&index%2?.63:1)
        const inner=.009+.032*(1-u)**3,outer=R-(R-.035)*u
        for(let j=0;j<3;j++){
          const v=j/2,rad=inner+(outer-inner)*v,b=a+s*(u*.8+v*.29*(1-u))
          pos.push(s*(.075+u*L),rad*Math.cos(b),rad*Math.sin(b))
          const k=i*3+j
          if(i&&j)indices.push(k,k-1,k-4,k,k-4,k-3)
        }
      }
      blade.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      blade.setIndex(indices);blade.computeVertexNormals()
      add(blade,bladeMat)
    })
    shaft(copper,s*.12,0,0,.009,.011,6)
  }
  shaft(bright,0,0,0,.0088,.252)
}

function motor(){
  key='electric_case'
  sleeve(dark,.014,0,0,.082,.089,.16)
  for(let j=0;j<14;j++)sleeve(j%4===0?iron:dark,-.064+j*.012,0,0,.088,.096,.004)
  sleeve(iron,.102,0,0,.026,.088,.016)
  sleeve(bronze,.109,0,0,.016,.029,.015)
  key='electric_cap'
  sleeve(silver,-.095,0,0,.029,.093,.009)
  sleeve(dark,-.103,0,0,.032,.076,.009)
  sleeve(bronze,-.11,0,0,.015,.032,.018)
  circle(12,(c,s,a)=>{
    shaft(bright,-.104,.084*c,.084*s,.005,.013,6)
    box(iron,-.111,.054*c,.054*s,.009,.04,.006,a)
  })
  key='electric_stator'
  sleeve(iron,0,0,0,.073,.081,.135)
  for(let i=-6;i<=6;i++)sleeve(dark,.01*i,0,0,.078,.0815,.002)
  circle(18,(c,s,a)=>{
    box(iron,0,.063*c,.063*s,.135,.022,.009,a)
    box(silver,0,.053*c,.053*s,.137,.004,.016,a)
    key='electric_coils'
    for(let j=0;j<4;j++){
      const r=.056+j*.0045
      const turnPath=[[-.064,-.007],[.064,-.007],[.075,-.006],[.078,0],[.075,.006],[.064,.007],[-.064,.007],[-.075,.006],[-.078,0],[-.075,-.006],[-.064,-.007]]
      pipe(copper,.002,turnPath.map(([x,t])=>[x,r*c-t*s,r*s+t*c]),24)
    }
    key='electric_stator'
  })
  key='electric_case'
  box(dark,.054,.108,0,.081,.031,.097,0,0,0,.008)
  for(const s of [-1,0,1]){
    pipe(orange,.008,[[.023,.107,.03*s],[-.046,.125,.031*s],[-.114,.117,.035*s],[-.16,.059,.052*s]])
    shaft(iron,.011,.107,.03*s,.013,.034,12)
    shaft(rubber,-.159,.059,.052*s,.012,.024)
    shaft(copper,-.174,.059,.052*s,.007,.009)
  }
  key='electric_rotor'
  shaft(bright,0,0,0,.015,.31)
  shaft(iron,0,0,0,.043,.14)
  circle(12,(c,s,a)=>{
    box(bronze,0,.045*c,.045*s,.133,.005,.019,a)
    shaft(bright,-.073,.035*c,.035*s,.0035,.009,6)
  })
  for(let i=-3;i<=3;i++)sleeve(dark,i*.021,0,0,.042,.049,.004)
  shaft(silver,-.133,0,0,.023,.023)
  circle(15,(c,s,a)=>box(iron,-.134,.023*c,.023*s,.02,.006,.004,a))
}

function battery(){
  key='battery_case'
  box(dark,0,-.054,0,.614,.012,.418,0,0,0,.005)
  for(const s of [-1,1]){
    box(dark,.301*s,.002,0,.012,.113,.417,0,0,0,.004)
    box(dark,0,.002,.203*s,.61,.113,.012,0,0,0,.004)
    box(iron,0,.054,.204*s,.618,.009,.019)
    for(let j=0;j<8;j++)box(iron,0,-.041+j*.011,.209*s,.565,.004,.011)
    for(let j=0;j<10;j++)cyl(bright,-.267+.059*j,.06,.204*s,.005,.007,0,0,6)
    shaft(rubber,.321,.012,.065*s,.024,.048)
    pipe(orange,.012,[[.337,.012,.065*s],[.39,.019,.068*s],[.43,.072,.071*s],[.41,.108,.090*s]])
    box(dark,.409,.108,.09*s,.036,.026,.034,0,0,0,.005)
    shaft(copper,.426,.108,.09*s,.009,.011)
  }
  key='battery_cooling'
  box(silver,0,-.045,0,.582,.006,.38)
  for(let j=-4;j<=4;j++){
    const z=j*.04
    pipe(bronze,.004,[[-.277,-.038,z-.01],[.21,-.038,z-.01],[.27,-.038,z-.01],[.281,-.038,z],[.27,-.038,z+.01],[.21,-.038,z+.01],[-.277,-.038,z+.01]],36)
  }
  for(const s of [-1,1])cyl(iron,-.28,-.038,s*.09,.008,.186,q)
  for(let i=0;i<8;i++){
    const x=-.245+i*.07
    for(const s of [-1,1]){
      key='battery_modules'
      for(let j=-3;j<=3;j++){
        box(silver,x+j*.009,.012,.098*s,.008,.087,.167)
        box(dark,x+j*.009,.056,.098*s,.007,.004,.149)
      }
      for(const z of [.04,.157])box(iron,x,.014,z*s,.067,.093,.009)
      for(const z of [.029,.166]){
        cyl(rubber,x,.06,z*s,.011,.009,0,0,12)
        key='battery_bus'
        cyl(copper,x,.066,z*s,.008,.011,0,0,12)
        cyl(silver,x,.073,z*s,.0045,.005,0,0,6)
      }
      if(i<7)box(copper,x+.035,.068,(i%2?.029:.166)*s,.072,.004,.012)
      pipe(orange,.0017,[[x,.067,.029*s],[x+.012,.075,.016*s],[x+.014,.076,.006*s]],6)
    }
  }
  box(copper,-.245,.068,0,.012,.004,.06)
  box(rubber,0,.076,0,.537,.011,.017)
  for(const s of [-1,1])pipe(copper,.005,[[.245,.068,.029*s],[.28,.063,.033*s],[.286,.019,.063*s],[.306,.012,.065*s]])
}
function gear(n,width){
  const line=new T.Shape(),r=n*.002
  for(let i=0;i<n;i++)for(const [t,dr] of [[-.37,-.003],[-.22,.001],[-.13,.003],[.13,.003],[.22,.001],[.37,-.003]]){
    const a=(i+t)*turn/n
    line[i===0&&t===-.37?'moveTo':'lineTo']((r+dr)*Math.cos(a),(r+dr)*Math.sin(a))
  }
  line.closePath()
  const hole=new T.Path()
  hole.absarc(0,0,.015,0,turn,false);line.holes.push(hole)
  if(r>.047)circle(8,(c,s)=>{
    const hole=new T.Path(),radius=(r+.022)/2
    hole.absarc(radius*c,radius*s,Math.min(.012,(r-.038)*.37),0,turn,false)
    line.holes.push(hole)
  })
  return new T.ExtrudeGeometry(line,{depth:width,bevelEnabled:false,curveSegments:10}).translate(0,0,-width/2).rotateY(q)
}
function gearbox(){
  key='gearbox_case'
  box(dark,0,-.114,0,.585,.047,.307,0,0,0,.016)
  for(const s of [-1,1]){
    box(iron,s*.257,-.032,0,.032,.17,.293,0,0,0,.018)
    for(const side of [-1,1]){
      shaft(dark,s*.258,0,side*.07,.054,.044)
      shaft(silver,s*.265,0,side*.07,.036,.038)
      shaft(bronze,s*.269,0,side*.07,.024,.044)
      circle(6,(c,t)=>shaft(bright,s*.28,c*.043,side*.07+t*.043,.004,.007,6))
    }
    for(let i=0;i<11;i++)box(iron,-.25+i*.05,-.098,.154*s,.014,.068,.013)
  }
  key='gearbox_selector'
  shaft(iron,0,.122,-.07,.009,.498)
  for(let i=0;i<4;i++){
    const x=-.1755+i*.117
    shaft(bronze,x,.122,-.07,.016,.042,12)
    box(silver,x,.079,-.07,.01,.084,.018,0,0,0,.004)
    const fork=new T.TorusGeometry(.037,.005,6,32,pi*1.28)
    add(fork,bronze,x,0,-.07,0,q,0)
    for(const s of [-1,1])shaft(iron,x+.019*s,.122,-.07,.019,.005)
  }
  key='gearbox_drive'
  shaft(bright,0,0,0,.016,.661)
  key='gearbox_driven'
  shaft(bright,0,0,0,.015,.639)
  toothCounts.forEach((n,i)=>{
    const x=-.20475+i*.0585
    for(const driven of [false,true]){
      key=driven?'gearbox_gear'+i:'gearbox_drive'
      const teeth=driven?totalTeeth-n:n
      // On opposite sides of the line of centres one tooth meets one space.
      const angle=driven?-pi+pi/teeth:0
      add(gear(teeth,.029),driven?iron:silver,x,0,0,angle)
      shaft(bronze,x,0,0,.026,.039)
      shaft(iron,x,0,0,.02,.051)
      if(i%2===0){
        shaft(dark,x+.02925,0,0,.033,.012)
        sleeve(silver,x+.02925,0,0,.028,.032,.014,'x',24)
        circle(8,(c,s,a)=>box(bronze,x+.019,.027*c,.027*s,.007,.006,.01,a))
      }
    }
  })
}
// Example front disc from Brembo's 2026 Miami data. Six rows of 240
// radial passages; row layout and inner diameter are illustrative.
function carbonDisc(){
  const vertices=[],indices=[],rows=6,count=240,step=.0035
  for(let i=0;i<count;i++)for(let j=0;j<rows;j++){
    const a=i*turn/count,z=(j-(rows-1)/2)*step,base=vertices.length/3
    // Eight facets per passage. Inner and outer openings are joined all the
    // way through. Each corner of the surrounding tile is shared with its neighbours.
    circle(8,(c,s,b,k)=>{
      const f=Math.max(Math.abs(c),Math.abs(s))
      for(const r of [.106,.165]){
        const h=a+c*pi/(count*f),u=c*.00125,v=s*.00125
        vertices.push(r*Math.cos(h),r*Math.sin(h),z+s*step/(2*f))
        const t=Math.sqrt(r*r-u*u)
        vertices.push(t*Math.cos(a)-u*Math.sin(a),t*Math.sin(a)+u*Math.cos(a),z+v)
      }
      const p=base+4*k,n=base+4*((k+1)%8)
      indices.push(p,p+1,n,n,p+1,n+1,p+2,n+2,p+3,p+3,n+2,n+3,p+1,p+3,n+1,n+1,p+3,n+3)
    })
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices);g.computeVertexNormals()
  add(g,metal('Vented carbon',0x606570,.29,.49))
  const carbon=metal('Carbon friction',0x65666a,.36,.45)
  for(const s of [-1,1]){
    sleeve(carbon,0,0,.01325*s,.106,.165,.0055,'z',480)
    for(let i=0;i<17;i++)add(new T.TorusGeometry(.108+i*.0034,.00016,4,120),i%4?rubber:iron,0,0,.016*s)
    circle(18,(c,t,a)=>{
      box(iron,.103*c,.103*t,.011*s,.013,.014,.013,0,0,a,.002)
      cyl(bronze,.1*c,.1*t,.018*s,.005,.006,q,0,6)
    })
  }
}
function brake(){
  key='brakes_disc'
  carbonDisc()
  key='brakes_hub'
  lathe(iron,0,0,0,[[-.021,.032],[-.017,.066],[-.007,.076],[-.007,.102],[.007,.102],[.007,.078],[.027,.06],[.03,.032],[-.021,.032]],'z',72)
  circle(12,(c,s,a)=>{
    cyl(bronze,.088*c,.088*s,.007,.008,.012,q,0,12)
    cyl(bright,.088*c,.088*s,.015,.005,.006,q,0,6)
    box(dark,.069*c,.069*s,.015,.028,.006,.007,0,.64,a)
  })
  for(const s of [-1,1]){
    sleeve(dark,0,0,s*.035,.025,.052,.019,'z')
    sleeve(silver,0,0,s*.053,.02,.038,.03,'z')
    sleeve(iron,0,0,s*.074,.018,.031,.021,'z',12)
    sleeve(bright,0,0,s*.083,.017,.022,.01,'z')
  }
  for(const s of [-1,1]){
    key='brakes_pad'
    for(const [m,z,thick] of [[dark,.024,.014],[iron,.033,.004]]){
      const face=new T.Shape()
      face.absarc(0,0,.159,-.56,.56,false)
      face.absarc(0,0,.112,.56,-.56,true)
      face.closePath()
      add(new T.ExtrudeGeometry(face,{depth:thick,bevelEnabled:false}),m,0,0,z*s-thick/2)
    }
    for(let j=-1;j<=1;j++){
      const a=j*.363,r=.136,x=Math.cos(a)*r,y=Math.sin(a)*r
      key='brakes_pistons'
      cyl(silver,x,y,s*.047,.018,.024,q)
      for(const d of [.039,.045])ring(rubber,x,y,d*s,.018,.0014,'z')
      sleeve(bronze,x,y,s*.038,.012,.019,.006,'z',24)
      key='brakes_caliper'
      sleeve(red,x,y,s*.06,.019,.027,.031,'z',30)
      cyl(red,x,y,s*.076,.025,.012,q)
      cyl(iron,x,y,s*.083,.017,.003,q,0,16)
      cyl(bright,x,y,s*.086,.008,.005,q,0,6)
      box(red,x+.021,y,s*.065,.045,.038,.027,0,0,a,.007)
    }
    pipe(bronze,.003,[[.13,-.066,.077*s],[.157,-.075,.078*s],[.172,0,.081*s],[.156,.075,.078*s],[.13,.066,.077*s]])
    cyl(bright,.129,.075,.077*s,.006,.017,0,0,6)
  }
  for(const a of [-.35,0,.35])box(red,.181*Math.cos(a),.181*Math.sin(a),0,.024,.027,.15,0,0,a,.006)
}

// Left-hand FW48 inspection rig, fitted to the reconstructed inlet section.
// The arrangement under the bodywork is an example, not a Williams drawing.
function variants(){
  const shop={begin:name=>{key=name},box,cyl,ring,pipe,add,sleeve,iron,silver,dark,bronze,rubber,bright}
  channels(shop)
  rockers(shop)
  induction(shop,teams)
  coolers(shop)
  // One pair per distinct pitch radius. Choose each pair per car at load time.
  for(const n of new Set(teams.flatMap(t=>gearsFor(t.id)))){
    key='gearbox_drive_'+n
    add(gear(n,.029),silver)
    key='gearbox_driven_'+n
    add(gear(totalTeeth-n,.029),iron,0,0,0,-pi+pi/(totalTeeth-n))
  }
}
function details(){
  key='exhaust_case'
  cyl(burnt,0,0,0,.054,.77,0,-q,40,.044,true)
  for(const x of [-.35,-.14,.16,.36])ring(iron,x,0,0,.049+x*.013,.002)
  ring(bright,.385,0,0,.054,.002)
  key='rain-light_case'
  box(rubber,-.024,0,0,.041,.117,.092,0,0,0,.008)
  box(dark,-.003,0,0,.009,.112,.087,0,0,0,.004)
  for(let row=-2;row<=2;row++)for(let col=-1;col<=1;col++){
    shaft(iron,.003,row*.02,col*.023,.0096,.005,12)
    shaft(led,.005,row*.02,col*.023,.0085,.006,16)
  }
}

const foam=metal('Bolster',0x191b20,.04,.72),facing=metal('Cheek lining',0x303239,.03,.87)
for(const {id} of teams)seatInserts(id,{set:name=>key=name,box,cyl,pipe,foam,facing,black:rubber,alloy:silver,tab:bronze})
engine();turbo();motor();battery();gearbox();brake();variants();details();detailHardware({begin:name=>{key=name},box,cyl,ring,pipe,add,sleeve,iron,silver,dark,bronze,rubber,bright,copper,orange})
const acc=(type,data)=>doc.createAccessor().setType(type).setArray(data).setBuffer(buf)
for(const [name,pieces] of batches){
  const mesh=doc.createMesh(name)
  scene.addChild(doc.createNode(name).setMesh(mesh))
  for(const [mat,{pos,normal,index}] of pieces){
    const prim=doc.createPrimitive().setMaterial(mat)
    prim.setAttribute('POSITION',acc('VEC3',new Float32Array(pos)))
    prim.setAttribute('NORMAL',acc('VEC3',new Float32Array(normal)))
    prim.setIndices(acc('SCALAR',new Uint32Array(index)))
    mesh.addPrimitive(prim)
  }
}
await MeshoptEncoder.ready
await doc.transform(weld(),dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizationVolume:'mesh',quantizePosition:16,quantizeNormal:12}))
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
await io.write('assets/assemblies.glb',doc)
