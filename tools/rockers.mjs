import * as T from 'three'
import {sourceAxle} from '../src/front-axle.ts'

// Reconstructed packaging behind each car's visible pickup. The last four
// points are estimates. They specify the pivot YZ, damper eye YZ, chassis
// eye XYZ and end of the torsion bar. The rack is cut at the centreline.
const installation={
  fer:[[620,122],[554,148],[-1540,478,30],-1210],
  mcl:[[588,113],[570,54],[-1611,432,108],-1175],
  mer:[[612,91],[552,119],[-1498,465,29],-1192],
  rbr:[[591,76],[531,97],[-1592,437,24],-1302],
  amr:[[600,108],[564,41],[-1552,428,109],-1178],
  wil:[[435,119],[504,140],[-1575,584,32],-1190],
  alp:[[331,37],[387,66],[-1498,492,29],-1284],
  haa:[[572,60],[516,94],[-1446,434,22],-1120],
  vca:[[527,119],[481,134],[-1556,405,31],-1232],
  aud:[[563,148],[499,157],[-1642,452,36],-1268],
  cad:[[452,98],[515,124],[-1489,564,24],-1141]
}
const V=a=>new T.Vector3(...a).multiplyScalar(.001)
export function rockers({begin,add,ring,box,iron,silver,dark,bronze,rubber,bright}){
  function pin(m,a,b,r,n=16,r2=r){
    const from=V(a),to=V(b),d=to.clone().sub(from)
    const g=new T.CylinderGeometry(r2*.001,r*.001,d.length(),n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
    add(g,m,...from.lerp(to,.5))
  }
  function pivot(x,[y,z],r){
    pin(iron,[x-17,y,z],[x+17,y,z],r+3,24)
    for(const s of [-1,1]){
      ring(bronze,(x+s*17)/1000,y/1000,z/1000,r/1000,.002)
      pin(bright,[x+s*17,y,z],[x+s*21,y,z],r-2,6)
      pin(dark,[x+s*21,y,z],[x+s*21.4,y,z],r*.4,6)
    }
  }
  for(const [id,{rod,rack}] of Object.entries(sourceAxle)){
    const [p,b,base,end]=installation[id]
    const [x,y,z]=rod
    const points=[[y,z],p,b]
    begin('front-suspension_rocker_'+id)
    // Twin cheek plates around the rod end. Extrude perpendicular to YZ.
    const outline=points.map(([h,w])=>new T.Vector2(-w*.001,h*.001))
    const centre=outline.reduce((a,v)=>a.add(v),new T.Vector2()).divideScalar(3)
    const shape=new T.Shape(outline.map(v=>v.clone().lerp(centre,-.19)))
    shape.holes.push(new T.Path(outline.map(v=>v.clone().lerp(centre,.56))))
    for(const offset of [-13,7]){
      const g=new T.ExtrudeGeometry(shape,{depth:.006,bevelSize:.0015,bevelThickness:.0015,bevelSegments:2})
      add(g,silver,(x+offset)/1000,0,0,0,Math.PI/2)
    }
    points.forEach((q,i)=>pivot(x,q,i===1?15:10))
    const bar=(a,c,r,m,n)=>pin(m,[a,...p],[c,...p],r,n)
    bar(x+19,end,8.5,iron)
    bar(x+16,x+53,14,dark,12)
    bar(x+52,x+57,14,bronze)
    bar(end-40,end,15,dark,12)
    bar(end-5,end+4,17,silver,6)
    for(let j=0;j<8;j++)bar(end-39+j*4,end-37+j*4,15.6,iron)
    begin('front-suspension_damper_'+id)
    const point=t=>base.map((v,i)=>v+t*([x,...b][i]-v))
    const damper=(a,c,r,m,n,r2)=>pin(m,point(a),point(c),r,n,r2)
    damper(.03,.97,6,bright)
    damper(.09,.18,9,iron,16,16)
    damper(.18,.65,16,dark,28)
    damper(.2,.24,17,silver,24)
    damper(.55,.66,17,bronze,24)
    damper(.66,.7,12,iron,20,9)
    damper(.84,.935,8,iron,6)
    for(let j=0;j<5;j++)damper(.27+j*.047,.289+j*.047,16.7,iron)
    pivot(base[0],base.slice(1),11)
    begin('front-suspension_rack_'+id)
    const [u,h,w]=rack
    const across=(a,c,r,m,n=16,r2=r)=>pin(m,[u,h,a],[u,h,c],r,n,r2)
    across(0,w,6,bright)
    across(0,w*.51,15,dark,24)
    across(w*.44,w*.52,16,silver)
    across(w*.52,w*.87,9,rubber)
    const folds=Math.max(3,Math.floor(w*.35/5))
    for(let j=0;j<folds;j++){
      const t=w*(.52+.35*j/folds),step=w*.35/folds
      across(t,t+.48*step,9,rubber,16,14)
      across(t+.48*step,t+step,14,rubber,16,9)
    }
    across(.87*w,.91*w,10,bronze)
    across(.93*w,w,8,iron,6)
    add(new T.SphereGeometry(.011,16,10),silver,...V(rack))
    const axis=[u+85,h+(h>550?-36:42),10]
    pin(iron,[u,h,10],axis,16,20,9)
    pin(bright,axis,[axis[0]+26,axis[1]+(h>550?-11:13),10],7,10)
    box(dark,u*.001,h*.001,.012,.039,.039,.024,0,0,0,.004)
    pivot(u,[h,11],10)
  }
}
