// Average 2x2x2 lattice cells for delivery. The two RGBA volumes contain
// signed velocity / inlet speed and the fluid fraction (not a pressure).
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const folder='cache/lbm/'
mkdirSync('assets/volumes',{recursive:true})
function pack(name){
  const data=readFileSync(folder+name+'.raw'),n=data.readUInt32LE()
  const values=new Float32Array(data.buffer,data.byteOffset+4,(data.length-4)/4)
  const coarse=name.endsWith('coarse'),factor=coarse?1:2
  const nx=128*factor,ny=36*factor,nz=28*factor
  if(values.length!==nx*ny*nz*4||n!==(coarse?280:560))throw Error('Unexpected input '+name)
  const out=Buffer.alloc(128*36*28*4)
  const mass=new Float64Array(nx),wake=[]
  let max=0,reverse=0
  for(let z=0;z<nz;z+=factor)for(let y=0;y<ny;y+=factor)for(let x=0;x<nx;x+=factor){
    const off=((z/factor*36+y/factor)*128+x/factor)*4
    let u=0,v=0,w=0,count=0
    for(let k=z;k<z+factor;k++)for(let j=y;j<y+factor;j++)for(let i=x;i<x+factor;i++){
      const p=((k*ny+j)*nx+i)*4,rho=values[p+3]/n
      if(!rho)continue
      const vx=values[p]/(.036*n),vy=values[p+1]/(.036*n),vz=values[p+2]/(.036*n)
      mass[i]+=rho*vx/(ny*nz)
      if(i===Math.floor(8.46*factor/.08)&&j<15*factor&&k<12*factor)wake.push(vx)
      max=Math.max(max,Math.hypot(vx,vy,vz))
      if(vx<-.03&&i>94*factor)reverse++
      u+=vx;v+=vy;w+=vz;count++
    }
    for(const [j,c] of [u,v,w].entries())out[off+j]=128+Math.round(c*80/Math.max(count,1))
    out[off+3]=Math.round(count*255/factor**3)
  }
  const flux=(Math.max(...mass)-Math.min(...mass))/mass[0]
  if(!(flux<.02&&max<1.59&&reverse>10))throw Error(JSON.stringify({name,flux,max,reverse}))
  console.log(name,'flux spread %',+(flux*100).toFixed(3),'peak',+max.toFixed(3),'mean wake u/U',+(wake.reduce((t,u)=>t+u,0)/wake.length).toFixed(4))
  return out
}
for(const id of process.argv.length>2?process.argv.slice(2):readdirSync('assets/flows').map(f=>f.slice(0,3))){
  const a=pack(id+'0'),b=pack(id+'1')
  if(a.equals(b))throw Error('Identical poses '+id)
  // Delta coding keeps the second pose cheap. Decode only on car change.
  for(let i=0;i<b.length;i++)b[i]-=a[i]
  const encoded=gzipSync(Buffer.concat([Buffer.from('PLV1'),a,b]),{level:9})
  writeFileSync('assets/volumes/'+id+'.gz',encoded)
  console.log(id,encoded.length)
}
if(process.argv.includes('fer')){pack('fer0-coarse');pack('fer1-coarse')}
