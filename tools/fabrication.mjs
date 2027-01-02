import {steering} from './steering.mjs'
// Surface operations for the scratch-built chassis. Positions in metres,
// front at negative X. No production CAD or donor car is read here.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {readFileSync} from 'node:fs'

const V=(...a)=>new T.Vector3(...a),tau=Math.PI*2
const power=(x,p)=>Math.sign(x)*Math.abs(x)**p
export function workshop(doc,groups,paint,team){
  const palette=new Map()
  function material(name,hex,texture){
    if(!palette.has(name)){
      const m=doc.createMaterial(name).setBaseColorFactor([...new T.Color(hex).toArray(),1])
      if(texture)m.setBaseColorTexture(doc.createTexture(texture).setImage(readFileSync('cache/'+texture+'.png')).setMimeType('image/png'))
      palette.set(name,m)
    }
    return palette.get(name)
  }
  const carbon=material('carbon_weave',0x24262c),black=material('duct_carbon',0x0c0d12)
  const metal=material('metal_satin',0x9c9fa4),edge=material('edge_carbon',0x393f47)
  const side=(s,n)=>n+(s===1?'_L':'_R')
  const top=(x,y,z)=>[(3.05+x)/5.6,(3.74+z)/4.8]
  const flank=(x,y,z)=>[(z>0?3.05+x:2.55-x)/5.6,((z>0?1.34:2.68)-y)/4.8]
  function add(part,mat,g,map=flank,faces,finish){
    if(!groups.has(part))groups.set(part,new Map())
    const bucket=groups.get(part)
    if(g.index)g=g.toNonIndexed()
    const p=g.attributes.position,n=g.attributes.normal
    let row,textured=false,sign=1,up=true,wall=false
    // Material regions share the original continuous triangulated skin and
    // computed vertex normals. Do not put decorative volumes over it.
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(!Number.isFinite(x+y+z))throw new Error(team+' '+part+' has invalid vertices in '+mat.getName())
      if(i%3===0){
        const selected=finish?.(faces?.[Math.floor(i/3)])??mat
        if(!bucket.has(selected))bucket.set(selected,{vertices:[],normals:[],uv:[]})
        row=bucket.get(selected)
        textured=!!selected.getBaseColorTexture()
        sign=p.getZ(i)+p.getZ(i+1)+p.getZ(i+2)>0?1:-1
        wall=Math.abs(n.getZ(i)+n.getZ(i+1)+n.getZ(i+2))>2.38
        up=n.getY(i)+n.getY(i+1)+n.getY(i+2)>0
      }
      row.vertices.push(x,y,z);row.normals.push(n.getX(i),n.getY(i),n.getZ(i))
      if(textured)row.uv.push(...map(x,y,Math.abs(z)<1e-6?sign*1e-6:z,up,wall,faces?.[Math.floor(i/3)]))
    }
  }
  function mesh(part,mat,rows,map,reverse=false,finish){
    const pos=rows.flat(2),indices=[],faces=[],width=rows[0].length
    for(let i=1;i<rows.length;i++)for(let j=1;j<width;j++){
      const a=(i-1)*width+j-1,b=a+width
      indices.push(a,b,b+1,a,b+1,a+1)
      const face={band:j,x0:rows[i-1][0][0]}
      faces.push(face,face)
    }
    if(reverse){indices.reverse();faces.reverse()}
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(indices)
    geo.computeVertexNormals()
    // UV seams need two vertices, the surface normal must still be continuous.
    const n=geo.attributes.normal
    for(let j=0;j<rows.length;j++){
      const a=j*width,b=a+width-1
      if(V(...rows[j][0]).distanceToSquared(V(...rows[j].at(-1)))>1e-12)continue
      const v=V().fromBufferAttribute(n,a).add(V().fromBufferAttribute(n,b)).normalize()
      n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)
    }
    add(part,mat,geo,map,faces,finish)
  }
  // Smooth independent sections without overshooting the measured stations.
  function interpolate(stations,n=5){
    const rows=[]
    for(let i=1;i<stations.length;i++)for(let k=0;k<n;k++){
      const a=stations[i-1],b=stations[i],t=k/n
      rows.push(a.map((v,j)=>{
        const d=b[j]-v,l=v-(stations[i-2]||a)[j],r=(stations[i+1]||b)[j]-b[j]
        const m=(x,y)=>x*y>0?2*x*y/(x+y):0
        return v+d*t*t*(3-2*t)+t*(1-t)*((1-t)*m(l,d)-t*m(d,r))
      }))
    }
    return [...rows,stations.at(-1)]
  }
  // Each cross section records x, bottom, top, half-width, lateral centre,
  // roundness exponent, shoulder lean, valley depth, sweep of inlet lip.
  function section(row,s=1){
    const [x,low,high,w,z=0,p=.66,lean=0,dip=0,sweep=0]=row
    return Array.from({length:49},(_,i)=>{
      const angle=tau*i/48,lateral=power(Math.cos(angle),p),up=power(Math.sin(angle),p)
      return [x+sweep*lateral,(high+low+(high-low)*up)*.5-dip*Math.max(0,up)**2*(1-lateral*lateral),s*(z+w*lateral+lean*up)]
    })
  }
  function loft(part,mat,stations,s=1,map=flank,finish){
    const rows=interpolate(stations.map(([x,lo,hi,w,z=0,p=.66,lean=0,dip=0,sweep=0])=>
      [x,lo,hi,w,z,p,lean,dip,sweep])).map(row=>section(row,s))
    mesh(part,mat,rows,map,s<0,finish)
    if(part==='nose'||part==='engine-cover'){
      for(const row of [rows[0],rows.at(-1)]){
        const c=row.slice(1).reduce((v,p)=>v.add(V(...p)),V()).multiplyScalar(1/(row.length-1))
        mesh(part,mat,[row,row.map(()=>c.toArray())],map,row===rows.at(-1))
      }
    }
  }
  function box(part,mat,p,size,r=.003,rot=[0,0,0],map){
    const g=new RoundedBoxGeometry(...size,2,r)
    g.rotateX(rot[0]);g.rotateY(rot[1]);g.rotateZ(rot[2]);g.translate(...p);add(part,mat,g,map)
  }
  function tube(part,mat,r,pts,closed=false,steps=20,map){
    const curve=new T.CatmullRomCurve3(pts.map(a=>V(...a)),closed)
    add(part,mat,new T.TubeGeometry(curve,steps,r,map?28:12,closed),map)
  }
  function shaft(part,mat,a,b,r,segments=20,r2=r,open=false){
    const d=V(...b).sub(V(...a)),c=V(...a).lerp(V(...b),.5)
    const g=new T.CylinderGeometry(r2,r,d.length(),segments,1,open)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()))
    add(part,mat,g.translate(...c.toArray()))
  }
  function plate(part,mat,profile,z,thick,round=.004,map){
    const outline=new T.Shape(profile.map(p=>new T.Vector2(...p)))
    const g=new T.ExtrudeGeometry(outline,{depth:thick,bevelSegments:3,steps:1,bevelThickness:round,bevelSize:round})
    add(part,mat,g.translate(0,0,z-thick/2),map)
  }
  // Span stations [z,leading x,leading y,chord,rise,thickness].
  function foil(part,mat,stations,map=top,finish){
    const rows=interpolate(stations,8).map(([z,x,y,c,h,t])=>Array.from({length:41},(_,i)=>{
      const a=i*tau/40,u=(1-Math.cos(a))/2
      return [x+c*u,y+h*(.47*u+.53*u*u)+Math.sin(a)*t*(1.32-.65*u),z]
    }))
    mesh(part,mat,rows,map,false,finish)
  }
  function rod(part,a,b,w,h,twist=0,aerofoil=false){
    const d=V(...b).sub(V(...a)),u=V(1,0,0).applyAxisAngle(d.clone().normalize(),twist)
    const v=V().crossVectors(d,u).normalize()
    u.crossVectors(v,d).normalize()
    mesh(part,carbon,[0,.045,.23,.76,.95,1].map(t=>Array.from({length:21},(_,i)=>{
      const th=tau*i/20
      return V(...a).addScaledVector(d,t).addScaledVector(u,w*Math.cos(th)*(1-.18*t))
        .addScaledVector(v,h*Math.sin(th)*(aerofoil?.95-.35*Math.cos(th):1+.19*Math.cos(th))).toArray()
    })))
    for(const p of [a,b])add(part,edge,new T.SphereGeometry(h*1.22,12,8).translate(...p))
  }
  function wheel(end,s,x,spokes,offset){
    // Section dimensions from C10.7.2. The tread and the tyre mounting
    // surfaces are different widths. Axial offset grows outwards on both sides.
    const front=end==='front',r=front?.3525:.355,tread=front?.14:.1875
    const w=front?.334:.4203,u=w/2,outer=.941
    const part=side(s,end+'-wheels'),z=s*(outer-u)
    const lip=material('rim_flange_metal',0x43464a)
    const rubber=material('tread_rubber',0xffffff,team+'-slick'),hub=material('wheel_hub_metal',0x76777c)
    const rim=material('rim_graphite',0x17181c)
    const sidewall=material('sidewall',0xffffff,team+'-sidewall')
    const turn=(profile,m,uv)=>{
      const g=new T.LatheGeometry(profile.map(([rad,depth])=>new T.Vector2(rad,depth)),112)
      g.rotateX(s*Math.PI/2).translate(x,r,z);add(part,m,g,uv)
    }
    turn([[.232,-u+.0105],[.255,-u-.003],[r-.067,-u-.008],[r-.04,-u-.005],
      [r-.021,-u+.002],[r-.009,-tread-.009],[r-.002,-tread],[r,-tread+.025],
      [r,0],[r,tread-.025],[r-.002,tread],[r-.009,tread+.009],[r-.021,u-.002]],rubber,(a,b,c)=>[.5+Math.atan2(b-r,a-x)/tau,.5+(c-z)*s/(w+.01)])
    // Unwrap only triangles crossing the angular seam.
    const coords=groups.get(part).get(rubber).uv
    for(let i=0;i<coords.length;i+=6){
      if(Math.max(coords[i],coords[i+2],coords[i+4])-Math.min(coords[i],coords[i+2],coords[i+4])>.5)
        for(let j=i;j<i+6;j+=2)if(coords[j]<.5)coords[j]+=1
    }
    turn([[r-.021,u-.002],[r-.031,u+.003],[r-.052,u+.008],[r-.075,u+.007],[.254,u+.002],[.2315,u-.0085]],sidewall,
      (a,b)=>[.5+(a-x)*s/(2*r),.5-(b-r)/(2*r)])
    turn([[.2315,-u+.0105],[.2315,u-.0085],[.219,u-.009],[.212,u-.018],[.218,-u+.002],[.2315,-u+.0105]],rim)
    for(const [sign,thick] of [[1,.0085],[-1,.0105]]){
      const profile=[[.221,0],[.245,0],[.248,.002],[.248,thick-.003],[.246,thick],[.2315,thick],[.221,0]]
      turn(profile.map(([a,b])=>[a,sign*(u-b)]),lip)
    }
    for(const [rad,depth] of [[.251,.0005],[.259,.0034],[.319,.0041]]){
      turn([[rad,u+depth],[rad+.001,u+depth+.001],[rad+.002,u+depth]],rim)
    }
    turn([[.219,u-.004],[.22,u-.009],[.22,u-.019],[.214,u-.021]],hub)
    // Forged split spokes with a dished centre, broad root and bevels.
    for(let i=0;i<spokes;i++){
      const a=i*tau/spokes
      for(const k of [-1,1]){
        const rows=[[.056,.021,.014,.043],[.088,.043,.011,.027],[.124,.072,.009,.018],
          [.173,.104,.008,.017],[.206,.133,.01,.019],[.224,.143,.014,.02]].map(([radius,da,width,d])=>{
          const t=a+k*da*offset/.143
          return Array.from({length:13},(_,j)=>{
            const v=width*power(Math.cos(tau*j/12),.48)
            return [x+radius*Math.cos(t)-v*Math.sin(t),r+radius*Math.sin(t)+v*Math.cos(t),
              z+s*(u-d+.009*power(Math.sin(tau*j/12),.52))]
          })
        })
        mesh(part,rim,rows,undefined,s>0)
      }
    }
    // Rim balance weights, valve stem and a retaining collar.
    for(const a of [.78,.84,.9,2.71,2.77]){
      box(part,hub,[x+.206*Math.cos(a),r+.206*Math.sin(a),s*(outer-.024)],[.01,.011,.005],.001,[0,0,a])
    }
    const stem=team==='alp'?2.32:1.87
    const px=x+.202*Math.cos(stem),py=r+.202*Math.sin(stem)
    shaft(part,black,[px,py,s*(outer-.029)],[px,py,s*(outer-.006)],.006,12)
    shaft(part,hub,[px,py,s*(outer-.007)],[px,py,s*(outer-.004)],.004,10)
    turn([[.061,u-.027],[.064,u-.024],[.065,u-.019],[.057,u-.019],[.055,u-.027]],lip)
    const disc=side(s,'brakes')+(end==='front'?'F':'R')
    for(const [rad,depth,len,m,n] of [[.068,.05,.075,rim,48],[.048,.024,.024,hub,32],[.036,.011,.02,black,12],[.026,-.001,.022,metal,12],[.014,-.008,.014,black,18]]){
      shaft(part,m,[x,r,s*(outer-depth-len)],[x,r,s*(outer-depth)],rad,n)
    }
    if(team==='alp'){
      // Melbourne: smooth dark dished cover, exposed pink outer rim ring
      // and central locking collar. The cover sits outside the forged spokes.
      const cover=material('a526_wheel_cover',0x242830)
      turn([[.030,u+.001],[.052,u+.001],[.065,u-.004],[.089,u-.007],
        [.125,u-.005],[.170,u-.002],[.211,u+.0005],[.221,u+.0005],
        [.225,u-.004],[.225,u-.009]],cover)
      const pinkRim=material('a526_wheel_rim_pink_paint',0xec5da3)
      turn([[.212,u+.0012],[.215,u+.0027],[.224,u+.0028],[.229,u+.0002],
        [.228,u-.002]],pinkRim)
      for(let i=0;i<8;i++){
        const a=tau*i/8+.21,ax=x+.064*Math.cos(a),ay=r+.064*Math.sin(a)
        shaft(part,black,[ax,ay,s*(outer-.009)],[ax,ay,s*(outer+.0007)],.0027,12)
      }
    }
    const nut=material('metal_lock',team==='haa'?0xcddc56:team==='alp'?0x357d43:0xaca388)
    turn([[.024,u+.003],[.022,u+.008],[.016,u+.008],[.016,u+.002]],nut)
    for(let j=0;j<6;j++){
      const a=tau*j/6
      const hx=x+.042*Math.cos(a),hy=r+.042*Math.sin(a)
      shaft(part,metal,[hx,hy,s*(outer-.027)],[hx,hy,s*(outer-.02)],.004,6)
    }
    shaft(disc,carbon,[x,r,z-s*.106],[x,r,z+s*.044],.197,64)
    shaft(disc,edge,[x,r,z+s*.044],[x,r,z+s*.05],.164,64)
    for(let j=0;j<14;j++){
      const a=tau*j/14
      box(disc,black,[x+.145*Math.cos(a),r+.145*Math.sin(a),z+s*.051],[.022,.008,.003],.001,[0,0,a+.49])
    }
    box(disc,carbon,[x+.108,r+.045,z-.15*s],[.13,.125,.095],.025)
  }
  return {add,material,mesh,interpolate,loft,box,shaft,plate,tube,rod,foil,wheel,paint,black,carbon,metal,edge,top,flank,side}
}

// A trimmed composite tub and the seat webbing. The surround, dash and
// wheel profiles are provided separately by the two cockpit drawings.
export function cockpit(w,centre,dash,leather,strap,release,team){
  const {box,shaft,tube,add,mesh,material,black,metal,edge,carbon}=w
  const key='cockpit',foam=material('headrest_foam',0x17191d),belt=material('harness_webbing',strap)
  const clip=material('buckle_metal',0xa8a7a0),lock=material('quick_release',release)
  const [x,y]=centre,[wx,wy]=dash
  const path=[[-.14,.724],[-.145,.695],[-.19,.61],[-.281,.454],[-.401,.345],[-.54,.316],[-.69,.359],[-.821,.436]]
  mesh(key,foam,path.map(([a,b])=>Array.from({length:33},(_,i)=>{
    const z=(i-16)/16
    return [x+a+.47-.06*z**4,y+b-.32+.082*z**4*Math.min(1,(.724-b)*7),z*(.174-.023*Math.max(0,b-.33))]
  })))
  box(key,foam,[x+.315,y+.379,0],[.054,.151,.31],.023,[0,0,-.27])
  box(key,carbon,[x-.358,y+.14,0],[.021,.421,.405],.009)
  for(const s of [-1,1]){
    box(key,foam,[x+.221,y+.37,.19*s],[.252,.141,.085],.027,[0,-.05*s,.089])
    tube(key,foam,.026,[[x-.255,y+.082,s*.166],[x-.09,y+.055,s*.162],[x+.139,y+.202,s*.174],[x+.249,y+.391,s*.178]])
    const ways=[[[.287,.382,.084],[.25,.315,.085],[.147,.204,.083],[.074,.116,.061],[.009,.065,.026]],
      [[-.069,.034,.166],[-.048,.059,.125],[-.031,.061,.085],[0,.063,.025]],
      [[-.21,.051,.055],[-.139,.045,.047],[-.064,.06,.033],[-.019,.061,.014]]]
    ways.forEach((pts,i)=>{
      const width=i===0?.024:.017
      const curve=new T.CatmullRomCurve3(pts.map(([a,b,c])=>V(x+a,y+b,s*c)))
      const ortho=i===1?V(1,0,0):V(0,0,1)
      const strip=curve.getPoints(30).map(p=>[-1,-.95,0,.95,1].map(k=>p.clone().addScaledVector(ortho,k*width).toArray()))
      mesh(key,belt,strip)
      for(const j of [0,4])tube(key,black,.0017,strip.map(row=>row[j]))
    })
    box(key,clip,[x+.137,y+.201,.081*s],[.041,.009,.059],.002,[0,0,.82])
    box(key,belt,[x+.135,y+.207,.081*s],[.029,.009,.045],.002,[0,0,.82])
    box(key,clip,[x,y+.067,.033*s],[.03,.006,.036])
  }
  shaft(key,clip,[x,y+.056,0],[x,y+.074,0],.032)
  shaft(key,lock,[x,y+.074,0],[x,y+.081,0],.022)
  box(key,metal,[x,y+.084,.006],[.009,.008,.037])
  shaft(key,carbon,[x-.356,wy,0],[wx-.068,wy,0],.016)
  steering(w,team,wx,wy,leather)
}
