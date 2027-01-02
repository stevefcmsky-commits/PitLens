import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpackGrid,width,height,depth,type Grid} from '../src/grid.ts'
import {cell,blendedCell,stationX,sampleY,sampleZ,probeProfile,axialSection,fluxProfile,probeCSV,axialColor,traceWind} from '../src/wind-samples.ts'
import {flowGuide,streamlineExtent} from '../src/wind-lines.ts'

const synthetic=(encoded:number,fluid=255)=>{
  const raw=new Uint8Array(width*height*depth*4)
  for(let i=0;i<raw.length;i+=4)raw.set([encoded,128,128,fluid],i)
  return raw
}
test('wind probe samples exact solver centres, signed ratios, and excludes mixed solid cells',()=>{
  const a=synthetic(208),b=synthetic(88)
  const grid:Grid=[a,b]
  assert.ok(Math.abs(stationX(0)+4.92)<1e-12)
  assert.ok(Math.abs(stationX(127)-5.24)<1e-12)
  assert.equal(sampleY(0),.04)
  assert.equal(sampleZ(0),.04)
  assert.equal(cell(a,0,0,0).u,1)
  assert.equal(cell(b,0,0,0).u,-.5)
  assert.ok(Math.abs(blendedCell(grid,42,12,5,.4).u-.4)<1e-12)
  const index=(5*height*width+12*width+42)*4
  a[index+3]=0;b[index+3]=0
  const samples=probeProfile(grid,42,5,.4)
  assert.equal(samples[12].current,null)
  assert.equal(samples[12].corner,null)
  assert.equal(samples[12].straight,null)
  assert.ok(Math.abs(samples[11].current!-.4)<1e-12)
  const section=axialSection(grid,42,.4),stride=depth*2*4
  const p=(12*depth*2+depth+5)*4
  assert.equal(section[p+3],0)
  assert.equal(section[12*stride+(depth-1-5)*4+3],0)
  assert.deepEqual(Array.from(section.subarray(p+4,p+8)),[...axialColor(.4),255])
  const csv=probeCSV(grid,42,5,.4,60).split('\n')
  assert.equal(csv.length,height+1)
  assert.match(csv[0],/current_ux_m_s/)
  assert.equal(csv[13].split(',')[8],'')
  assert.equal(csv[12].split(',')[8],'24.0000')
})
test('occupancy-weighted volumetric checks use endpoint data and preserve dimensions',()=>{
  const raw=synthetic(208)
  const uniform=fluxProfile(raw)
  assert.equal(uniform.inlet,1)
  assert.equal(uniform.spread,0)
  for(let k=0;k<depth;k++)for(let j=0;j<height;j++)raw[((k*height+j)*width+6)*4+3]=128
  const flux=fluxProfile(raw)
  assert.ok(Math.abs(flux.values[6]-128/255)<1e-12)
  assert.ok(Math.abs(flux.spread-100*(1-128/255))<1e-10)
})
test('all 22 delivered LBM endpoints provide real profiles and finite volume flux checks',()=>{
  const ids=readdirSync('assets/volumes').filter(f=>f.endsWith('.gz'))
  assert.equal(ids.length,11)
  const spreads:number[]=[]
  for(const id of ids){
    const pair=unpackGrid(gunzipSync(readFileSync('assets/volumes/'+id)))
    for(const raw of pair){
      const f=fluxProfile(raw)
      assert.ok(f.spread>.4&&f.spread<1,id+': '+f.spread)
      assert.equal(f.values.length,width)
      assert.ok(Math.abs(f.inlet-1)<1e-9)
      spreads.push(f.spread)
    }
    const profile=probeProfile(pair,105,0,.5)
    assert.ok(profile.some(s=>s.current!==null&&Math.abs(s.current-1)>.02),id)
    const geometry=probeProfile(pair,48,0,0)
    assert.ok(geometry.some(s=>s.current===null),id+' masked solid')
    assert.ok(axialSection(pair,105,.5).some(v=>v>0))
  }
  assert.equal(spreads.length,22)
  console.log('Delivered 3D approximate volume-flux spread %:',Math.min(...spreads).toFixed(3),'to',Math.max(...spreads).toFixed(3))
})
test('3D streamline integration stops before a voxelised solid and follows the delivered flow',()=>{
  const raw=synthetic(208)
  const path=traceWind(raw,[-4,.3,.2])
  assert.ok(path.length>120)
  assert.ok(path.every((p,i)=>Math.abs(p[1]-.3)<1e-10&&Math.abs(p[2]-.2)<1e-10&&(!i||p[0]>path[i-1][0])))
  for(let k=0;k<depth;k++)for(let j=0;j<height;j++)raw[((k*height+j)*width+48)*4+3]=0
  const blocked=traceWind(raw,[-4,.3,.2])
  assert.ok(blocked.length>10&&blocked.length<path.length)
  assert.ok(blocked.at(-1)![0]<-4.96+48*.08)
  const [field]=unpackGrid(gunzipSync(readFileSync('assets/volumes/fer.gz')))
  const real=traceWind(field,[-4.72,.64,.42])
  assert.ok(real.length>45)
  assert.ok(real.some(p=>Math.abs(p[1]-.64)>.03||Math.abs(p[2]-.42)>.03))
})
test('view-corridor direction guides never continue blocked, stalled or reversed flow',()=>{
  const raw=synthetic(208)
  const through=traceWind(raw,[-4.72,.3,.2])
  const guides=flowGuide(through)
  assert.deepEqual(guides.inlet,[-streamlineExtent,.3,.2])
  assert.deepEqual(guides.outlet,[streamlineExtent,.3,.2])
  for(let k=0;k<depth;k++)for(let j=0;j<height;j++)raw[((k*height+j)*width+48)*4+3]=0
  const blocked=traceWind(raw,[-4.72,.3,.2])
  assert.ok(flowGuide(blocked).inlet)
  assert.equal(flowGuide(blocked).outlet,undefined)
  assert.equal(flowGuide([[-4.72,.3,.2],[-4.8,.3,.2]]).inlet,undefined)
})