
import * as T from 'three'
import type {CoursePoint} from './course'
import {sceneryMaterials,seatGeometry,spectatorGeometry,sceneryRandom as rand} from './scenery-materials'

// Scenery remains independent of course/rail geometry: every object is
// decoration behind the physical barrier. Instancing and spatial bins keep
// the grandstand spectators and foliage affordable even in a 22-car grid.
type Item={x:number;y:number;z:number;sx:number;sy:number;sz:number;angle:number;color:number;q?:T.Quaternion}
type Label={x:number;y:number;z:number;w:number;h:number;tile:number;side:number}
const UP=new T.Vector3(0,1,0)
export class TrackScenery{
  readonly root=new T.Group()
  private mat=sceneryMaterials()
  private leafGeo=new T.PlaneGeometry(1,1)
  private fenceGeo=new T.PlaneGeometry(1,1)
  private stemGeo=new T.CylinderGeometry(.50,1,1,6)
  private blockGeo=new T.BoxGeometry(1,1,1)
  private headGeo=new T.IcosahedronGeometry(1,0)
  private capGeo=new T.CylinderGeometry(.87,1,1,7,1)
  private tyreGeo=new T.CylinderGeometry(1,1,1,10,1)
  private seatGeo=seatGeometry()
  private people=spectatorGeometry()
  private batches:T.InstancedMesh[]=[]
  private blockers:Item[]=[]
  private signMesh=new T.Mesh(new T.BufferGeometry(),this.mat.sign)
  private shadow=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({uniforms:{density:{value:.28}},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`attribute float rounded;varying vec2 shadowUV;varying float circular;void main(){shadowUV=uv;circular=rounded;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 shadowUV;varying float circular;uniform float density;void main(){float d=1.-length((shadowUV-.5)*2.);float ellipse=smoothstep(0.,.40,d);float roof=smoothstep(0.,.025,shadowUV.x)*smoothstep(0.,.025,1.-shadowUV.x)*smoothstep(0.,.11,shadowUV.y)*smoothstep(0.,.11,1.-shadowUV.y);gl_FragColor=vec4(.018,.022,.029,density*mix(roof,ellipse,circular));#include <colorspace_fragment>}`.replace(';#include',';\n#include').replace('<colorspace_fragment>}','<colorspace_fragment>\n}')}))
  private lightKey=''
  private light=new T.Vector3(1,1,1)
  private machine=new T.Object3D()
  constructor(parent:T.Object3D){
    parent.add(this.root);this.root.name='Track scenery'
    this.shadow.renderOrder=-4;this.shadow.position.y=.004
    this.root.add(this.shadow,this.signMesh)
  }
  // Bin the dense, repeating objects; the renderer rejects entire off-camera
  // sections instead of processing every person or tree on a closed circuit.
  private batch(geo:T.BufferGeometry,material:T.Material,items:Item[],region=0){
    if(!items.length)return
    const groups=new Map<string,Item[]>()
    for(const p of items){
      const key=region?Math.floor(p.x/region)+'/'+Math.floor(p.z/region):'all'
      let list=groups.get(key);if(!list){list=[];groups.set(key,list)}list.push(p)
    }
    for(const group of groups.values()){
      const batch=new T.InstancedMesh(geo,material,group.length)
      for(const [i,p] of group.entries()){
        this.machine.position.set(p.x,p.y,p.z)
        if(p.q)this.machine.quaternion.copy(p.q);else this.machine.rotation.set(0,p.angle,0)
        this.machine.scale.set(p.sx,p.sy,p.sz);this.machine.updateMatrix()
        batch.setMatrixAt(i,this.machine.matrix);batch.setColorAt(i,new T.Color(p.color))
      }
      batch.computeBoundingBox();batch.computeBoundingSphere()
      this.root.add(batch);this.batches.push(batch)
    }
  }
  private signs(labels:Label[]){
    const pos:number[]=[],uv:number[]=[],idx:number[]=[]
    for(const {x,y,z,w,h,tile,side} of labels){
      const k=pos.length/3,u0=(tile%16)/16,u1=u0+1/16,v1=1-Math.floor(tile/16)/4,v0=v1-.25
      pos.push(x-w/2,y-h/2,z,x+w/2,y-h/2,z,x-w/2,y+h/2,z,x+w/2,y+h/2,z)
      if(side>0)uv.push(u0,v0,u1,v0,u0,v1,u1,v1)
      else uv.push(u1,v0,u0,v0,u1,v1,u0,v1)
      idx.push(k,k+1,k+2,k+2,k+1,k+3)
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeBoundingSphere()
    this.signMesh.geometry.dispose();this.signMesh.geometry=g
  }
  replace(points:CoursePoint[],origin:number,closed:boolean){
    for(const b of this.batches){b.removeFromParent();b.dispose()}
    this.batches=[];this.blockers=[]
    const concrete:Item[]=[],metal:Item[]=[],paint:Item[]=[],steel:Item[]=[],glass:Item[]=[],lit:Item[]=[],fixtures:Item[]=[]
    const leaves:Item[]=[],trunks:Item[]=[],seats:Item[]=[],bodies:Item[]=[],heads:Item[]=[],caps:Item[]=[],sitting:Item[]=[],standing:Item[]=[],tyres:Item[]=[],fences:Item[]=[],labels:Label[]=[]
    const add=(list:Item[],x:number,y:number,z:number,sx:number,sy:number,sz:number,color:number,angle=0,casts=false,q?:T.Quaternion)=>{
      const item={x:x-origin,y,z,sx,sy,sz,color,angle,q};list.push(item);if(casts)this.blockers.push(item)
    }
    const beam=(list:Item[],ax:number,ay:number,az:number,bx:number,by:number,bz:number,width:number,color:number,depth=width)=>{
      const d=new T.Vector3(bx-ax,by-ay,bz-az),length=d.length()
      if(length<.01)return
      const q=new T.Quaternion().setFromUnitVectors(UP,d.divideScalar(length))
      add(list,(ax+bx)/2,(ay+by)/2,(az+bz)/2,width,length,depth,color,0,false,q)
    }
    const label=(x:number,y:number,z:number,w:number,h:number,tile:number,side:number)=>labels.push({x:x-origin,y,z,w,h,tile,side})
    const clear=(x:number,z:number,margin=21)=>{
      for(let j=0;j<points.length;j+=3)if((points[j].x-x)**2+(points[j].z-z)**2<margin**2)return false
      return true
    }
    const crown=(x:number,y:number,z:number,w:number,h:number,n:number,tint:number)=>{
      const angle=rand(n+19)*Math.PI
      for(let k=0;k<3;k++)add(leaves,x,y+(rand(n+4+k)-.5)*h*.10,z,w*(.90+.18*rand(n+k)),h*(.91+.15*rand(n+8+k)),1,tint,angle+k*Math.PI/3)
    }
    const tree=(x:number,z:number,r:number,h:number,n:number)=>{
      const tint=[0xdce1bb,0xc8d5ad,0xe0d9bf,0xc6cbb0][Math.floor(rand(n+9)*4)]
      const stemColor=[0x675c4b,0x756c59,0x514c42][Math.floor(rand(n+2)*3)]
      const leanX=(rand(n+51)-.5)*r*.28,leanZ=(rand(n+59)-.5)*r*.28
      // Slender bifurcated trunks and sparse branches remain visible through
      // the alpha-tested canopy. Deciduous proportions vary at each site.
      beam(trunks,x,0,z,x+leanX,h*.73,z+leanZ,.16+ r*.035,stemColor)
      for(let k=0;k<4;k++){
        const a=rand(n+17+k*13)*Math.PI*2,r1=r*(.27+rand(n+42+k)*.22)
        const bx=x+leanX+Math.cos(a)*r1,bz=z+leanZ+Math.sin(a)*r1
        const bh=h*(.71+rand(n+5+k)*.14)
        beam(trunks,x+leanX*.7,h*.47,z+leanZ*.7,bx,bh,bz,.07+rand(n+8+k)*.035,stemColor)
        crown(bx,bh+h*.10,bz,r*(1.20+rand(n+67+k)*.25),h*(.36+.11*rand(n+101+k)),n+k*31,tint)
      }
      crown(x+leanX,h*.89,z+leanZ,r*1.58,h*.57,n+141,tint)
      this.blockers.push({x:x-origin,y:h*.82,z,sx:r*1.65,sy:h*.7,sz:r*1.6,angle:0,color:0})
    }
    let last=-200,lastShelter=-200
    for(const p of points){
      if(p.at-last<18)continue;last=p.at
      if(closed&&Math.abs(p.x)<252&&Math.abs(p.z)<.02&&!p.curve)continue
      for(const side of [-1,1]){
        const n=Math.round(p.x*2)+Math.round(p.z*3)+side*31,off=side*(27+rand(n)*31),x=p.x+off*Math.sin(p.heading),z=p.z+off*Math.cos(p.heading)
        if(!clear(x,z))continue
        const r=2.0+rand(n+1)*2.5,h=4.4+rand(n+7)*4.2
        tree(x,z,r,h,n)
        const bx=x+side*Math.sin(p.heading)*12,bz=z+side*Math.cos(p.heading)*12
        if(rand(n+5)>.48&&clear(bx,bz,19))tree(bx,bz,r*.64,h*.65,n+73)
        // Low uneven shrub groups nearer the rail add depth and variation
        // without impinging upon any physical contact patch or other roads.
        if(rand(n+4)>.24){
          const o=side*(16+rand(n+33)*7),sx=p.x+o*Math.sin(p.heading),sz=p.z+o*Math.cos(p.heading)
          if(clear(sx,sz,12))for(let k=0;k<2;k++){
            const a=rand(n+k+11)*6.28,w=1.5+rand(n+71+k)*1.7,h=.9+rand(n+72+k)*1.3
            crown(sx+Math.cos(a)*1.25,h*.62,sz+Math.sin(a)*1.25,w,h,n+k*41,0xd2d9b2)
          }
        }
        // Intermittent neutral marshal shelters beyond the catch rail.
        if(p.at-lastShelter>180&&rand(n+1)>.65){
          const s=side*15.4,mx=p.x+s*Math.sin(p.heading),mz=p.z+s*Math.cos(p.heading)
          if(clear(mx,mz,11)){
            lastShelter=p.at
            add(concrete,mx,.13,mz,4.5,.26,2.8,0xe8e6df,p.heading)
            add(paint,mx,1.1,mz,3.9,1.85,2.1,0x888f84,p.heading)
            add(metal,mx,2.24,mz,4.25,.22,2.5,0xbec1ba,p.heading,true)
          }
        }
      }
    }

    // Main straight: real openings, recessed workshop cavities, separate
    // reflective glass panes, modular concrete support and steel roofs. Stand
    // terraces and seating are individual pieces, with stairs and railings.
    if(closed){
      const start=points.filter(p=>Math.abs(p.z)<.01&&Math.abs(p.x)<230&&!p.curve&&Math.abs(Math.sin(p.heading))<1e-7&&Math.cos(p.heading)>.99999)
      const min=Math.min(...start.map(p=>p.x)),max=Math.max(...start.map(p=>p.x))
      if(Number.isFinite(min)&&max-min>35){
        const startX=Math.ceil(min/10)*10,stopX=Math.floor(max/10)*10
        let bay=0
        for(let x=startX+5;x<stopX-4.9;x+=10,bay++){
          const n=Math.round(x)*71+bay*113
          const pitOK=clear(x,-24,12)&&clear(x,-13,9)&&clear(x,-31,11)
          if(pitOK){
            // Concrete bay frame and deep open garages: no false black doors
            // on the same plane as the facade. Back/side/ceiling form a cavity.
            add(concrete,x,.12,-23.8,9.96,.24,21.4,0xd8d7cb)
            add(concrete,x,2.11,-30.3,9.93,4.2,.34,0x929590)
            add(concrete,x-4.86,2.12,-24.1,.32,4.24,12.5,0xbcc0b8)
            add(concrete,x+4.86,2.12,-24.1,.32,4.24,12.5,0xbcc0b8)
            add(paint,x,2.06,-29.98,9.55,3.83,.12,0x343937)
            add(concrete,x,4.45,-24.0,9.98,.38,15.45,0xe0ded3)
            // Recess depth and work area; roller shutters only in some bays.
            if(rand(n+17)>.74){
              add(metal,x,2.55,-18.36,8.8,3.12,.12,0xc5c7c1)
              add(steel,x,1.03,-18.29,8.9,.12,.19,0x686f68)
            }else{
              add(paint,x,3.84,-18.45,8.86,.45,.20,0x565e5c)
              for(let k=0;k<3;k++){
                const px=x-3.1+k*2.82
                add(fixtures,px,4.21,-20.55,.77,.08,.28,0xffffff)
                if(k!==1){
                  const col=[0x474e51,0x986a52,0x435a66,0x5b615b][Math.floor(rand(n+20+k*7)*4)]
                  add(paint,px,.63,-24.25,.92,1.22,.69,col)
                  add(steel,px,.96,-23.88,.84,.065,.08,0xb1b7ae)
                  add(steel,px,.66,-23.88,.84,.065,.08,0xb1b7ae)
                }
              }
              for(let k=0;k<3;k++)add(tyres,x+3.6,.17+k*.26,-26.5,.36,.24,.36,0x252827)
              add(paint,x-2.2,.58,-26,1.8,1.12,.80,0x4b504c)
              add(steel,x-2.2,1.14,-26,1.94,.10,.88,0x949c91)
            }
            // Front garage threshold, structural piers and a thin canopy lip.
            add(concrete,x-4.84,2.23,-17.78,.32,4.42,.80,0xedeee4)
            add(concrete,x,4.31,-17.24,9.97,.24,1.34,0xd6d7ce)
            add(steel,x,4.16,-16.61,10,.10,.15,0x79837c)
            add(paint,x,4.08,-17.92,9.4,.32,.12,[0x4d6364,0x866348,0x6f7167,0x596b73][Math.floor(bay/4)%4])
            label(x,3.98,-17.77,.62,.57,bay%48,1)
            // Hospitality level: dark reflective panes in separate mullions;
            // lit office bays become visible at night without hundreds of lamps.
            add(concrete,x,6.54,-24.8,9.90,3.85,12.5,0xc1c4ba)
            add(metal,x,4.91,-18.24,9.92,.65,.20,0xbfc3bc)
            for(let j=0;j<5;j++){
              const px=x-3.84+j*1.92
              const tint=[0x41535d,0x4d606a,0x40515c,0x59676b][Math.floor(rand(n+7+j*5)*4)]
              add(rand(n+29+j*11)>.82?lit:glass,px,6.62,-18.37,1.82,2.68,.06,tint)
              add(steel,px+.93,6.62,-18.28,.052,2.72,.12,0xa4b0ae)
              add(steel,px,6.05,-18.27,1.81,.045,.10,0x87958e)
            }
            add(concrete,x,8.24,-18.32,9.96,.33,.54,0xd4d5cb)
            add(metal,x,8.83,-23.2,10,.31,15.8,0x9fa7a2,0,true)
            add(steel,x,8.58,-15.4,10,.13,.15,0x67736c)
            // Varied roof plant and vents, below the parapet rim.
            if(bay%3===0){
              add(steel,x+1.1,9.30,-25.4,2.35,.72,1.65,0x8f9993)
              add(metal,x+1.1,9.72,-25.4,2.42,.11,1.73,0xadb4ac)
            }
            // Marked pit apron tile lines and low trackside separating wall.
            add(paint,x,.252,-13.53,9.9,.012,.095,0xbbbab0)
            add(paint,x-4.7,.249,-15.78,.10,.014,4.35,0xa6a69a)
            add(concrete,x,.40,-12.82,9.92,.64,.36,0xc7c8bf)
            add(steel,x,.76,-12.83,10,.075,.075,0x9ca6a1)
          }

          const standOK=clear(x,23,12)&&clear(x,14,10)&&clear(x,32,12)
          if(standOK){
            const aisle=bay%3===1
            // Ground plinth, terrace nosings and visible riser seams. Selected
            // bays contain real longitudinal stair aisles, not occupied stripes.
            add(concrete,x,.45,16.05,9.95,.90,.52,0xb8bbb3)
            for(let row=0;row<9;row++){
              const z=16.82+row*1.64,y=1.05+row*.85
              const tint=[0xd6d6cf,0xd0d1c9,0xd9d9d0][Math.floor(rand(n+row)*3)]
              add(concrete,x,y-.10,z,9.96,.20,1.62,tint)
              add(concrete,x,y-.50,z-.77,9.97,.78,.12,tint)
              add(steel,x,y+.02,z-.83,10,.038,.048,0x8a928b)
              if(aisle){
                // Intermediate step and yellow/neutral edge nosing.
                add(concrete,x,y-.33,z-.38,1.24,.24,.70,0xd6d7cf)
                add(paint,x,y+.025,z-.77,1.24,.014,.09,0xbba575)
              }
              const rowSeat=[0x4f626b,0x52626b,0x657277,0x586d73,0x8b4d42,0x545f60][(Math.floor(bay/3)+Math.floor(row/3))%6]
              const wardrobe=[0x283237,0x434c51,0x62717b,0xb6b7ab,0xe0ded2,0x984c42,0x565c4f,0x485b69,0xa68a65,0x70746e,0x30363c]
              const skin=[0xb8896d,0xcfaa91,0x8a6650,0x604b3c,0xa57f63]
              const pants=[0x343a3e,0x4d5353,0x46403b,0x596166,0x39474e]
              for(let seat=0;seat<14;seat++){
                if(aisle&&(seat===6||seat===7))continue
                const id=n+row*233+seat*41,px=x-4.62+seat*.71
                add(seats,px,y,z+.16,1,.97,1,rowSeat)
                // Seeded occupancy varies by grandstand block and row; small
                // contiguous groups and gaps avoid a random colour checkerboard.
                const occupancy=.47+.15*rand(Math.floor(bay/3)*121+row*3)
                if(rand(id+13)>occupancy)continue
                const s=rand(id+2),upright=s>.80&&row<5,bodyHeight=.90+.20*rand(id+5),spin=(rand(id+9)-.5)*.32
                const shirt=wardrobe[Math.floor(rand(id+4)*wardrobe.length)],face=skin[Math.floor(rand(id+7)*skin.length)]
                const cz=z+.09+(rand(id+11)-.5)*.105,bx=px+(rand(id+16)-.5)*.08
                const by=y+(upright?1.01:.71)*bodyHeight
                add(bodies,bx,by,cz,1,bodyHeight,1,shirt,spin)
                add(heads,bx,by+.36*bodyHeight,cz-.034,.109*bodyHeight,.129*bodyHeight,.107*bodyHeight,face,spin)
                if(rand(id+23)>.72)add(caps,bx,by+.46*bodyHeight,cz-.045,.119,.065,.12,[0x343c3d,0xd9dbce,0x8b5346,0x5b6b75][Math.floor(rand(id+43)*4)],spin)
                // Upper legs hidden behind distant terraces need not render;
                // the nearby front rows still show believable seated posture.
                if(upright)add(standing,bx,y+.36,cz,1,bodyHeight,1,pants[Math.floor(rand(id+29)*pants.length)],spin)
                else if(row<4)add(sitting,bx,y+.43,cz,1,bodyHeight,1,pants[Math.floor(rand(id+29)*pants.length)],spin)
              }
            }
            // Rear backing / escape aisle, structural steel and cantilevered
            // roof trusses; no giant opaque wall in front of the audience.
            add(concrete,x,7.44,31.33,9.95,.70,.58,0xc4c8bf)
            add(metal,x,11.96,24.5,10,.27,20.4,0xbec4ba,0,true)
            add(steel,x,11.73,14.4,10,.16,.30,0x6a756f)
            add(steel,x,11.45,24.1,10,.12,.13,0x7d8981)
            add(steel,x-4.69,5.96,30.5,.25,11.8,.32,0x89938a)
            add(steel,x-4.69,11.13,24.4,.18,.18,17.6,0x808981)
            beam(steel,x-4.69,8.05,30.5,x-4.69,11.55,15.6,.16,0x858e84)
            for(let k=0;k<4;k++){
              const z=17.1+k*3.7
              beam(steel,x-4.69,11.16,z,x-4.69,11.60,z+3.65,.08,0x7c8780)
            }
            if(aisle){
              for(const dx of [-.72,.72]){
                for(let row=0;row<9;row++)add(steel,x+dx,1.47+row*.85,16.82+row*1.64,.043,.68,.043,0x878d86)
                beam(steel,x+dx,1.80,16.65,x+dx,8.60,30.03,.046,0x9caaa1)
              }
              label(x,1.45,15.70,.66,.62,56+bay%8,-1)
            }
            // Catch fence behind the physical guardrail. Fine cutout diamond
            // mesh is shared; posts, tension rails and cap beam are geometry.
            add(fences,x,2.17,12.78,9.98,3.05,1,0xb1b7b2)
            for(const dx of [-4.95,0]){
              add(steel,x+dx,2.07,12.81,.074,3.65,.074,0x828b85)
              beam(steel,x+dx,3.65,12.81,x+dx,4.0,13.23,.055,0x838d85)
            }
            for(const h of [.64,3.67])add(steel,x,h,12.79,10,.045,.045,0x8a938c)
          }
        }
      }
    }

    this.batch(this.blockGeo,this.mat.concrete,concrete)
    this.batch(this.blockGeo,this.mat.sheet,metal)
    this.batch(this.blockGeo,this.mat.painted,paint)
    this.batch(this.blockGeo,this.mat.steel,steel)
    this.batch(this.blockGeo,this.mat.glass,glass)
    this.batch(this.blockGeo,this.mat.interior,lit)
    this.batch(this.blockGeo,this.mat.fixture,fixtures)
    this.batch(this.stemGeo,this.mat.painted,trunks,110)
    this.batch(this.leafGeo,this.mat.leaves,leaves,110)
    this.batch(this.seatGeo,this.mat.painted,seats,80)
    this.batch(this.people.body,this.mat.painted,bodies,80)
    this.batch(this.headGeo,this.mat.painted,heads,80)
    this.batch(this.capGeo,this.mat.painted,caps,80)
    this.batch(this.people.seated,this.mat.painted,sitting,80)
    this.batch(this.people.upright,this.mat.painted,standing,80)
    this.batch(this.tyreGeo,this.mat.painted,tyres)
    this.batch(this.fenceGeo,this.mat.fence,fences)
    this.signs(labels)
    this.root.userData.scenery={seats:seats.length,spectators:bodies.length,foliage:leaves.length,instances:concrete.length+metal.length+paint.length+steel.length+glass.length+lit.length+fixtures.length+trunks.length+leaves.length+seats.length+bodies.length+heads.length+caps.length+sitting.length+standing.length+tyres.length+fences.length,batches:this.batches.length}
    this.lightKey='';this.weather(this.light,1,0)
  }

  weather(sun:T.Vector3,day:number,wet:number){
    this.mat.weather(day,wet)
    this.shadow.visible=day>.08&&wet<.9
    this.shadow.material.uniforms.density.value=day*.37*(1.-wet*.78)
    const k=sun.toArray().map(x=>x.toFixed(3)).join('/');if(k===this.lightKey)return
    this.lightKey=k;this.light.copy(sun)
    const pos:number[]=[],uv:number[]=[],rounded:number[]=[],reach=Math.min(3.8,1/Math.max(.19,sun.y))
    for(const p of this.blockers){
      const x=p.x-sun.x*p.y*reach,z=p.z-sun.z*p.y*reach,rx=p.sx*.5,rz=p.sz*.5
      pos.push(x-rx,0,z-rz,x+rx,0,z-rz,x+rx,0,z+rz,x-rx,0,z-rz,x+rx,0,z+rz,x-rx,0,z+rz)
      uv.push(0,0,1,0,1,1,0,0,1,1,0,1)
      for(let i=0;i<6;i++)rounded.push(p.sy>1?1:0)
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('rounded',new T.Float32BufferAttribute(rounded,1));this.shadow.geometry.dispose();this.shadow.geometry=g
  }
  dispose(){
    this.root.removeFromParent();this.shadow.geometry.dispose();this.shadow.material.dispose();this.signMesh.geometry.dispose()
    for(const b of this.batches)b.dispose()
    for(const geo of [this.leafGeo,this.fenceGeo,this.stemGeo,this.blockGeo,this.headGeo,this.capGeo,this.tyreGeo,this.seatGeo,this.people.body,this.people.seated,this.people.upright])geo.dispose()
    this.mat.dispose()
  }
}
