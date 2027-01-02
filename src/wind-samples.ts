import {fieldSampler,type Point} from './field-sample.ts'
import {width,height,depth,type Grid} from './grid.ts'

// Delivered data: signed velocity / inlet velocity, and fluid fraction.
// Centre coordinates (m) match the WebGL texture in transport.ts.
export const spacing=.08
export const stationX=(i:number)=>-4.96+(i+.5)*spacing
export const sampleY=(j:number)=>(j+.5)*spacing
export const sampleZ=(k:number)=>(k+.5)*spacing
export const defaultStation=105
export const fluidCutoff=.875
export const ratioMin=-.5,ratioMax=1.5
const offset=(i:number,j:number,k:number)=>((k*height+j)*width+i)*4

export function cell(raw:Uint8Array,i:number,j:number,k:number){
  const p=offset(i,j,k)
  return {u:(raw[p]-128)/80,fluid:raw[p+3]/255}
}
export function blendedCell(grid:Grid,i:number,j:number,k:number,blend:number){
  const a=cell(grid[0],i,j,k),b=cell(grid[1],i,j,k)
  return {u:a.u+(b.u-a.u)*blend,fluid:a.fluid+(b.fluid-a.fluid)*blend}
}
const fluidValue=(s:{u:number,fluid:number})=>s.fluid>=fluidCutoff?s.u:null
export function probeProfile(grid:Grid,i:number,k:number,blend:number){
  return Array.from({length:height},(_,j)=>{
    const a=cell(grid[0],i,j,k),b=cell(grid[1],i,j,k),c=blendedCell(grid,i,j,k,blend)
    return {y:sampleY(j),corner:fluidValue(a),straight:fluidValue(b),current:fluidValue(c),fluid:c.fluid}
  })
}
// The signed axial component distinguishes a velocity deficit from actual
// reverse flow. Do not infer pressure or force from this scalar.
const colors:[number,number,number,number][]=[
  [-.5,224,91,155], [0,46,70,151], [.5,44,125,194], [1,50,205,201], [1.5,242,188,57]
]
export function axialColor(u:number):[number,number,number]{
  u=Math.max(ratioMin,Math.min(ratioMax,u))
  const i=colors.findIndex(p=>p[0]>=u)
  const a=colors[Math.max(0,i-1)],b=colors[Math.max(0,i)]
  const f=a===b?0:(u-a[0])/(b[0]-a[0])
  return [1,2,3].map(k=>Math.round(a[k]+(b[k]-a[k])*f)) as [number,number,number]
}
// Rows are in solver order, increasing y. A masked cell is transparent:
// the packed volume has too little fluid to make a trustworthy sample.
export function axialSection(grid:Grid,i:number,blend:number){
  const rgba=new Uint8Array(depth*2*height*4)
  for(let j=0;j<height;j++)for(let z=0;z<2*depth;z++){
    const k=z<depth?depth-1-z:z-depth
    const s=blendedCell(grid,i,j,k,blend)
    const p=(j*depth*2+z)*4
    if(s.fluid<fluidCutoff)continue
    rgba.set([...axialColor(s.u),255],p)
  }
  return rgba
}
// Approximate dimensionless volumetric flux across a delivered plane, with
// fluid fraction weighting. Density is not stored, so NOT mass flux. Mirror
// symmetry cancels in the normalised result.
export function fluxProfile(raw:Uint8Array){
  const values=new Float64Array(width)
  for(let k=0;k<depth;k++)for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const p=offset(i,j,k)
    values[i]+=(raw[p]-128)/80*(raw[p+3]/255)
  }
  for(let i=0;i<width;i++)values[i]/=height*depth
  const inlet=values[0]
  const min=Math.min(...values),max=Math.max(...values)
  return {values,inlet,min,max,spread:inlet>0?100*(max-min)/inlet:NaN}
}
export type ProbeSample=ReturnType<typeof probeProfile>[number]
export function probeCSV(grid:Grid,i:number,k:number,blend:number,inletMS:number){
  const f=(v:number|null,digits=5)=>v===null?'':v.toFixed(digits)
  return [
    'station_x_m,probe_z_m,height_y_m,inlet_m_s,straight_fraction,corner_ux_over_U,straight_ux_over_U,current_ux_over_U,current_ux_m_s,current_fluid_fraction',
    ...probeProfile(grid,i,k,blend).map(s=>[
      f(stationX(i),2),f(sampleZ(k),2),f(s.y,2),f(inletMS,4),f(blend,4),
      f(s.corner),f(s.straight),f(s.current),f(s.current===null?null:s.current*inletMS,4),f(s.fluid)
    ].join(','))
  ].join('\n')
}
// Integrate dx/dtau = u/U in three dimensions. Nearest cell fluid fraction
// is used as a conservative mask at start, midpoint and end of every step.
// Terminate before crossing a voxelised surface rather than drawing through it.
const inBounds=(x:number,y:number,z:number)=>x>=-4.96&&x<5.28&&y>=.001&&y<2.88&&Math.abs(z)<2.24
export function traceWind(raw:Uint8Array,start:Point,field=fieldSampler(raw)){
  const points:Point[]=[]
  let [x,y,z]=start
  const v:Point=[0,0,0]
  const fluid=(x:number,y:number,z:number)=>inBounds(x,y,z)&&raw[offset(
    Math.min(width-1,Math.floor((x+4.96)/spacing)),
    Math.min(height-1,Math.floor(y/spacing)),
    Math.min(depth-1,Math.floor(Math.abs(z)/spacing)))+3]/255>=fluidCutoff
  const step=.045
  for(let n=0;n<460;n++){
    if(!fluid(x,y,z))break
    points.push([x,y,z])
    field(x,y,z,v)
    const mx=x+.5*step*v[0],my=y+.5*step*v[1],mz=z+.5*step*v[2]
    if(!fluid(mx,my,mz))break
    field(mx,my,mz,v)
    if(Math.hypot(...v)<.03)break
    x+=step*v[0];y+=step*v[1];z+=step*v[2]
    if(x>4.95)break
  }
  return points
}