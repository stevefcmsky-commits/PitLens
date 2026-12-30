import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'

// The donor contains two complete belt configurations: the detailed harness
// resting against the empty seat and a lower-poly set wrapped around a driver.
// Keep the former, including its own buckle, lap and crotch straps.
export function fitCockpit(prims,id){
  const belts=prims.filter(p=>p.name.startsWith('gp21_cinture'))
  const harness=belts.flatMap(p=>p.pieces)
  const stowed=harness.filter(p=>p.idx.length>=3*2200&&p.size[0]>.30&&p.size[1]>.30)
  const worn=harness.filter(p=>p.idx.length===3*156&&p.size[0]>.30&&p.mid[1]>.5)
  if(stowed.length===2&&worn.length===2){
    for(const item of prims){
      const faces=belts.includes(item)?[224,156,108,100]:/^chrome\b/.test(item.name)?[718,436,246,244,216]:[]
      item.pieces=item.pieces.filter(p=>!(faces.includes(p.idx.length/3)&&Math.abs(p.mid[2])<.14&&p.mid[0]<0&&p.mid[0]>-.9))
    }
  }
  if(id!=='mer')return
  // Both shells of the W17 column extended through the display. Shorten
  // the end at the wheel, preserving the bearing and the forward mounting.
  for(const {name,pos,pieces} of prims){
    if(!/^generics\./.test(name))continue
    for(const p of pieces){
      const [x,y,z]=p.mid,[length,h,w]=p.size
      if(Math.abs(x+.775)>.006||Math.abs(y-.633)>.004||Math.abs(z)>.002||length<.28||length>.31||h>.026||w>.026)continue
      for(const i of new Set(p.idx)){
        const d=T.MathUtils.clamp((pos[i*3]+.883)/.126,0,1)
        pos[i*3]-=.089*d
      }
    }
  }
}

// Measure the inner skin, not the shared object origin: small differences in
// the wall angles can bury opposite corners of a planar scrutineering plate.
export function isPlate(name,p){
  const [x,y,z]=p.mid,[w,h,d]=p.size
  return /decals/i.test(name)&&p.idx.length===30&&x>-.6&&x<-.39&&y>.48&&y<.6&&z>.24&&z<.32&&
    w>.15&&w<.165&&h>.078&&h<.09&&d<.04
}
export function fitMarkings(groups,doc){
  const geom=new T.BufferGeometry(),positions=[]
  const markings=[],mask=/decal|number|livery|labels/i
  for(const [part,materials] of groups)for(const [material,g] of materials){
    const name=material.getName()
    if(mask.test(name)){
      markings.push({part,materials,name,g})
    }else if(!/glass/.test(name)){
      for(const x of g.vertices)positions.push(x)
    }
  }
  if(!markings.length)return
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  const tree=new MeshBVH(geom)
  const ray=new T.Ray(),at=new T.Vector3(),n=new T.Vector3()
  function lift(point,normal,range){
    ray.origin.copy(point).addScaledVector(normal,range)
    ray.direction.copy(normal).negate()
    const hit=tree.raycastFirst(ray,T.DoubleSide,0,range+.0004)
    return hit&&Math.abs(hit.face.normal.dot(normal))>.88?Math.max(0,range-hit.distance+.00021):0
  }
  for(const {part,materials,name,g} of markings){
    const {vertices:v,normals}=g
    if(name==='chassis_plate_decal'){
      n.fromArray(normals).normalize()
      let depth=0
      const a=at.clone(),b=at.clone(),c=at.clone()
      for(let i=0;i<v.length;i+=9){
        a.fromArray(v,i);b.fromArray(v,i+3);c.fromArray(v,i+6)
        for(let j=0;j<=20;j++)for(let k=0;k<=20-j;k++){
          at.copy(a).multiplyScalar(1-(j+k)/20).addScaledVector(b,j/20).addScaledVector(c,k/20)
          depth=Math.max(depth,lift(at,n,.0038))
        }
      }
      // Keep the face rigid. Its backing fills the varying space to the
      // curved wall, so the raised rim also holds up at glancing angles.
      const outline=[]
      for(let i=0;i<v.length;i+=3){
        at.fromArray(v,i).addScaledVector(n,depth).toArray(v,i)
        if(!outline.some(pt=>pt.distanceToSquared(at)<1e-12))outline.push(at.clone())
      }
      const center=outline.reduce((a,b)=>a.add(b),new T.Vector3()).divideScalar(outline.length)
      const u=new T.Vector3(0,1,0).cross(n).normalize(),w=n.clone().cross(u)
      const angle=pt=>{const r=pt.clone().sub(center);return Math.atan2(r.dot(w),r.dot(u))}
      outline.sort((a,b)=>angle(a)-angle(b))
      const rim={vertices:[],normals:[],uv:[]}
      function face(a,b,c){
        const norm=new T.Triangle(a,b,c).getNormal(new T.Vector3())
        for(const p of [a,b,c]){rim.vertices.push(...p.toArray());rim.normals.push(...norm.toArray())}
      }
      for(let i=0;i<outline.length;i++){
        const a=outline[i],b=outline[(i+1)%outline.length]
        const bottom=pt=>pt.clone().addScaledVector(n,-.0048)
        face(a,bottom(a),b);face(b,bottom(a),bottom(b));face(bottom(b),bottom(a),bottom(center))
      }
      materials.set(doc.createMaterial('plate_edge').setBaseColorFactor([.012,.016,.042,1]),rim)
      continue
    }
    // Limit correction to the local skin. Never pull lettering through
    // overhanging fasteners, switches, wing elements or other real parts.
    if(part!=='cockpit'&&part!=='halo'&&part!=='chassis'&&part!=='nose')continue
    const wheel=part==='cockpit'
    const range=wheel?.00052:.00062
    for(let i=0;i<v.length;i+=3){
      at.fromArray(v,i);n.fromArray(normals,i).normalize()
      if(n.lengthSq()<.5)continue
      const offset=lift(at,n,range)
      if(offset)at.addScaledVector(n,offset).toArray(v,i)
    }
  }
}
