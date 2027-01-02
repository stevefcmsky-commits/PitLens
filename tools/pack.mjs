import {workshop} from './fabrication.mjs'
import {a526} from './a526.mjs'
import {vf26} from './vf26.mjs'
import {Document,NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS,EXTTextureWebP} from '@gltf-transform/extensions'
import {dedup,prune,meshopt,weld} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs'
import {scan} from './scan.mjs'
import {occlusion} from './occlusion.mjs'
import {addRims} from './rims.mjs'
import {dressSeat} from './cockpit.mjs'
import {fwDetails,fwProfile,slickRubber} from './fw48.mjs'
import {bodywork,bahrainFit} from './bodywork.mjs'
import {fitCockpit,fitMarkings,isPlate} from './clearance.mjs'
import {fitAxles,fitSlicks,fitStance} from './fit.mjs'
import {addVanes} from './vanes.mjs'

const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
await MeshoptEncoder.ready
const decal=/decal|number|livery|labels/i
const wheel=/tire|tyre|tread|slick|sidewall|wheel_hub|^wheel$|_wheel\b/i

// Give the two scratch-built cars a fine 2x2 carbon twill. Map in physical
// coordinates so zooming in does not stretch a single tile over a whole wing.
async function laminate(doc,groups){
  const size=256,pixels=Buffer.alloc(size*size*3)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const over=((x>>4)+(y>>4))%4<2
    const u=over?x:y,v=over?y:x
    const strand=Math.sin(Math.PI*(u%16+.5)/16)
    const sheen=Math.sin(Math.PI*(v%32+.5)/32)
    const k=3*(y*size+x)
    const level=Math.round(15+strand*(over?15:8)+4*sheen+1.5*Math.sin(u*2.5))
    pixels[k]=level;pixels[k+1]=level+1;pixels[k+2]=level+3
  }
  const png=await sharp(pixels,{raw:{width:size,height:size,channels:3}}).png().toBuffer()
  const tile=doc.createTexture('laminate').setImage(png).setMimeType('image/png')
  for(const batch of groups.values())for(const [mat,{vertices,uv}] of batch){
    if(mat.getName()!=='carbon_weave')continue
    mat.setBaseColorTexture(tile).setBaseColorFactor([1,1,1,1])
    for(let i=0;i<vertices.length;i+=3){
      const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
      uv.push((x+y*.69+z)*10,(z-x+y*.72)*10)
    }
  }
}
function region(node,mat,island,id) {
  const [x,y,z]=island.mid,a=Math.abs(z),[w,h,b]=island.size
  const side=z>0?'_L':'_R'
  const end=x<0?'front':'rear'
  if(/mirror/.test(node+mat)||/glass/.test(mat)&&a>.5)return 'mirrors'+side
  if(id==='wil'){
    if(w<.24&&x>-.12&&x<.2&&y>.91&&y<1.07&&a<.25)return 'engine-cover'
    if(x>-.87&&x<-.6&&a>.56&&y>.57&&w<.42&&b<.02)return 'mirrors'+side
  }
  if(node==='safetycell'){
    // The Racing Bulls source names only the centre strut "halo".
    if(island.lo[1]>.69&&y>.76&&x<0&&w>.7&&b>.55&&h<.25)return 'halo'
    if(x>1&&a<.1&&b<.14&&w>.95&&y>.46&&y<.66)return 'exhaust'
  }
  if(/steering|^sw_|_sw|cockpit|lcd|gp21|kers|paddle|_dial|indicator|clearled|plastic_interior|cl ared|glass|cinture/.test(mat+' '+node))return 'cockpit'
  if(wheel.test(mat)||/^(tyre|wheel)_/.test(node))return end+'-wheels'+side
  if(/disc|caliper/.test(mat+' '+node))return 'brakes'+side
  if(/suspension|tether/.test(node))return end+'-suspension'+side
  if(node==='halo')return 'halo'
  if(node.startsWith('frontwingmoving'))return 'front-wing_F'
  if(node.startsWith('rearwingmoving'))return 'rear-wing_F'
  if(node==='nosecone')return 'nose'
  if(node.includes('sidepod'))return 'sidepods'+side
  if(/rear[ _]?light|rtt_light/.test(mat)&&a<.28)return 'rain-light'
  if(/color|camera_wing/.test(mat+' '+node)&&y>1)return 'cameras'
  if(x< -2.05&&island.hi[0]< -1.65){
    if(a<.17&&b<.4&&y>.345)return 'nose'
    if(a>.61&&b<.52)return 'front-plates'+side
    // These cars have three fully separate wing profiles. Move the upper
    // two as intact elements, keeping the nose and main plane stationary.
    if((id==='wil')&&b>1.3&&h<.22)return x> -2.62?'front-wing_F':'front-wing'
    if(b>1.25)return 'wingSlice'
    return 'front-wing'+(y>.247&&x> -2.65?'_F':'')
  }
  if(x>1.79&&w<1.5){
    if(id==='fer'||id==='rbr'){
      // Preserve the fixed first plane and the moving tandem as two rigid
      // assemblies. Painted faces and decals must follow the same hinge.
      if(a>.535&&b<.17&&y>.81)return 'rear-plates'+side
      if(id==='rbr'){
        // Discard the rigid tie rod of the launch wing. A telescoping link
        // follows the Miami flap in the viewer. Retain the central fairing.
        if(b<.011&&a<.01&&island.lo[0]>2.162&&island.hi[1]>.97)return 'replace'
        // The small nose cap and slot-gap stays belong to the *moving*
        // lower flap even though they are below its trailing edge.
        if(island.lo[0]>2.162&&island.hi[0]<2.253&&island.lo[1]>.848&&y<.885&&a<.12)return 'rear-wing_F'
      }
      if(id==='fer'&&island.lo[0]>=2.174&&y>.888&&island.hi[1]>.89&&h<.20)return 'flapSlice'
      if(id==='rbr'&&island.lo[0]>=2.162&&y>.859&&island.hi[1]>.88&&h<.20)return 'flapSlice'
      if(id==='rbr'&&x>1.93&&x<2.21&&a<.031&&b<.07&&y>.87)return 'rear-wing_C'
      if(y>.805&&h<.24)return 'rear-wing'
    }
    if(node==='rearwing_top'&&b<.045&&y>.86)return 'rear-wing'
    if(node==='rearwing_top'&&b>.97&&h>.4)return 'tailSlice'
    if(y>.42&&(a>.355||h>.32&&a>.235)&&b<.65)return 'rear-plates'+side
    if(a<.12&&y>.4&&y<.7&&w>.14&&h<.25)return 'exhaust'
    if(y>.51||node.includes('rearwing'))return 'rear-wing'+(x>2.035&&y>.84&&h<.23?'_F':'')
    if(w<.155&&a<.11&&x>2.11)return 'rain-light'
    if(y<.39)return 'floor'
    return 'rear-wing'
  }
  if(w>1.8||b>1.34||node==='safetycell'||node==='topcanopy_bm')return 'panelSlice'
  if(x< -1.12&&a>.235&&y<.72){
    if(x< -1.98&&a>.51)return 'front-plates'+side
    if(a>.55&&Math.abs(x+1.7)<.26&&h>.25)return 'brakes'+side
    return 'front-suspension'+side
  }
  if(x>1.27&&a>.18&&y<.65){
    if(a>.49&&Math.abs(x-1.7)<.25&&h>.25)return 'brakes'+side
    if(y<.24)return 'floor'
    return 'rear-suspension'+side
  }
  if(x>1.06&&x<2.11&&a<.12&&y>.42&&y<.68&&w>.56&&b<.2)return 'exhaust'
  if(x< -1.49)return 'nose'
  if(y>1.095&&x<.5)return 'cameras'
  if(y>.688&&y<.89&&x<-.36&&a>.335&&w<.52)return 'mirrors'+side
  if(x>-.25&&x<.12&&w<.5&&island.hi[1]>1.02)return 'engine-cover'
  if(x<.09&&x> -1.2&&y>.79&&w<1.35&&island.hi[1]>.84)return 'halo'
  if(x<-.26&&x> -1.3&&a>.54&&y<.43)return 'boards'+side
  if(y<.29&&w>.6||node.includes('floor')||node.includes('diffuser'))return 'floor'
  if(/generic/.test(mat)&&x>.18&&x<1.5&&y>.28&&a<.43){
    return 'replace'
  }
  if(a>.333&&x>-.84&&x<1.25&&y>.275)return 'sidepods'+side
  if(x>.08&&y>.36)return 'engine-cover'
  if(x<-.04&&x>-.96&&a<.18&&y>.26&&w<.82)return 'cockpit'
  return 'chassis'
}

// Split the few continuous skins. A vertex carries position, normal and original UV.
function cut(poly,axis,plane){
  const low=[],high=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=a[axis]-plane,db=b[axis]-plane
    if(da<=0)low.push(a)
    if(da>=0)high.push(a)
    if(da*db<0){
      const f=da/(da-db),mid=a.map((v,j)=>v+f*(b[j]-v))
      low.push(mid);high.push(mid)
    }
  }
  return [low,high]
}
function tailPanel(poly,add){
  const [right,r]=cut(poly,2,-.462),[mid,left]=cut(r,2,.462)
  add('rear-plates_R',right);add('rear-plates_L',left)
  add('rear-wing',mid)
}
function panel(poly,add,onlyWing,splitHalo,showNose,wrapHalo){
  const [fw,rest]=showNose?[[],poly]:onlyWing?[poly,[]]:cut(poly,0,-2.106)
  if(fw.length){
    const [right,r]=cut(fw,2,-.641),[middle,left]=cut(r,2,.641)
    add('front-plates_R',right);add('front-plates_L',left)
    if(middle.length){
      const [lower,upper]=cut(middle,1,.329)
      add('front-wing',lower)
      const [a,mid]=cut(upper,2,-.169),[top,b]=cut(mid,2,.169)
      add('front-wing_F',a);add('front-wing_F',b);add('nose',top)
    }
  }
  if(rest.length===0)return
  const [nose,r]=cut(rest,0,-1.56)
  add('nose',nose)
  const [bottom,above]=cut(r,1,.288)
  const [near,far]=cut(bottom,0,-.552)
  const [base,parts]=cut(near,1,.084)
  const [outerR,restFloor]=cut(parts,2,-.736),[core,outerL]=cut(restFloor,2,.736)
  add('floor',far);add('floor',base);add('floor',core)
  add('boards_R',outerR);add('boards_L',outerL)
  if(!above.length)return
  const [body,tail]=cut(above,0,1.78)
  if(tail.length)tailPanel(tail,add)
  const [right,center]=cut(body,2,-.34),[mid,left]=cut(center,2,.34)
  for(const [outsideBody,side] of [[right,'_R'],[left,'_L']]){
    let p=outsideBody
    if(wrapHalo){
      // The FW48 donor carries the outer arcs of the Halo in the main
      // chassis mesh. Keep them together with the inboard arc on removal.
      const [front,rear]=cut(p,0,-.204)
      const [lower,arc]=cut(front,1,.775)
      add('halo',arc)
      add('sidepods'+side,rear)
      p=lower
    }
    const [board,pod]=cut(p,0,-.745)
    const [deflector,inlet]=cut(board,1,.418)
    const [inside,outside]=cut(deflector,2,side==='_R'?-.562:.562)
    add('boards'+side,side==='_R'?inside:outside)
    add('sidepods'+side,side==='_R'?outside:inside)
    add('sidepods'+side,inlet);add('sidepods'+side,pod)
  }
  const [cell,cover]=cut(mid,0,.08)
  add('engine-cover',cover)
  if(!splitHalo)return add('chassis',cell)
  const [back,headrest]=cut(cell,0,-.204)
  const [frame,top]=cut(back,1,.775)
  add('chassis',headrest);add('chassis',frame);add('halo',top)
}
async function pack(id){
  const build={haa:vf26,alp:a526}[id]
  const {doc,prims}=build?{doc:new Document(),prims:[]}:await scan(id)
  if(build){doc.createScene();doc.createBuffer()}
  else fitCockpit(prims,id)
  const root=doc.getRoot(),scene=root.listScenes()[0],buffer=root.listBuffers()[0]
  const groups=new Map()
  const custom=['wil','haa','alp'].includes(id)
  let paint
  if(custom){
    const atlas=doc.createTexture('paint-atlas').setImage(fs.readFileSync('cache/'+id+'-atlas.png')).setMimeType('image/png')
    paint=doc.createMaterial('paint-atlas').setBaseColorTexture(atlas)
  }
  if(build)build(workshop(doc,groups,paint,id))
  const seat=id==='vca'
  const lining=doc.createMaterial('seat_lining').setBaseColorFactor([.009,.011,.015,1])
  const duct=doc.createMaterial('duct_carbon').setBaseColorFactor([.003,.004,.006,1])
  const post=doc.createMaterial('mount_carbon').setBaseColorFactor([.012,.014,.021,1])
  const mirror=doc.createMaterial('mirror_paint').setBaseColorFactor(id==='wil'?[.008,.14,.52,1]:[.011,.014,.019,1])
  if(id==='wil')mirror.setBaseColorTexture(paint.getBaseColorTexture()).setBaseColorFactor([1,1,1,1])
  const origNodes=root.listNodes()
  const sidewallMaps=new Set()
  const byName=new Map()
  for(const {name,node,prim,pos,normal,uvs,pieces} of prims){
    if(custom&&/^(decal|number|livery|redbull_wheel_hub)/i.test(name))continue
    const skin=custom&&/^(chasis|chassis2|body)/.test(name)
    let mat=prim.getMaterial()
    if(custom&&/tire_sides|sidewall/i.test(name))sidewallMaps.add(mat.getBaseColorTexture())
    const vertex=i=>[pos[3*i],pos[3*i+1],pos[3*i+2],normal[3*i],normal[3*i+1],normal[3*i+2],uvs[2*i],uvs[2*i+1]]
    let inlet=false
    function add(region,poly){
      if(poly.length<3)return
      if((id==='fer'||id==='rbr')&&region==='rear-wing'&&poly.every(v=>v[1]<.814))region='rear-wing_B'
      if(!groups.has(region))groups.set(region,new Map())
      const group=groups.get(region)
      const x=(poly[0][0]+poly[1][0]+poly[2][0])/3
      const y=(poly[0][1]+poly[1][1]+poly[2][1])/3
      const z=(poly[0][2]+poly[1][2]+poly[2][2])/3
      const surface=inlet?duct:seat&&node==='cockpit'&&name==='generic'?lining:
        skin&&region.startsWith('mirrors')?y>.778?mirror:post:skin?paint:mat
      if(!group.has(surface))group.set(surface,{vertices:[],normals:[],uv:[]})
      const g=group.get(surface)
      for(let j=2;j<poly.length;j++)for(const v of [poly[0],poly[j-1],poly[j]]){
        g.vertices.push(v[0],v[1],v[2])
        const factor=1/(Math.hypot(v[3],v[4],v[5])||1)
        g.normals.push(v[3]*factor,v[4]*factor,v[5]*factor)
        // Map rear-facing text by height. A top projection mirrored it
        // vertically when looking forward from the rear of the car.
        if(id==='wil'&&surface===mirror){
          g.uv.push((3.05+1.278+(v[2]-Math.sign(z)*.666)*3.8)/5.6,(3.74-.80-4.9*(v[1]-.812))/4.8)
        }else if(surface!==paint){if(surface.getBaseColorTexture())g.uv.push(v[6],v[7])}
        else{
          const a=Math.abs(z),sgn=z>0?1:-1
          let u=0,w=0
          if(region.startsWith('front-wing')){
            u=region==='front-wing_F'&&y>.201?.42+(v[0]+2.45)*.79:v[0]+2.879
            if(region==='front-wing_F'&&y<.201)u=.265
            w=v[2]
          }
          else if(region.startsWith('front-plates')){
            if(sgn*(poly[0][5]+poly[1][5]+poly[2][5])<.8){u=1.815;w=0}
            else{u=1.281+(v[0]+2.465)*sgn;w=.747-v[1]}
          }
          else if(region==='rear-wing_F'){
            // Keep the rear-facing wordmark upright across the entire foil.
            const upper=poly[0][4]+poly[1][4]+poly[2][4]>0
            u=2.113+((upper?.882:.87)-v[1])*.868;w=upper?-v[2]:v[2]
          }else if(region==='rear-wing'){u=1.815;w=0}
          else if(node==='Object_168'||node==='Object_5'||region==='cockpit'){u=1.815;w=0}
          else if(x< -1.025&&a<.129&&y>.203){u=v[0];w=v[2]}
          else if(region==='halo'&&a<.158){u=-.61;w=-.705}
          else if(region==='halo'){
            u=-.599+(v[0]+.585)*sgn;w=-.58-(v[1]-.888+.197*(v[0]+.585))
          }else if(node==='Object_40'&&x>1.039&&a<.272&&y<.60){u=1.815;w=0}
          else if(node==='Object_40'&&x<.231&&y>.683&&y<.866&&a<.369){u=-1.617;w=.10}
          else{
            const d=fwProfile(v[0],v[1],v[2],region)
            const h=v[1]+d[1]
            g.uv.push((3.05+(sgn===1?v[0]+d[0]:-.5-v[0]-d[0]))/5.6,((sgn===1?1.34:2.68)-h)/4.8)
            continue
          }
          g.uv.push((3.05+u)/5.6,(3.74+w)/4.8)
        }
      }
    }
    for(const p of pieces){
      mat=prim.getMaterial()
      if(isPlate(name,p))mat=mat.clone().setName('chassis_plate_decal')
      // Separate recessed inner walls from the painted sidepod skin.
      inlet=(id==='wil')&&skin&&p.lo[0]>-.7&&p.hi[0]<-.4&&p.hi[1]<.56&&Math.abs(p.mid[2])>.32
      let group=region(node,name.toLowerCase(),p,id)
      if(group==='replace')continue
      if(group.startsWith('brakes_'))group+=p.mid[0]<0?'F':'R'
      for(let j=0;j<p.idx.length;j+=3){
        const tri=[vertex(p.idx[j]),vertex(p.idx[j+1]),vertex(p.idx[j+2])]
        if(group==='panelSlice'||group==='wingSlice')panel(tri,add,group==='wingSlice',['wil','aud','rbr'].includes(id),skin&&p.size[0]>4.3,id==='wil'&&node==='Object_40')
        else if(group==='flapSlice'){
          const [right,r]=cut(tri,2,-.534),[flaps,left]=cut(r,2,.534)
          add('rear-plates_R',right);add('rear-plates_L',left);add('rear-wing_F',flaps)
        }
        else if(group==='tailSlice')tailPanel(tri,add)
        else add(group,tri)
      }
    }
  }
  // Give the moving profiles clearance inside the endplate shoulders.
  // The inner edge of the SF-26 fairing is closer to the centre line.
  if(id==='fer'||id==='rbr'){
    const limit=id==='fer'?.525:.529
    for(const {vertices} of groups.get('rear-wing_F').values()){
      for(let i=2;i<vertices.length;i+=3)vertices[i]*=limit/.534
    }
  }
  if(id==='wil')addRims(id,doc,prims,groups)
  if(id==='wil')addVanes(id,doc,paint,groups)
  if(seat)dressSeat(id,doc,groups)
  if(!build)bodywork(id,doc,groups)
  if(id==='wil')fwDetails(doc,paint,groups)
  fitAxles(groups)
  if(!build)fitSlicks(groups)
  fitStance(groups,id)
  bahrainFit(id,groups)
  if(build)await laminate(doc,groups)
  if(!build)fitMarkings(groups,doc)
  for(const old of origNodes)old.dispose()
  const acc=(type,data)=>doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(buffer)
  for(const [key,materialGroups] of groups){
    const mesh=doc.createMesh(key),node=doc.createNode(key).setMesh(mesh)
    scene.addChild(node)
    for(const [mat,g] of materialGroups){
      const p=doc.createPrimitive().setMaterial(mat)
      p.setAttribute('POSITION',acc('VEC3',g.vertices))
      p.setAttribute('NORMAL',acc('VEC3',g.normals))
      if(mat.getBaseColorTexture())p.setAttribute('TEXCOORD_0',acc('VEC2',g.uv))
      mesh.addPrimitive(p)
    }
    byName.set(key,mesh)
  }
  for(const ext of root.listExtensionsUsed())ext.dispose()
  for(const m of root.listMaterials()){
    const n=m.getName().toLowerCase()
    m.getBaseColorTextureInfo()?.setTexCoord(0)
    const isTyre=/tyre|tire|tread|slick|sidewall/.test(n)
    const metal=/disc|chrome|silver|hub|metal/.test(n)
    const body=/paint|^chasis|^chassis|^body$/.test(n)
    m.setDoubleSided(true).setOcclusionTexture(null).setMetallicRoughnessTexture(null)
    if(m.getBaseColorTexture()&&m.getNormalTexture()&&/tyre|tire|tread|slick|carbon|paints|_wheel_hub/i.test(n)&&(!custom||isTyre)){
      m.getNormalTextureInfo().setTexCoord(0)
      m.setNormalScale(isTyre?.39:.32)
    }else m.setNormalTexture(null)
    m.setMetallicFactor(metal?.58:isTyre?0:body?.21:.11)
    m.setRoughnessFactor(isTyre?.76:metal?.32:body?.291:decal.test(n)?.315:.47)
    if(build&&n==='indicator_lens')m.setEmissiveFactor([.32,.34,.36])
    if(build&&n==='dash_lcd')m.setEmissiveTexture(m.getBaseColorTexture()).setEmissiveFactor([.48,.48,.48])
    if(build&&n==='steering_laminate')m.setRoughnessFactor(.365)
    if(build&&n==='carbon_weave'){m.setMetallicFactor(id==='alp'?.19:.43).setRoughnessFactor(id==='alp'?.45:.48);if(id==='alp')m.setBaseColorFactor([.66,.66,.66,1])}
    if(build&&n==='duct_carbon')m.setMetallicFactor(0).setRoughnessFactor(.9)
    if(build&&n==='tread_rubber')m.setRoughnessFactor(.59)
    if(build&&body)m.setMetallicFactor(id==='alp'?.35:.205).setRoughnessFactor(id==='alp'?.29:.315)
    if(id==='alp'&&n==='a526_nose_paint')m.setMetallicFactor(.24).setRoughnessFactor(.31); if(id==='alp'&&n==='a526_nose_flank')m.setMetallicFactor(.22).setRoughnessFactor(.36); if(id==='alp'&&n==='a526_wheel_cover')m.setMetallicFactor(.36).setRoughnessFactor(.30)
    if(id==='alp'&&n==='a526_nose_rose_paint')m.setMetallicFactor(.16).setRoughnessFactor(.42)
    if(id==='alp'&&n==='a526_wing_paint')m.setMetallicFactor(.12).setRoughnessFactor(.47)
    if(id==='alp'&&n==='a526_mainplane_paint')m.setMetallicFactor(.06).setRoughnessFactor(.61).setBaseColorFactor([.18,.18,.18,1])
    if(id==='alp'&&n==='tread_rubber')m.setRoughnessFactor(.75)
    if(id==='wil'&&n==='paint-atlas')m.setRoughnessFactor(.34).setMetallicFactor(.246)
    if(id==='wil'&&n==='rim_dark')m.setBaseColorFactor([.003,.004,.005,1])
    if(id==='wil'&&n.startsWith('carbon.'))m.setBaseColorFactor([.38,.414,.45,1]).setRoughnessFactor(.406)
    if(id==='wil'&&n.startsWith('tire_tread'))m.setBaseColorTexture(await slickRubber(doc)).setRoughnessFactor(.688)
    if(decal.test(n))m.setAlphaMode('MASK').setAlphaCutoff(.4)
    else m.setAlphaMode('OPAQUE')
    if(n==='glass')m.setAlphaMode('BLEND')
  }
  await doc.transform(prune({keepSolidTextures:true}),dedup(),weld())
  occlusion(doc)
  const webp=doc.createExtension(EXTTextureWebP).setRequired(true)
  for(const t of root.listTextures()){
    const name=t.getName()
    const limit=root.listMaterials().some(m=>m.getNormalTexture()===t)?768:decal.test(name)||/paint|chasis|chassis|livery/i.test(name)?4096:1536
    const pipeline=sharp(t.getImage()).resize({width:limit,height:limit,fit:'inside',withoutEnlargement:true})
    const keepAlpha=root.listMaterials().some(m=>m.getBaseColorTexture()===t&&m.getAlphaMode()!=='OPAQUE')
    if(sidewallMaps.has(t)){
      // Print the compound marks in white, retaining the relief in the original UV map.
      const {data,info}=await pipeline.ensureAlpha().raw().toBuffer({resolveWithObject:true})
      for(let j=0;j<data.length;j+=4){
        if(data[j]>45&&data[j]>1.32*data[j+2]){
          const value=Math.min(255,data[j]*1.12)
          data[j]=value;data[j+1]=id==='wil'?value*.81:value;data[j+2]=id==='wil'?value*.04:value
        }
      }
      const updated=sharp(data,{raw:info})
      if(!keepAlpha)updated.removeAlpha()
      t.setImage(await updated.webp({quality:94,alphaQuality:97,effort:3}).toBuffer()).setMimeType('image/webp')
      continue
    }
    if(!keepAlpha)pipeline.removeAlpha()
    const img=await pipeline.webp({quality:92,alphaQuality:97,effort:3}).toBuffer()
    t.setImage(img).setMimeType('image/webp')
  }
  await doc.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizationVolume:'scene',quantizePosition:16,quantizeNormal:12,quantizeTexcoord:15}))
  if(!webp.isRequired())throw Error('Missing WebP')
  const dir='assets/cars'
  fs.mkdirSync(dir,{recursive:true})
  const glb=await io.writeBinary(doc)
  fs.writeFileSync(dir+'/'+id+'.glb',glb)
  console.log(id,(glb.length/1048576).toFixed(2),'MiB',[...byName.keys()].sort().join(' '))
}
for(const id of process.argv.slice(2))await pack(id)
