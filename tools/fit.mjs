import {bodyDrop} from '../src/stance.ts'

// Use actual rolling surfaces, not the nominal size of a model's scene.
// The FIA C2.3.3 limit is a ceiling. Preserve shorter wheelbases and keep
// the rear datum (pipe, hinge, transmission) fixed when fitting long models.
export function fitAxles(groups){
  function axle(end){
    let low=Infinity,high=-Infinity,floor=Infinity
    for(const side of ['L','R']){
      const group=groups.get(end+'-wheels_'+side)
      for(const row of group.values()){
        const a=row.vertices
        for(let i=0;i<a.length;i+=3){
          low=Math.min(low,a[i]);high=Math.max(high,a[i]);floor=Math.min(floor,a[i+1])
        }
      }
    }
    return {x:(low+high)*.5,floor}
  }
  const front=axle('front'),rear=axle('rear')
  const wheelbase=rear.x-front.x
  const shift=wheelbase>3.4?wheelbase-3.3998:0
  if(!Number.isFinite(wheelbase)||Math.abs(front.floor)+Math.abs(rear.floor)>.05)throw Error('Check axle placement')
  // Blend only between the wheel envelopes. Applying the same continuous
  // map to all patches keeps the wheels round and decals on their surfaces.
  const start=front.x+.41,length=wheelbase-.82
  for(const group of groups.values())for(const {vertices:a,normals:n} of group.values()){
    for(let i=0;i<a.length;i+=3){
      const u=Math.max(0,Math.min(1,(a[i]-start)/length))
      const f=u*u*(3-2*u),df=6*u*(1-u)/length
      a[i]+=shift*(1-f)
      a[i+1]-=front.floor+(rear.floor-front.floor)*f
      n[i]=(n[i]+df*(rear.floor-front.floor)*n[i+1])/(1-df*shift)
      const scale=1/(Math.hypot(n[i],n[i+1],n[i+2])||1)
      n[i]*=scale;n[i+1]*=scale;n[i+2]*=scale
    }
  }
  // Source models sometimes lean to one side. Settle each remaining
  // raised wheel and its brake assembly as a unit, leaving sub-mm noise.
  for(const end of ['front','rear'])for(const side of ['L','R']){
    const wheel=groups.get(end+'-wheels_'+side)
    let gap=Infinity
    for(const {vertices:a} of wheel.values())for(let j=1;j<a.length;j+=3)gap=Math.min(gap,a[j])
    if(gap<.001)continue
    for(const group of [wheel,groups.get('brakes_'+side+(end==='front'?'F':'R'))]){
      for(const {vertices:a} of group.values())for(let j=1;j<a.length;j+=3)a[j]-=gap
    }
  }
}

// Match the Pirelli slick diameters in side view. Scale the complete rotating
// assembly about the axle line, carrying its brake upright with the centre.
// The outboard shoulder datum here is a display fit, not a track measurement.
export function fitSlicks(groups){
  for(const side of ['L','R'])for(const end of ['front','rear']){
    const front=end==='front',hand=side==='L'?1:-1
    const wheel=groups.get(end+'-wheels_'+side)
    const brake=groups.get('brakes_'+side+(front?'F':'R'))
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity)
    for(const {vertices:a} of wheel.values())for(let i=0;i<a.length;i+=3){
      for(let j=0;j<3;j++){
        const v=j===2?hand*a[i+j]:a[i+j]
        lo[j]=Math.min(lo[j],v);hi[j]=Math.max(hi[j],v)
      }
    }
    const d=front?.705:.710,cx=(lo[0]+hi[0])*.5
    const sx=d/(hi[0]-lo[0]),sy=d/(hi[1]-lo[1])
    const sz=Math.min(1,(front?.35:.43)/(hi[2]-lo[2]))
    const outer=Math.min(.9498,Math.max(hi[2],.944))
    for(const group of [wheel,brake])for(const {vertices:a,normals:n} of group.values()){
      for(let i=0;i<a.length;i+=3){
        a[i]=cx+(a[i]-cx)*sx
        a[i+1]=(a[i+1]-lo[1])*sy
        a[i+2]=hand*outer+(a[i+2]-hand*hi[2])*sz
        n[i]/=sx;n[i+1]/=sy;n[i+2]/=sz
        const m=Math.hypot(n[i],n[i+1],n[i+2])||1
        for(let j=i;j<i+3;j++)n[j]/=m
      }
    }
  }
}

// Match a 39 mm underfloor datum on the high-riding show meshes. Their
// wheel centres already sit at the correct height. Keep the outboard
// suspension pickups stationary, and blend from each inboard mounting.
export function fitStance(groups,id){
  const drop=bodyDrop(id)
  const rake={fer:.105,mcl:.132,mer:.112,rbr:.09,amr:.11,vca:.064,aud:.112,cad:.11}[id]
  if(!rake)return
  const clamp=t=>Math.min(1,Math.max(0,t))
  for(const [key,group] of groups){
    if(/wheels|brakes/.test(key))continue
    const link=key.includes('suspension')
    for(const {vertices:a,normals:n} of group.values())for(let j=0;j<a.length;j+=3){
      const x=a[j],y=a[j+1],z=a[j+2]
      let d=drop,dx=0,dy=0,dz=0
      if(link){
        const t=clamp((Math.abs(z)-.245)/.335)
        d*=1-t*t*(3-2*t)
        dz=-drop*6*t*(1-t)*Math.sign(z)/.335
      }else if(x< -1.81&&y>.31){
        // Lower the nose tip without separating the centre supports or
        // bringing the mainplane closer to the ground.
        const u=clamp((-x-1.81)/.84),v=clamp((y-.31)/.245)
        const b=u*u*(3-2*u),h=v*v*(3-2*v)
        d+=rake*b*h
        dx=-rake*6*u*(1-u)*h/.84
        dy=rake*b*6*v*(1-v)/.245
      }
      a[j+1]-=d
      if(!dx&&!dy&&!dz)continue
      n[j+1]/=1-dy
      n[j]+=dx*n[j+1];n[j+2]+=dz*n[j+1]
      const m=Math.hypot(n[j],n[j+1],n[j+2])||1
      n[j]/=m;n[j+1]/=m;n[j+2]/=m
    }
  }
}
