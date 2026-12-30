import * as T from 'three'
import {readFileSync} from 'node:fs'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// The three adapted liveries use a common illustrative 18-inch wheel with
// different spokes, rim paint and fasteners. Locate each hub from its own tread.
export function addRims(id,doc,prims,groups){
  const material=(name,rgb)=>doc.createMaterial(name).setBaseColorFactor([...new T.Color(rgb).toArray(),1])
  const barrel=material('rim_dark',0x16171c),edge=material('rim_metal',0x4e5058)
  const alloy=material('rim_hub',0x7c7e81),fastener=material('hub_metal',0xb4a280)
  const band=id==='wil'?doc.createMaterial('rim_print').setBaseColorTexture(
    doc.createTexture('rim_print').setImage(readFileSync('cache/wil-wheel.png')).setMimeType('image/png')):undefined
  const angle=Math.PI*2
  for(const p of prims)if(/tire_tread|^slick$/i.test(p.name))for(const island of p.pieces){
    if(island.size[1]<.6)continue
    const [x,y,z]=island.mid,side=Math.sign(z)
    const group=groups.get((x<0?'front':'rear')+'-wheels'+(side>0?'_L':'_R'))
    const depth=island.size[2]+.01
    const front=side*(Math.abs(z)+depth/2-.001)
    function add(g,mat,d=0){
      if(!group.has(mat))group.set(mat,{vertices:[],normals:[],uv:[]})
      const row=group.get(mat)
      if(mat===band){
        if(g.index)g=g.toNonIndexed()
        const v=g.attributes.position
        for(let i=0;i<v.count;i++)row.uv.push(.5+v.getX(i)/.441,.5-v.getY(i)/.441)
      }
      if(side<0)g.rotateY(Math.PI)
      g.translate(x,y,front+d*side)
      if(g.index)g=g.toNonIndexed()
      for(const v of g.attributes.position.array)row.vertices.push(v)
      for(const v of g.attributes.normal.array)row.normals.push(v)
    }
    function cylinder(mat,r,len,d,n=48){
      add(new T.CylinderGeometry(r,r,len,n).rotateX(Math.PI/2),mat,d)
    }
    const profile=[[.219,-depth],[.238,-depth],[.24,-depth+.018],[.233,-depth+.023],[.228,-.036],[.243,-.012],
      [.244,.005],[.236,.009],[.22,.009],[.218,-.002],[.217,-.026],[.213,-depth+.027],[.22,-depth]]
    add(new T.LatheGeometry(profile.map(([r,v])=>new T.Vector2(r,v)),80).rotateX(Math.PI/2),barrel)
    for(const r of [.22,.242])add(new T.TorusGeometry(r,.002,6,72),edge,.009)
    cylinder(edge,.068,.042,-.023)
    cylinder(barrel,.061,.024,-.001)
    cylinder(alloy,.042,.019,.007)
    cylinder(barrel,.035,.026,.012,12)
    cylinder(fastener,.026,.016,.025,12)
    cylinder(barrel,.018,.007,.032)
    const count=id==='haa'?14:10
    for(let i=0;i<count;i++){
      const a=angle*i/count
      const spoke=(r,w,d,bend,mat)=>{
        const geo=new RoundedBoxGeometry(r,w,.028,1,.0035)
        geo.rotateY(-.103).rotateZ(bend).translate(.14,d,-.026).rotateZ(a)
        add(geo,mat)
      }
      if(id==='haa')spoke(.17,.025,0,.085,barrel)
      else for(const sign of [-1,1]){
        spoke(.181,.014,sign*.014,sign*.108,edge)
        spoke(.18,.009,sign*.014,sign*.108,barrel)
      }
      add(new T.CylinderGeometry(.0042,.0042,.009,6).rotateX(Math.PI/2).translate(.051,0,.012).rotateZ(a),alloy)
    }
    if(band){
      add(new T.RingGeometry(.165,.220,96),band,.006)
      cylinder(barrel,.176,.012,-.032,80)
      for(const r of [.165,.219])add(new T.TorusGeometry(r,.0017,6,96),barrel,.006)
    }
  }
}
