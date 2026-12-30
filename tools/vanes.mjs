import * as T from 'three'

// The two generic show cars have only an undersurface here. These vanes
// illustrate the visible arrangement in team side views, without claiming CAD.
export function addVanes(id,doc,paint,groups){
  const carbon=doc.createMaterial('vane_carbon').setBaseColorFactor([.009,.011,.016,1])
  const silver=doc.createMaterial('vane_silver').setBaseColorFactor([.26,.26,.29,1])
  const williams=id==='wil'
  for(const side of [1,-1]){
    const group=groups.get('boards_'+(side>0?'L':'R'))
    function add(g,mat){
      if(!group.has(mat))group.set(mat,{vertices:[],normals:[],uv:[]})
      const row=group.get(mat)
      if(g.index)g=g.toNonIndexed()
      const p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        p.setZ(i,side*(z-.16*(x+.95)**2))
        if(mat===paint)row.uv.push((3.05+(side>0?x:-1.75-x))/5.6,(3.74+.856-y)/4.8)
      }
      g.computeVertexNormals()
      for(const v of p.array)row.vertices.push(v)
      for(const v of g.attributes.normal.array)row.normals.push(v)
    }
    function upright(profile,z,mat){
      const s=new T.Shape(profile.map(([x,y])=>new T.Vector2(x,y)))
      const g=new T.ExtrudeGeometry(s,{depth:.009,bevelEnabled:true,bevelSegments:1,bevelThickness:.002,bevelSize:.003})
      add(g.translate(0,0,z),mat)
    }
    if(!williams)upright([[-1.18,.12],[-.828,.382],[-.57,.406],[-.567,.103],[-1.12,.082]],.884,carbon)
    if(williams)upright([[-1.15,.097],[-1.13,.362],[-1.097,.411],[-1.035,.415],[-.88,.351],[-.581,.251],[-.561,.151],[-.587,.114],[-.717,.083],[-1.102,.081]],.935,paint)
    else for(let j=0;j<4;j++){
      const x=-1.18+.077*j,w=-.56-x
      const s=new T.Shape([new T.Vector2(-w/2,0),new T.Vector2(w/2,.017),new T.Vector2(w/2,.064),new T.Vector2(-w/2,.034)])
      const g=new T.ExtrudeGeometry(s,{depth:.011,bevelSize:.003,bevelThickness:.002,bevelSegments:1})
      add(g.rotateX(Math.PI/2).translate(x+w/2,.13+j*.073,.896),silver)
    }
    add(new T.BoxGeometry(.673,.012,.224).translate(-.878,.08,.836),carbon)
    add(new T.BoxGeometry(.016,.027,.418).rotateY(.33).translate(-.726,.328,.732),carbon)
  }
}
