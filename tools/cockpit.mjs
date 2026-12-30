import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// Fit to the shared bare seat, before the axle correction. The webbing lies
// on the empty seat rather than following the body of an invisible driver.
// Illustrative harness routing and upholstery, not team measurements.
export function dressSeat(id,doc,groups){
  const group=groups.get('cockpit')
  const material=(name,rgb)=>doc.createMaterial(name).setBaseColorFactor([...rgb,1])
  const strap=material('harness_webbing',id==='vca'?[.55,.008,.016]:[.009,.072,.31])
  const trim=material('harness_binding',id==='vca'?[.21,.004,.006]:[.003,.017,.055])
  const foam=material('headrest_foam',[.018,.022,.028])
  const metal=material('buckle_metal',[.42,.44,.48])
  const tab=material('harness_tab',[.82,.67,.19])
  const lock=material('quick_release',[.77,.018,.006])
  function add(geo,mat){
    if(geo.index)geo=geo.toNonIndexed()
    if(!group.has(mat))group.set(mat,{vertices:[],normals:[],uv:[]})
    const row=group.get(mat)
    row.vertices.push(...geo.attributes.position.array)
    row.normals.push(...geo.attributes.normal.array)
  }
  const pad=(mat,size,x,y,z,tilt=0,angle=0,r=.003)=>add(
    new RoundedBoxGeometry(...size,2,r).rotateZ(tilt).rotateY(angle).translate(x,y,z),mat)
  const v=(x,y,z)=>new T.Vector3(x,y,z)
  function strip(points,width,across){
    const curve=new T.CatmullRomCurve3(points)
    const path=curve.getSpacedPoints(32)
    // Parallel strips give the two selvages a different finish.
    for(const [l,r,mat] of [[-.5,-.42,trim],[-.42,.42,strap],[.42,.5,trim]]){
      const p=[],idx=[]
      path.forEach((pt,i)=>{
        const tangent=curve.getTangentAt(i/32)
        const axis=across.clone().addScaledVector(tangent,-across.dot(tangent)).normalize()
        for(const d of [l,r])p.push(...pt.clone().addScaledVector(axis,d*width))
        const j=2*i
        if(j)idx.push(j-2,j-1,j,j,j-1,j+1)
      })
      const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3)).setIndex(idx)
      geo.computeVertexNormals()
      add(geo,mat)
    }
  }
  pad(foam,[.063,.157,.223],-.062,.625,0,-.18,0,.031)
  for(const s of [1,-1]){
    pad(foam,[.292,.091,.045],-.213,.608,s*.155,-.069,-s*.022,.022)
    // The seat rises steeply at the shoulders. Each strap runs through a
    // metal slide and returns to a common release at the driver's hips.
    const P=(x,y,z)=>v(x,y,z*s)
    strip([P(-.047,.577,.094),P(-.105,.557,.086),P(-.141,.427,.092),
      P(-.204,.348,.095),P(-.269,.309,.093),P(-.365,.242,.069),
      P(-.433,.192,.033),P(-.46,.188,.015)],.053,v(0,0,1))
    strip([P(-.47,.184,.011),P(-.471,.192,.071),P(-.466,.214,.131),
      P(-.451,.275,.158),P(-.46,.256,.18)],.049,v(1,0,0))
    strip([P(-.471,.178,.012),P(-.513,.148,.024),P(-.562,.123,.033),
      P(-.591,.103,.034)],.029,v(0,0,1))
    pad(metal,[.045,.012,.066],-.236,.33,s*.094,.54)
    pad(trim,[.028,.012,.048],-.239,.337,s*.094,.54)
    pad(metal,[.005,.012,.061],-.242,.341,s*.094,.54)
    pad(tab,[.023,.004,.038],-.302,.295,s*.086,.61)
    pad(metal,[.049,.012,.031],-.469,.19,s*.052,0,s*.07)
    pad(trim,[.036,.009,.014],-.469,.197,s*.052)
    pad(metal,[.031,.009,.032],-.442,.193,s*.022,.34)
  }
  for(const [mat,r,y,h] of [[foam,.041,.186,.028],[metal,.035,.202,.009],[lock,.029,.21,.013]]){
    add(new T.CylinderGeometry(r,r,h,32).rotateZ(.24).translate(-.47,y,0),mat)
  }
  pad(metal,[.012,.009,.045],-.47,.218,0,.22,.32)
}
