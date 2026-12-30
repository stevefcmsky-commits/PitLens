import * as T from 'three'
import type {Example} from './filings'
import type {Car} from './car'

// Gold additions are dimensionless teaching aids. Sample the actual model for
// the contact height so each schematic vane rests on the illustrated surface.
export function illustrate(kind:Example,car:Car){
  car.pose(0,0)
  const group=new T.Group()
  const material=new T.MeshStandardMaterial({color:0xffb423,metalness:.46,roughness:.37,emissive:0x8d3403})
  const ray=new T.Raycaster()
  const down=new T.Vector3(0,-1,0)
  const skin:T.Mesh[]=[]
  car.root.traverseVisible(m=>{
    if(m instanceof T.Mesh&&!m.material.alphaTest&&!m.material.transparent)skin.push(m)
  })
  const body=skin.filter(m=>['engine-cover','sidepods','chassis'].includes(m.userData.part))
  function height(x:number,z:number,start=1.6,surface=skin){
    ray.set(new T.Vector3(x,start,z),down)
    return ray.intersectObjects(surface,false)[0]?.point.y??0
  }
  function blade(x:number,y:number,z:number,chord:number,span:number,incline:number,upright=false){
    const section=new T.Shape()
    section.moveTo(-.5,0);section.bezierCurveTo(-.55,.14,.01,.15,.5,.003)
    section.quadraticCurveTo(-.01,.036,-.44,-.017);section.lineTo(-.5,0)
    const geo=new T.ExtrudeGeometry(section,{depth:1,steps:kind==='louvre'?5:1,bevelEnabled:false,curveSegments:12})
    geo.translate(0,0,-.5)
    const obj=new T.Mesh(geo,material)
    obj.scale.set(chord,chord,span);obj.position.set(x,y,z)
    obj.rotation.set(upright?-Math.PI/2:0,0,incline)
    group.add(obj)
    return obj
  }
  if(kind==='cascade'||kind==='twin'){
    const x=car.team.id==='wil'?1.93:2.12
    const h=height(x,0)
    for(const z of [-.096,.096]){
      if(kind==='twin')blade(x,h+.01,z,.095,.172,.29)
      else for(let i=0;i<3;i++)blade(x-.054+i*.054,h+.016+i*.027,z,.075,.156,.35)
    }
  }
  if(kind==='hoop'){
    for(const sign of [-1,1])blade(.132,1.007,sign*.166,.088,.163,.27)
  }
  if(kind==='ris'){
    const x=2.196
    blade(x,height(x,0,.587)+.012,0,.148,.244,.36)
  }
  if(kind==='fence'){
    for(const sign of [-1,1])blade(1.912,.163,sign*.425,.429,.203,sign*.04,true)
  }
  if(kind==='vane'){
    for(const sign of [-1,1]){
      const x=-2.406,z=.704*sign
      const y=Math.max(...[.65,.70,.75].map(l=>height(x,sign*l)))
      blade(x,y+.014,z,.194,.134,.255)
    }
  }
  if(kind==='post'){
    const h=height(-.775,0)
    blade(-.775,h+.008,0,.081,.28,.27)
  }
  if(kind==='louvre'){
    // Follow the curved sidepod skin across both chord and span. Two flat
    // endpoints would bury most of a blade inside a convex shoulder.
    for(const sign of [-1,1]){
      const panel=(i:number,j:number)=>{
        const x=.11+.064*i,z=(.363-.009*i+.027*j)*sign
        return {x,z,y:height(x,z,1.4,body)}
      }
      const grid=Array.from({length:8},(_,i)=>Array.from({length:14},(_,j)=>panel(i,j)))
      // Avoid sharp engine-cover seams. Use a contiguous strip of the deck.
      let start=0,best=Infinity
      for(let first=0;first<=8;first++){
        let cost=.00006*Math.abs(first-3)
        for(let i=0;i<8;i++)for(let j=first;j<first+6;j++){
          const y=grid[i][j].y
          if(y<.3)cost+=2
          if(j>first)cost+=(y-grid[i][j-1].y)**2
          if(i)cost+=.25*(y-grid[i-1][j].y)**2
        }
        if(cost<best){best=cost;start=first}
      }
      for(let i=0;i<7;i++){
        const obj=blade(0,0,0,1,1,0),g=obj.geometry
        const p=g.getAttribute('position')
        for(let k=0;k<p.count;k++){
          const j=start+Math.round((p.getZ(k)+.5)*5)
          const a=grid[i][j],b=grid[i+1][j],t=p.getX(k)*.91+.5
          const y=a.y+(b.y-a.y)*t+.006+.016*t+.076*p.getY(k)
          p.setXYZ(k,a.x+(b.x-a.x)*t,y,a.z+(b.z-a.z)*t)
        }
        g.computeVertexNormals()
      }
    }
  }
  if(kind==='board'||kind==='endplate'){
    const board=kind==='board',x=board?-.996:-2.43
    for(const sign of [-1,1]){
      const z=sign*(board?.946:.785)
      const y=board?.159:height(x,z,.32)
      const length=board?.32:.126
      blade(x,y+length/2,z,board?.219:.18,length,sign*.137,true)
    }
  }
  const focus=new T.Box3().setFromObject(group).getCenter(new T.Vector3())
  if(kind==='louvre')new T.Box3().setFromObject(group.children[10]).getCenter(focus)
  if(['board','endplate','vane','hoop','fence'].includes(kind))focus.z=group.children.at(-1)!.position.z
  return {group,focus,dispose(){
    group.removeFromParent()
    for(const obj of group.children)(obj as T.Mesh).geometry.dispose()
    material.dispose()
  }}
}
