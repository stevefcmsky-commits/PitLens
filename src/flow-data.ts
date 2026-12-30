import {nx,ny,left,step,type Field} from './potential.ts'
export type Solutions=[Field[],Field[]]

// Each team has two wing end states × three section bands. Quantise velocity
// ratios to 1/4096, and streamline heights to 0.1 mm in model coordinates.
// 65535 is reserved for solid cells. Shape, grid and scale are versioned.
const count=16,solidValue=65535
const fieldSize=2+nx*ny+count*(nx-1)*2
const header=[0x504c,1,nx,ny,count,6]
const size=header.length+6*fieldSize
export const fieldBytes=2*size
export function encodeFields(pair:Solutions){
  const out=new Uint16Array(size)
  out.set(header)
  let n=header.length
  const q=(v:number)=>Math.min(solidValue-1,Math.round(v*4096))
  for(const section of pair.flat()){
    out[n++]=Math.min(65535,Math.round(section.error*1e6))
    out[n++]=Math.min(65535,Math.round(section.residual*1e7))
    for(let i=0;i<nx*ny;i++)out[n++]=section.solid[i]?solidValue:q(section.velocities[i])
    for(const line of section.paths)for(const [,y,v] of line){
      out[n++]=Math.round(y*10000)
      out[n++]=q(v)
    }
  }
  if(n!==size)throw Error('Unexpected field length')
  return new Uint8Array(out.buffer)
}
export function decodeFields(data:Uint8Array):Solutions{
  const raw=new Uint16Array(data.buffer,data.byteOffset,data.byteLength/2)
  if(raw.length!==size||header.some((v,i)=>raw[i]!==v))throw Error('Invalid flow data')
  let n=header.length
  function band():Field{
    const error=raw[n++]/1e6,residual=raw[n++]/1e7
    const velocities=new Float32Array(nx*ny),solid=new Uint8Array(nx*ny)
    for(let i=0;i<nx*ny;i++){
      const code=raw[n++]
      if(code===solidValue)solid[i]=1
      else velocities[i]=code/4096
    }
    const paths=Array.from({length:count},()=>Array.from({length:nx-1},(_,x)=>[
      left+(x+1)*step,raw[n++]/10000,raw[n++]/4096
    ]))
    return {velocities,paths,solid,error,residual}
  }
  return [[band(),band(),band()],[band(),band(),band()]]
}
