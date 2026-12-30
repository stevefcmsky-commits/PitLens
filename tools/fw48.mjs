import * as T from 'three'
import sharp from 'sharp'

// Directional wear follows the existing tyre UV. Generate once at pack
// time, keeping the tread continuous across the angular seam.
export async function slickRubber(doc){
  const width=1536,height=768,data=Buffer.alloc(width*height*3)
  let seed=48
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)
  for(let y=0;y<height;y++){
    let streak=0
    const t=y/height
    const u=t<.422?(t-.216)/.144:(t-.69)/.149
    const wear=1-smooth(Math.abs(u),.57,.96)
    const shade=17+wear*8+2*noise()
    for(let x=0;x<width;x++){
      const a=2*Math.PI*x/width
      streak=streak*.892+noise()*3
      const grain=4*noise()+streak+2.5*Math.sin(271*t+Math.sin(2*a))+.8*Math.sin(861*t+Math.sin(a))
      const level=Math.round(shade+grain*(.25+.75*wear)+Math.max(0,noise()-.455)*260)
      const k=3*(y*width+x)
      data[k]=level;data[k+1]=level;data[k+2]=level+1
    }
  }
  const image=await sharp(data,{raw:{width,height,channels:3}}).png().toBuffer()
  return doc.createTexture('fw48_slick').setImage(image).setMimeType('image/png')
}

// Albon's blue/white Bahrain test specification. These are smooth silhouette
// fits in the coordinate frame of the donor mesh, not measured FW48 stations.
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
const bell=x=>Math.exp(-x*x)
export function fwProfile(x,y,z,key){
  const a=Math.abs(z)
  if(key.startsWith('boards'))return [0,0,0]
  if(x<-.94){
    if(key.startsWith('front-suspension')){
      const pickup=smooth(x,-1.64,-1.23)*(1-smooth(a,.18,.55))*smooth(y,.386,.513)
      return [0,-.119*pickup,0]
    }
    if(key.startsWith('front-')){
      const tip=smooth(a,.635,.73)*smooth(x,-2.56,-2.08)*smooth(y,.19,.415)
      const foil=smooth(a,.10,.36)*(1-smooth(x,-2.34,-2.08))
      return [-.103*tip,-.062*tip-.065*foil*bell((a-.50)/.24)*smooth(y,.079,.31),0]
    }
    // Reduce the section progressively from the wishbone pickups to the tip.
    const nose=(1-smooth(x,-2.40,-1.42))*(1-smooth(a,.156,.31))
    return [.036*nose,-.026*nose*smooth(y,.16,.34),-.277*z*nose]
  }
  if(key==='halo'||key==='cockpit'||key==='cameras'||key.startsWith('mirrors'))return [0,0,0]
  const intake=smooth(y,.806,.928)*smooth(x,-.18,-.059)*(1-smooth(x,.15,.66))*(1-smooth(a,.209,.40))
  const spine=smooth(x,.1,.59)*(1-smooth(x,1.35,1.585))*smooth(y,.73,.88)*(1-smooth(a,.031,.112))
  const flank=smooth(x,-.91,-.47)*(1-smooth(x,.68,1.31))*smooth(a,.253,.476)*smooth(y,.132,.263)*(1-smooth(y,.612,.75))
  // The underside tucks in just behind the initial inlet before expanding
  // over the cooler. Blend to the same displacement on the back of the duct.
  const lip=bell((x+.627)/.236)*smooth(a,.282,.416)*(1-smooth(a,.742,.83))*smooth(y,.306,.38)*(1-smooth(y,.598,.699))
  const recess=bell((x+.414)/.328)*smooth(a,.319,.657)*(1-smooth(y,.248,.494))*smooth(y,.119,.204)
  const shoulder=bell((x-.106)/.567)*smooth(y,.245,.58)
  const lower=bell((x+.396)/.35)*(1-smooth(y,.29,.45))
  const fin=bell((x-.78)/.59)*smooth(y,.636,.765)*smooth(a,0,.09)*(1-smooth(a,.28,.467))
  return [-.046*lip-.064*lip*smooth(y,.391,.506),
    .011*intake+.031*spine+.045*fin+flank*(.027*shoulder+.094*lower)+.035*lip,
    z*(.186*intake+.065*flank-.149*recess+.062*lip-.116*fin)]
}

// Visible external fittings. The ducts and their lips belong to sidepods,
// the fin travels with the cover and the fitments follow their own wings.
export function fwDetails(doc,paint,groups){
  const black=doc.createMaterial('fw48_carbon').setBaseColorFactor([.006,.008,.012,1])
  const seam=doc.createMaterial('fw48_satin').setBaseColorFactor([.035,.041,.052,1])
  const alloy=doc.createMaterial('fw48_metal').setBaseColorFactor([.35,.363,.375,1])
  const lime=doc.createMaterial('fw48_marker').setBaseColorFactor([.57,.71,.001,1])
  function put(key,geo,mat=black,project){
    const group=groups.get(key)
    if(!group.has(mat))group.set(mat,{vertices:[],normals:[],uv:[]})
    const g=group.get(mat)
    if(geo.index)geo=geo.toNonIndexed()
    const pos=geo.attributes.position,n=geo.attributes.normal
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      g.vertices.push(x,y,z);g.normals.push(n.getX(i),n.getY(i),n.getZ(i))
      if(project)g.uv.push(...project(x,y,z))
    }
  }
  function tube(key,pts,r,mat){
    const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)))
    put(key,new T.TubeGeometry(path,Math.max(3,pts.length*3),r,8,false),mat)
  }
  // The source leaves an open cutout aft of the cover. Model the visible
  // pipe as a thin-walled taper with a recessed, soot-dark inner bore.
  if(!groups.has('exhaust')){
    groups.set('exhaust',new Map())
    const pipe=doc.createMaterial('fw48_pipe_metal').setBaseColorFactor([.14,.112,.097,1])
    const inner=doc.createMaterial('fw48_pipe_lining').setBaseColorFactor([.001,.0015,.002,1])
    const shell=(profile,mat)=>put('exhaust',new T.LatheGeometry(
      profile.map(([x,r])=>new T.Vector2(r,x)),64).rotateZ(-Math.PI/2).translate(0,.562,0),mat)
    shell([[1.232,.044],[1.485,.047],[1.676,.052],[1.735,.056],[2.056,.056],[2.061,.055],[2.061,.053]],pipe)
    shell([[2.061,.053],[1.736,.053],[1.495,.044],[1.232,.04],[1.232,0]],inner)
    for(const x of [1.74,1.879,2.052])put('exhaust',new T.TorusGeometry(.056,.0019,6,64)
      .rotateY(Math.PI/2).translate(x,.562,0),seam)
  }
  const sideUV=(x,y,s)=>[(s>0?3.05+x:2.55-x)/5.6,((s>0?1.34:2.68)-y)/4.8]
  const fin=[[.3,.95],[.473,1.064],[.747,1.031],[1.158,.995],[1.348,.984],
    [1.38,.973],[1.41,.9],[1.454,.756],[1.328,.697],[.716,.805]]
  const blade=new T.ExtrudeGeometry(new T.Shape(fin.map(p=>new T.Vector2(...p))),{depth:.006,bevelSize:.002,bevelThickness:.001,bevelSegments:2})
  put('engine-cover',blade.translate(0,0,-.003),paint,sideUV)
  // Trace the front edge of the roll hoop before the stance correction.
  // The visible rim is black, with a ribbed copper wrap aft of the lip.
  const rim=doc.createMaterial('fw48_intake_rim').setBaseColorFactor([.013,.016,.019,1])
  const arc=[[.933,0],[.935,.074],[.939,.109],[.947,.121],[.962,.128],[.985,.127],[1.014,.121],
    [1.042,.108],[1.066,.091],[1.08,.071],[1.086,.048],[1.087,0]]
  const mouth=arc.map(([y,z])=>[-.085,y,z])
  tube('chassis',[...mouth,...mouth.slice(1).reverse().map(([x,y,z])=>[x,y,-z])],.0042,rim)
  for(const s of [-1,1]){
    // Return the splitter into the duct instead of leaving a freestanding rib.
    const panel=[[-.084,.935,.085*s],[-.084,1.086,.031*s],[.036,1.063,.027*s],[.035,.94,.072*s]]
    const vaneWall=new T.BufferGeometry().setFromPoints(panel.map(a=>new T.Vector3(...a)))
    vaneWall.setIndex([0,1,2,2,3,0])
    vaneWall.computeVertexNormals()
    put('chassis',vaneWall,rim)
    tube('chassis',panel.slice(0,2),.0035,rim)
    put('cameras',new T.BoxGeometry(.021,.028,.009).rotateZ(.22).translate(.046,1.18,.038*s))
    put('cameras',new T.CylinderGeometry(.011,.011,.008,20).rotateZ(Math.PI/2).translate(-.023,1.141,.087*s),seam)
    const suffix=s>0?'_L':'_R',pod='sidepods'+suffix
    // Cantilevered, thin upper lip with a black rolled leading edge.
    const section=[[.309,.635,-.867],[.397,.634,-.874],[.527,.639,-.842],[.644,.645,-.771],[.726,.621,-.68],[.775,.593,-.586]]
    const points=[]
    for(let i=0;i<section.length-1;i++){
      const chord=([z,y,x])=>[[x,y,z*s],[x+.062,y+.009,(z+.021)*s],[x+.172,y-.004,(z+.032)*s],[x+.091,y-.02,(z+.021)*s],[x,y,z*s]]
      const a=chord(section[i]),b=chord(section[i+1])
      for(let j=0;j<4;j++)points.push(...a[j],...b[j],...b[j+1],...b[j+1],...a[j+1],...a[j])
    }
    const lip=new T.BufferGeometry()
    lip.setAttribute('position',new T.Float32BufferAttribute(points,3))
    lip.computeVertexNormals()
    put(pod,lip)
    tube(pod,section.map(([z,y,x])=>[x,y,z*s]),.0055,seam)
    for(const x of [-1.092,-.605]){
      put('boards'+suffix,new T.CylinderGeometry(.006,.006,.018,10).rotateX(Math.PI/2)
        .translate(x,.149,s*(.934-.16*(x+.95)**2)),seam)
    }
    // Outboard curved dive plane visible next to the front endplate.
    const blade=new T.Shape([[-2.513,.223],[-2.397,.245],[-2.267,.257],[-2.248,.251],[-2.414,.236],[-2.507,.217]].map(p=>new T.Vector2(...p)))
    const vane=new T.ExtrudeGeometry(blade,{depth:.163,bevelThickness:.001,bevelSize:.001,bevelSegments:2})
    vane.translate(0,0,.706)
    if(s<0)vane.scale(1,1,-1)
    put('front-plates'+suffix,vane)
    // Outer wing stays and small pressure taps silhouetted against the tyre.
    for(const r of [.314,.596]){
      const z=r*s
      tube('front-wing', [[-2.672,.159,z],[-2.57,.198,z],[-2.491,.24,z]],.0032,seam)
      put('front-wing',new T.SphereGeometry(.008,8,6).translate(-2.491,.24,z),r>.5?lime:seam)
    }
    for(const dz of [.245,.439]){
      tube('rear-wing',[[1.947,.795,s*dz],[2.017,.81,s*dz],[2.083,.864,s*dz]],.004,seam)
    }
    // The short stays tie the upright to the inboard floor.
    for(const h of [.13,.25]){
      tube('boards'+suffix,[[-1.019,h,s*.926],[-1.03,h,s*.843],[-1.009,h-.028,s*.717]],.006,black)
    }
    // Raised runner on the floor edge.
    tube('floor',[[-.582,.079,.905*s],[-.17,.072,.926*s],[.231,.071,.921*s],[.727,.077,.888*s],[1.016,.091,.819*s]],.008,black)
  }
}
