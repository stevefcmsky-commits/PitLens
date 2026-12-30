import * as T from 'three'

// Join the arm and upright along a shared, 24-edge opening. Subdivision
// rounds the shoulder without leaving a tube end or an internal wall.
// Arm stations: x, y, z, half depth, half height, finish,
// section angle and leading edge drop. The first four form
// the crown. Leg stations: y, leading x, trailing x, half width, finish.
export function fairing(w,finish,arm,leg,decal){
  let points=[],faces=[]
  const vertex=p=>points.push(p)-1
  const quad=(a,b,c,d,m)=>faces.push([a,b,c,d,m])
  const crown=w.material('crown_paint',0xffffff,decal.team+'-crown')
  const path=[...arm.slice(1).reverse().map(([x,y,z,r,h])=>[x,y,-z,r,h]),...arm]
  const mid=arm.length-1
  const rings=path.map(([x,y,z,r,h],i)=>{
    const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)]
    // A swept crown needs fore-aft sections through the fork. Following
    // the tangent here would pinch the inner surface across the centreline.
    const [,,,,,,sweep,drop=0]=arm[Math.abs(i-mid)]
    const angle=sweep==null?Math.atan2(b[0]-a[0],b[2]-a[2]):Math.sign(i-mid)*sweep
    return Array.from({length:12},(_,j)=>{
      const t=Math.PI*j/6,u=Math.cos(t),v=Math.sin(t),off=r*u
      // Roll the top away from the leading edge so the blade and fork
      // meet on the same tangent in side view.
      const setback=1.55*drop*Math.max(0,u)*Math.max(0,v)
      return vertex([x-off*Math.cos(angle)+setback,y+h*v-drop*u*(u+1)/2,z+off*Math.sin(angle),y])
    })
  })
  for(let i=1;i<rings.length;i++){
    const a=rings[i-1],b=rings[i]
    for(let j=0;j<12;j++){
      if(i>mid-3&&i<=mid+3&&j>=6)continue
      const k=(j+1)%12
      const station=Math.min(Math.abs(i-mid),Math.abs(i-1-mid))
      const ink=decal.patches.some(([start,end])=>station>=start&&station<end)&&(j<2||j>=10)
      quad(a[j],b[j],b[k],a[k],ink?w.paint:station<4&&j<6?crown:arm[station][5]??finish)
    }
  }
  // Closed anchor ends, including when the part is inspected in isolation.
  for(const end of [0,rings.length-1]){
    const ring=rings[end], [x,y,z]=path[end],centre=vertex([x,y,z,y])
    for(let i=0;i<12;i+=2){
      const triplet=[ring[i],ring[i+1],ring[(i+2)%12]]
      if(end)triplet.reverse()
      quad(centre,...triplet,arm.at(-1)[5]??finish)
    }
  }
  const six=fn=>Array.from({length:6},(_,i)=>fn(i))
  let last=[...six(i=>rings[mid-3+i][0]),...six(i=>rings[mid+3][(12-i)%12]),
    ...six(i=>rings[mid+3-i][6]),...six(i=>rings[mid-3][6+i])]
  for(const [y,front,back,width,mat=finish,tilt=0] of leg){
    const next=last.map((_,i)=>{
      const t=(i-3)*Math.PI/12
      return vertex([(front+back-(back-front)*Math.cos(t))/2,y-tilt*Math.cos(t),width*Math.sin(t),y])
    })
    for(let i=0;i<24;i++){
      const k=(i+1)%24
      quad(last[i],next[i],next[k],last[k],mat)
    }
    last=next
  }
  const [y,front,back,,base=finish]=leg.at(-1),centre=vertex([(front+back)/2,y,0,y])
  for(let i=0;i<24;i+=2)quad(centre,last[(i+2)%24],last[i+1],last[i],base)

  // Catmull-Clark. Preserve the continuous section centre for decal UVs.
  const avg=rows=>rows[0].map((_,k)=>rows.reduce((v,p)=>v+p[k],0)/rows.length)
  for(let pass=0;pass<2;pass++){
    const old=points,patches=faces,edges=new Map()
    const nodes=old.map(()=>({centres:[],edges:[]}))
    points=old.slice();faces=[]
    const centres=patches.map(f=>vertex(avg(f.slice(0,4).map(i=>old[i]))))
    const indices=patches.map((f,index)=>f.slice(0,4).map((a,j)=>{
      const b=f[(j+1)%4],key=Math.min(a,b)*old.length+Math.max(a,b)
      let edge=edges.get(key)
      if(!edge){
        const half=avg([old[a],old[b]])
        edge={ends:[old[a],old[b]],id:vertex(half)}
        edges.set(key,edge)
        nodes[a].edges.push(half);nodes[b].edges.push(half)
      }
      const c=points[centres[index]]
      edge.ends.push(c);nodes[a].centres.push(c)
      return edge.id
    }))
    for(const {ends,id} of edges.values()){
      if(ends.length!==4)throw Error('Unsealed Halo edge')
      points[id]=avg(ends)
    }
    nodes.forEach(({centres,edges},i)=>{
      if(!edges.length)return // removed underside of the crown
      const n=edges.length,f=avg(centres),e=avg(edges)
      points[i]=old[i].map((v,k)=>(f[k]+2*e[k]+(n-3)*v)/n)
    })
    patches.forEach((f,i)=>{
      for(let j=0;j<4;j++)quad(f[j],indices[i][j],centres[i],indices[i][(j+3)%4],f[4])
    })
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>p.slice(0,3)),3))
  const groups=new Map(),map=new Map()
  for(const [a,b,c,d,m] of faces){
    if(!groups.has(m))groups.set(m,[])
    groups.get(m).push(a,b,c,a,c,d)
    if(m===w.paint)for(const i of [a,b,c,d]){
      const [x,y,z,h]=points[i]
      map.set([x,y,z].map(Math.fround).join(),w.flank(Math.max(1.93,Math.min(2.45,decal.u(x))),1.184+(y-h)*decal.height,z))
    }
  }
  geometry.setIndex([...groups.values()].flat())
  geometry.computeVertexNormals()
  for(const [mat,indices] of groups){
    geometry.setIndex(indices)
    w.add('halo',mat,geometry,mat===crown
      ?(x,y,z)=>[.5+z*2,.5-(x+.69)*2]
      :(x,y,z)=>map.get([x,y,z].join()))
  }
}
