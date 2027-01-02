import * as T from 'three'

// Installed teaching geometry. Derived from the PitLens mating-face study;
// dimensions are approximate packaging, never manufacturer CAD.
const q=Math.PI/2,twopi=Math.PI*2
export function detailHardware(shop){
 const {begin,box,cyl,ring,pipe,add,sleeve,iron,silver,dark,bronze,rubber,bright,copper,orange}=shop
 const ringX=(m,x,y,z,inner,outer,depth)=>sleeve(m,x,y,z,inner,outer,depth,'x',36)
 const ringZ=(m,x,y,z,inner,outer,depth)=>sleeve(m,x,y,z,inner,outer,depth,'z',36)
 const axial=(m,x,y,z,r,h,n=24)=>cyl(m,x,y,z,r,h,0,q,n)
 const transverse=(m,x,y,z,r,h,n=24)=>cyl(m,x,y,z,r,h,q,0,n)
 const sym=pts=>pts.concat([...pts].reverse().map(([z,y])=>[-z,y]))
 const path=pts=>{const p=new T.Path(pts.map(([z,y])=>new T.Vector2(-z,y)));p.closePath();return p}
 function plate(m,x,d,pts,bores=[],windows=[],r=.0017,y0=0,z0=0){
  const shape=new T.Shape(pts.map(([z,y])=>new T.Vector2(-z,y)))
  for(const [z,y,rad] of bores){const p=new T.Path();p.absarc(-z,y,rad,0,twopi,true);shape.holes.push(p)}
  for(const window of windows)shape.holes.push(path(window))
  const geom=new T.ExtrudeGeometry(shape,{depth:d,steps:1,bevelEnabled:r>0,bevelSize:r,bevelThickness:r,bevelSegments:2,curveSegments:24})
  geom.rotateY(q);add(geom,m,x,y0,z0)
 }
 const mountSites=[[.165,.504],[.133,.224]]
 const outline=sym([[.08,.101],[.238,.116],[.305,.196],[.324,.36],[.302,.50],[.215,.601],[.075,.64]])
 const inner=sym([[.071,.115],[.222,.13],[.291,.211],[.31,.36],[.287,.49],[.207,.586],[.07,.623]])
 const sites=mountSites.flatMap(([z,y])=>[-1,1].map(s=>[z*s,y,.031]))
 const windows=[
  [[.035,.46],[.075,.51],[.068,.56],[.035,.59]],
  [[.08,.29],[.127,.28],[.174,.331],[.142,.382],[.091,.364]],
  [[.195,.40],[.236,.447],[.262,.412],[.25,.324],[.211,.335]],
  [[.032,.151],[.073,.145],[.092,.176],[.034,.204]]
 ].flatMap(poly=>[-1,1].map(s=>poly.map(([z,y])=>[z*s,y])))
 const bore=(z,y)=>[z,y,.010]
 // Chassis side, actual apertures, captive studs, couplings and structural ribs.
 begin('chassis_bulkhead')
 plate(dark,.135,.023,outline,sites,windows,.0014)
 plate(iron,.159,.007,outline,[],[inner],.001)
 for(const side of [-1,1]){
  for(const [z,y] of mountSites){const zz=z*side;ringX(iron,.155,y,zz,.031,.045,.026);ringX(bright,.174,y,zz,.011,.033,.009)}
  for(const [z,y] of [[.263,.188],[.303,.286],[.30,.435],[.216,.551],[.13,.595],[.10,.134],[.237,.366],[.081,.513],[.081,.183]]){
   ringX(silver,.167,y,z*side,.005,.013,.004)
   axial(bright,.174,y,z*side,.008,.010,6)
   axial(dark,.18,y,z*side,.003,.003,6)
  }
  for(const pts of [
   [[.025,.24],[.082,.24],[.135,.205],[.127,.192],[.084,.222],[.025,.222]],
   [[.029,.484],[.068,.484],[.163,.523],[.17,.547],[.061,.501],[.029,.501]],
   [[.207,.26],[.247,.278],[.269,.34],[.26,.354],[.23,.306],[.207,.282]]
  ])plate(iron,.161,.009,pts.map(([z,y])=>[z*side,y]))
 }
 begin('chassis_locators')
 for(const side of [-1,1])for(const [z,y] of mountSites){
  const zz=z*side
  ringX(bright,.181,y,zz,.009,.022,.016)
  axial(iron,.195,y,zz,.013,.018,6)
  axial(bright,.224,y,zz,.0095,.052,32)
  axial(silver,.253,y,zz,.0085,.007,20)
 }
 begin('chassis_services')
 for(const side of [-1,1])for(const [i,y] of [.281,.342,.407].entries()){
  const z=side*.328
  ringX(iron,.16,y,z,.009,.017,.026)
  axial(bright,.183,y,z,.012,.022,6)
  ringX(bronze,.196,y,z,.005,.009,.014)
  const points=[ [.148,y,z],[.081,y,z+.014*side],[-.02,y+.018,z+.024*side],[-.18,y+.016,z+.032*side],[-.32,y+.034,z+.051*side] ]
  pipe(i===0?orange:rubber,i===0?.0078:.0062,points,24)
  for(const t of [1,3])ringX(bright,points[t][0],points[t][1],points[t][2],.0065,.009,.009)
 }

 // Engine side. These four annular sockets share the same four axes as
 // chassis_locators. Ribbed carrier joins the front of the crankcase.
 const offX=.516,offY=.254
 const translate=(a,b,c)=>[a-offX,b-offY,c]
 const msites=mountSites.flatMap(([z,y])=>[-1,1].map(s=>[z*s,y,.024]))
 const engineOutline=sym([[.055,.127],[.171,.143],[.202,.196],[.234,.352],[.222,.50],[.164,.558],[.056,.579]])
 const engineWindows=[
  [[.052,.153],[.075,.165],[.103,.208],[.065,.228]],
  [[.077,.265],[.124,.27],[.15,.324],[.088,.35]],
  [[.174,.337],[.202,.36],[.191,.443],[.162,.425]],
  [[.048,.435],[.105,.464],[.086,.536],[.049,.54]]
 ].flatMap(poly=>[-1,1].map(s=>poly.map(([z,y])=>[z*s,y])))
 begin('v6_mount')
 plate(dark,.190-offX,.027,engineOutline,msites,engineWindows,.0025,-offY)
 plate(iron,.184-offX,.006,engineOutline,[],[sym([[.05,.143],[.152,.157],[.19,.21],[.22,.352],[.207,.49],[.15,.538],[.053,.562]])],.001,-offY)
 for(const side of [-1,1]){
  for(const [z,y] of mountSites){
   const zz=z*side
   ringX(bright,...translate(.196,y,zz),.0108,.029,.018)
   ringX(iron,...translate(.237,y,zz),.012,.034,.063)
   ringX(silver,...translate(.27,y,zz),.012,.031,.009)
   for(let i=0;i<6;i++){const a=i*twopi/6;axial(bright,...translate(.181,y+.024*Math.cos(a),zz+.024*Math.sin(a)),.0036,.006,6)}
  }
  // Closed stiffener fins connect collar to case. The geometry is
  // bevelled and ends at the mounting bosses, not suspended near them.
  for(const [z,y] of mountSites){
   const zz=z*side
   const sh=new T.Shape([[.237-offX,y-.028-offY],[.237-offX,y+.031-offY],[.282-offX,y+.025-offY],[.359-offX,y-.005-offY],[.35-offX,y-.032-offY],[.292-offX,y-.020-offY]].map(p=>new T.Vector2(...p)))
   add(new T.ExtrudeGeometry(sh,{depth:.017,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2,steps:1}),iron,0,0,zz-.0085)
  }
  for(const [z,y] of [[.175,.189],[.213,.283],[.22,.396],[.191,.49],[.104,.55],[.065,.151]]){
   ringX(silver,...translate(.186,y,z*side),.006,.0095,.005)
   axial(bright,...translate(.18,y,z*side),.0064,.0087,6)
  }
 }
 // Installed engine water jacket and associated insulated routes, with
 // retaining ferrules and mounting tabs (no lifting tool attached to the PU).
 begin('v6_water')
 for(const side of [-1,1]){
  const pts=[[.342,.348,.116*side],[.385,.326,.186*side],[.465,.316,.196*side],[.565,.307,.203*side],[.662,.32,.205*side],[.729,.341,.176*side]].map(p=>translate(...p))
  pipe(rubber,.0103,pts,30)
  const curve=new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v)))
  for(const t of [.02,.31,.65,.96]){
   const p=curve.getPoint(t),d=curve.getTangent(t)
   const geometry=new T.CylinderGeometry(.013,.013,.012,24).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d))
   add(geometry,silver,...p.toArray())
  }
  for(const x of [.46,.65]){
   box(iron,...translate(x,.295,.19*side),.032,.011,.014)
   cyl(bright,...translate(x-.011,.305,.19*side),.0045,.007,0,0,6)
   cyl(bright,...translate(x+.011,.305,.19*side),.0045,.007,0,0,6)
  }
 }

 // A supervised, sectioned illustrative BMS / contactor junction. It
 // connects the existing busbar region; its separate lid lifts in inspection.
 begin('battery_control')
 box(dark,.08,.098,0,.186,.035,.146,0,0,0,.007)
 box(iron,.08,.118,0,.172,.006,.132,0,0,0,.003)
 box(rubber,.08,.122,0,.161,.004,.12)
 for(let i=0;i<6;i++){
  box(dark,.023+i*.023,.131,-.03,.013,.012,.021,0,0,0,.002)
  box(bronze,.023+i*.023,.123,-.043,.012,.002,.005)
  box(silver,.023+i*.023,.124,-.016,.012,.003,.008)
 }
 for(const x of [.033,.096]){
  box(iron,x,.139,.024,.046,.028,.058,0,0,0,.004)
  box(rubber,x,.155,.024,.040,.005,.051)
  for(const side of [-1,1]){cyl(bronze,x,.158,.024+side*.017,.005,.008,0,0,12);cyl(bright,x,.164,.024+side*.017,.0035,.004,0,0,6)}
 }
 for(const x of [.009,.15])for(const z of [-.057,.057]){
  cyl(bright,x,.126,z,.004,.007,0,0,6)
  cyl(dark,x,.13,z,.0018,.001,0,0,6)
 }
 for(const side of [-1,1]){
  pipe(copper,.0055,[[.112,.147,.052*side],[.174,.147,.054*side],[.20,.103,.063*side],[.245,.072,.063*side]],16)
  pipe(orange,.002,[[.007,.128,.053*side],[-.025,.106,.064*side],[-.052,.087,.025*side]],10)
 }
 begin('battery_lid')
 box(silver,.08,.179,0,.189,.008,.149,0,0,0,.004)
 // The lid has a return lip, elastomer gasket, recessed cap screws and
 // actual annular washers. The flat central plate is intentionally plain.
 for(const x of [.015,.145])for(const z of [-.057,.057]){
  sleeve(iron,x,.183,z,.0035,.0065,.003,'y',24)
  cyl(bright,x,.187,z,.0047,.006,0,0,6)
  cyl(dark,x,.191,z,.002,.002,0,0,6)
 }
 for(const side of [-1,1]){
  box(iron,.08,.172,side*.069,.18,.011,.005,0,0,0,.002)
  box(rubber,.08,.169,side*.066,.176,.003,.004)
  box(iron,.08+side*.09,.172,0,.005,.011,.137,0,0,0,.002)
  box(rubber,.08+side*.087,.169,0,.004,.003,.131)
 }

 // Output reduction and sectioned mechanical differential. Eight speed
 // gears feed a longitudinal pinion; crown and inner bevels rotate about
 // the transverse axle. Open inspection exposes otherwise enclosed plates.
 const dx=.393,dy=.082
 begin('gearbox_finaldrive')
 axial(iron,.305,.0,-.07,.029,.058)
 for(let i=0;i<14;i++){const a=twopi*i/14;box(silver,.33,Math.cos(a)*.033,-.07+Math.sin(a)*.033,.032,.009,.012,a)}
 ringX(bright,.319,0,-.07,.014,.024,.01)
 ringZ(iron,dx,dy,-.07,.051,.094,.024)
 for(let n=0;n<44;n++){
  const a=twopi*n/44
  box(silver,dx+.096*Math.cos(a),dy+.096*Math.sin(a),-.07,.017,.011,.025,0,0,a)
 }
 ringZ(bright,dx,dy,-.055,.052,.083,.008)
 for(let n=0;n<10;n++){const a=twopi*n/10;transverse(bronze,dx+.069*Math.cos(a),dy+.069*Math.sin(a),-.05,.0045,.01,6)}
 begin('gearbox_differential')
 // Open carrier, longitudinal bridge and four internal bevels.
 for(const s of [-1,1]){
  ringZ(dark,dx,dy,s*.053,.029,.064,.012)
  ringZ(bright,dx,dy,s*.066,.019,.036,.017)
  for(let n=0;n<8;n++){const a=twopi*n/8;transverse(bright,dx+.045*Math.cos(a),dy+.045*Math.sin(a),s*.06,.0038,.006,6)}
  transverse(bronze,dx,dy,s*.026,.029,.017,20)
  for(let n=0;n<18;n++){const a=twopi*n/18;box(silver,dx+.03*Math.cos(a),dy+.03*Math.sin(a),s*.025,.007,.007,.015,0,0,a)}
  for(let n=0;n<4;n++){
   const a=twopi*n/4
   box(iron,dx+.051*Math.cos(a),dy+.051*Math.sin(a),0,.017,.025,.106,0,0,a,.003)
  }
  for(let j=0;j<5;j++)ringZ(j%2?bright:dark,dx,dy,s*(.075+j*.0035),.019,.034,.0025)
 }
 axial(bright,dx,dy,0,.008,.102)
 cyl(bright,dx,dy,0,.008,.102)
 for(let s of [-1,1]){
  axial(bronze,dx+.018*s,dy,0,.023,.022)
  cyl(bronze,dx,dy+.018*s,0,.023,.022)
 }
 begin('gearbox_couplings')
 for(const s of [-1,1]){
  // Bearing, splined output and tripode housing; isolated rear shafts
  // terminate inboard, inside the gearbox/upright envelope.
  ringZ(iron,dx,dy,s*.113,.023,.041,.031)
  ringZ(bright,dx,dy,s*.131,.02,.033,.012)
  transverse(bright,dx,dy,s*.17,.013,.084)
  for(let n=0;n<12;n++){const a=twopi*n/12;box(iron,dx+.012*Math.cos(a),dy+.012*Math.sin(a),s*.201,.004,.005,.029,0,0,a)}
  for(let j=0;j<5;j++)ringZ(rubber,dx,dy,s*(.145+j*.006),.015,.022+j*.0015,.004)
 }
 // Half-open cast tail with a thick flange and supporting ribs. The opening
 // deliberately displays the differential rather than inventing transparent metal.
 begin('gearbox_tail')
 for(const side of [-1,1]){
  box(dark,dx,.019,side*.104,.205,.029,.032,0,0,0,.009)
  box(iron,dx,.049,side*.11,.18,.051,.009,0,0,0,.006)
  ringZ(iron,dx,dy,side*.105,.044,.058,.009)
  for(let i=0;i<4;i++){
   const a=twopi*(i+.5)/4;transverse(bright,dx+.052*Math.cos(a),dy+.052*Math.sin(a),side*.12,.005,.01,6)
  }
 }
 box(dark,dx,-.023,0,.186,.045,.205,0,0,0,.013)
 box(iron,dx,-.000,0,.188,.007,.213,0,0,0,.003)
 for(let i=0;i<5;i++)box(iron,dx-.066+i*.034,-.032,0,.008,.036,.205)
}