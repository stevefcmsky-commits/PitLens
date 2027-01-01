import {frontAxle} from './front-axle.ts'

// Material splits and UV seams duplicate vertices. Reconnect only exact
// coincidences within a primitive, retaining every original triangle.
export function islands(index:ArrayLike<number>,point:(i:number)=>number[]){
  const parent=new Map<number,number>(),coords=new Map<string,number>(),points=new Map<number,number[]>()
  const find=(x:number):number=>{
    let root=x
    while(parent.get(root)!==root)root=parent.get(root)!
    while(x!==root){const next=parent.get(x)!;parent.set(x,root);x=next}
    return root
  }
  for(let i=0;i<index.length;i++){
    const k=index[i]
    if(!parent.has(k)){
      const p=point(k),key=p.join(',')
      points.set(k,p)
      parent.set(k,coords.get(key)??k)
      coords.set(key,k)
    }
    if(i%3)parent.set(find(k),find(index[i-i%3]))
  }
  const groups=new Map<number,{indices:number[],lo:number[],hi:number[],inner?:number[]}>()
  for(let i=0;i<index.length;i++){
    const k=index[i],root=find(k),p=points.get(k)!
    if(!groups.has(root))groups.set(root,{indices:[],lo:p.slice(),hi:p.slice()})
    const g=groups.get(root)!
    g.indices.push(k)
    for(let j=0;j<3;j++){g.lo[j]=Math.min(g.lo[j],p[j]);g.hi[j]=Math.max(g.hi[j],p[j])}
  }
  for(const g of groups.values()){
    if(g.hi[2]-g.lo[2]<.29)continue
    // Find the centre of the inboard end, even when the pivot is almost
    // level with the upright and a height test misses the actuating link.
    const edge=[...new Set(g.indices)].map(i=>points.get(i)!).filter(p=>p[2]<g.lo[2]+.015)
    g.inner=[0,1,2].map(j=>edge.reduce((sum,p)=>sum+p[j],0)/edge.length)
  }
  return [...groups.values()]
}
// These are spatial groups, not claims about push/pull-rod function.
// Never slice a link across a height threshold.
export function linkLayer(lo:number[],hi:number[],front:boolean,team:string,inner?:number[]){
  const level=.5*(lo[1]+hi[1])
  if(front&&inner&&frontAxle[team]){
    const rod=frontAxle[team].rod
    if(Math.hypot(...inner.map((v,i)=>v*1000-rod[i]))<4)return 'links'
  }
  if(front&&(team==='alp'||team==='haa')){
    // The two independent drawings identify the rocker and upright.
    // Keep all joint balls with their own arms, including during isolation.
    const pull=team==='alp'
    const x=(lo[0]+hi[0])*.5
    if(hi[2]-lo[2]>.45){
      // With a known inboard pickup, only the exact rod match above is an actuator.
      // A steep wishbone may have the same bounding-box height.
      if(!inner&&hi[1]-lo[1]>.212)return 'links'
      return level>.47?'upper':'lower'
    }
    const outer=lo[2]>.4
    const joint=outer?(pull?[-1.677,.529]:[-1.674,.311]):frontAxle[team].rod.slice(0,2).map(v=>v/1000)
    if(Math.hypot(x-joint[0],level-joint[1])<.004)return 'links'
    return level>.476?'upper':'lower'
  }
  if(front&&(hi[2]-lo[2]<.30||hi[1]-lo[1]>.11&&hi[0]-lo[0]<.19))return 'links'
  const divide=front?.434:['haa','wil'].includes(team)?.38:.445
  return level>divide?'upper':'lower'
}
