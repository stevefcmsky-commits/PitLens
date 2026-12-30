import {fieldSampler,type Point,type VectorField} from './field-sample.ts'

// Sample the leader's computed wake at its downstream section. Continue the
// velocity defect with lateral spreading and exponential recovery. This is a
// one-way approximation, not a simultaneous two-car solution.
export function tandem(front:Uint8Array,back:Uint8Array,separation:number,offset:number){
  const upstream=fieldSampler(front),downstream=fieldSampler(back)
  const a:Point=[0,0,0],b:Point=[0,0,0]
  const lead:VectorField=(x,y,z,out)=>{
    const run=Math.max(0,x-3.72)
    const spread=1+run*.058
    upstream(Math.min(x,3.72),y/Math.sqrt(spread),z/spread,out)
    const fade=Math.exp(-run/7.4)
    out[0]=1+(out[0]-1)*fade
    out[1]*=fade;out[2]*=fade
  }
  const field:VectorField=(x,y,z,out)=>{
    const local=x-separation/2
    lead(x+separation/2,y,z+offset/2,a)
    if(local< -4.64){
      out[0]=a[0];out[1]=a[1];out[2]=a[2]
      return
    }
    downstream(local,y,z-offset/2,b)
    const w=Math.max(0,Math.min(1,(local+4.64)/1.32))
    const recovery=Math.exp(-Math.max(0,local+3.18)*.44)
    const v=1+(a[0]-1)*recovery
    out[0]=v*(1+w*(b[0]-1))
    out[1]=a[1]*recovery+w*b[1]*v;out[2]=a[2]*recovery+w*b[2]*v
  }
  let sum=0,square=0
  const map:number[]=[]
  for(let j=0;j<7;j++)for(let i=0;i<21;i++){
    lead(separation-3.08,.09+j*.102,(i-10)*.09+offset,a)
    const u=Math.max(0,a[0])
    map.push(u);sum+=u;square+=u*u
  }
  return {field,map,velocity:sum/map.length,pressure:square/map.length}
}
