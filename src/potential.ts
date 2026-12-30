// Unit-speed potential flow on a square grid. Fixed potential at either
// end, with zero normal flux at the tunnel walls and all solid neighbours.
export const nx=300,ny=120,step=.03,left=-4.8
export const dynamicPressure=(kmh:number)=>.5*1.225*(kmh/3.6)**2
// Sample inside the rear endplates. A full-width sidepod projection
// collapses the solid endplate onto the slot between the moving elements.
export const bands=[[0,.2],[.30,.42],[.595,1.02]] as const

export function solve(solid:Uint8Array){
  const n=nx*ny,phi=new Float64Array(n),mask=new Uint8Array(n),inv=new Float64Array(n)
  for(let i=0;i<n;i++){
    const x=i%nx
    phi[i]=x
    if(solid[i]||x===0||x===nx-1)continue
    let count=0
    if(!solid[i-1]){mask[i]|=1;count++}
    if(!solid[i+1]){mask[i]|=2;count++}
    if(i>=nx&&!solid[i-nx]){mask[i]|=4;count++}
    if(i<n-nx&&!solid[i+nx]){mask[i]|=8;count++}
    if(count)inv[i]=1/count
  }
  let residual=0
  for(let sweep=0;sweep<28000;sweep++){
    residual=0
    for(let i=0;i<n;i++){
      const b=mask[i]
      if(!b)continue
      const sum=(b&1?phi[i-1]:0)+(b&2?phi[i+1]:0)+(b&4?phi[i-nx]:0)+(b&8?phi[i+nx]:0)
      const delta=sum*inv[i]-phi[i]
      residual=Math.max(residual,Math.abs(delta));phi[i]+=1.945*delta
    }
    if(residual<.0000003)break
  }
  const velocities=new Float32Array(n),stream=new Float32Array(n),flux=new Float32Array(nx-1)
  for(let x=0;x<nx-1;x++){
    let value=0
    for(let y=0;y<ny;y++){
      const i=x+y*nx
      if(!solid[i]&&!solid[i+1])value+=phi[i+1]-phi[i]
      stream[i]=value
    }
    flux[x]=value
  }
  const factor=ny/flux[0]
  for(let i=0;i<n;i++){
    if(solid[i])continue
    const b=mask[i]
    const u=(b&2?phi[i+1]-phi[i]:0)+(b&1?phi[i]-phi[i-1]:0)
    const v=(b&8?phi[i+nx]-phi[i]:0)+(b&4?phi[i]-phi[i-nx]:0)
    velocities[i]=i%nx===0||i%nx===nx-1?1:Math.hypot(u,v)*.5*factor
  }
  // A mass-flux contour is a streamline. Interpolate between adjacent faces.
  const paths=[]
  for(const height of [.019,.047,.09,.15,.23,.325,.445,.585,.745,.92,1.115,1.34,1.585,1.84,2.135,2.43]){
    const points=[]
    for(let x=0;x<nx-1;x++){
      const target=height/step*flux[x]/ny
      let y=0
      while(y<ny-1&&stream[x+y*nx]<target)y++
      const i=x+y*nx,prev=y?stream[i-nx]:0
      const f=(target-prev)/Math.max(1e-7,stream[i]-prev)
      points.push([left+(x+1)*step,(y+f)*step,velocities[i]])
    }
    paths.push(points)
  }
  const error=(Math.max(...flux)-Math.min(...flux))/flux[0]
  return {paths,velocities,solid,residual,error}
}
export type Field=ReturnType<typeof solve>
