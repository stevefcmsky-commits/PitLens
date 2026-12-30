// Regenerate if a car, wing pivot or solver changes. Only the build step
// rasterises the model and solves the fields. No live viewer is needed.
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {chromium} from 'playwright-core'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
mkdirSync('assets/flows',{recursive:true})
const volume=process.argv.includes('--volume')
const scale=process.argv.includes('--coarse') ? .5 : 1
if(volume)mkdirSync('cache/lbm',{recursive:true})
const bundle=await build({
  stdin:{contents:`import {Car} from './src/car'
    import {teams} from './src/teams'
    import {voxelise} from './tools/voxel'
    import {silhouettes} from './tools/silhouettes'
    import {solve} from './src/potential'
    import {encodeFields,decodeFields} from './src/flow-data'
    window.ids=teams.map(t=>t.id)
    window.bake=async id=>{
      const car=await new Car(teams.find(t=>t.id===id)).init()
      if(${volume}){
        const masks=[0,1].map(v=>{
          const data=voxelise(car,v,${scale})
          let s=''
          for(let i=0;i<data.length;i+=0x8000)s+=String.fromCharCode(...data.subarray(i,i+0x8000))
          return btoa(s)
        })
        car.dispose()
        return masks
      }
      const fields=[0,1].map(v=>silhouettes(car,v).map(mask=>solve(mask)))
      car.dispose()
      const bytes=encodeFields(fields)
      const decoded=decodeFields(bytes)
      let error=0
      for(const [slot,f] of fields.flat().entries()){
        const b=decoded.flat()[slot]
        for(let i=0;i<f.velocities.length;i++)error=Math.max(error,Math.abs(f.velocities[i]-b.velocities[i]))
      }
      if(!Number.isFinite(error)||error>.00013)throw Error('Quantisation error '+error)
      let base64=''
      for(let i=0;i<bytes.length;i+=0x8000)base64+=String.fromCharCode(...bytes.subarray(i,i+0x8000))
      return {bytes:btoa(base64),flux:fields.flat().map(f=>f.error)}
    }`,resolveDir:process.cwd()},
  loader:{'.hdr':'binary','.glb':'binary'},bundle:true,write:false,target:'es2022'
})
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge'})
try{
  const p=await browser.newPage()
  await p.route('**/*',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({body:'<!doctype html><title>PitLens</title>',contentType:'text/html'})
    const id=/^\/cars\/([a-z]{3})\.js$/.exec(path)?.[1]
    if(!id)return route.abort()
    const src=readFileSync('assets/cars/'+id+'.glb').toString('base64')
    await route.fulfill({body:'window.pitlensCars["'+id+'"]="'+src+'";',contentType:'text/javascript'})
  })
  await p.goto('https://pitlens.invalid/')
  await p.addScriptTag({content:bundle.outputFiles[0].text})
  const requested=process.argv.slice(2).filter(s=>!s.startsWith('--')),ids=await p.evaluate(()=>window.ids)
  for(const name of requested)if(!ids.includes(name))throw Error('Unknown team '+name)
  for(const id of requested.length?requested:ids){
    const output=await p.evaluate(id=>window.bake(id),id)
    if(volume){
      const [a,b]=output.map((v,i)=>{
        const data=Buffer.from(v,'base64')
        writeFileSync('cache/lbm/'+id+i+(scale===1?'':'-coarse')+'.mask',data)
        return data
      })
      console.log(id,a.reduce((t,v)=>t+v,0),b.reduce((t,v,i)=>t+(v!==a[i]),0),'changed voxels')
      continue
    }
    const {bytes,flux}=output
    const packed=gzipSync(Buffer.from(bytes,'base64'),{level:9})
    writeFileSync('assets/flows/'+id+'.gz',packed)
    console.log(id,'bytes:',packed.length,'max flux spread:',(Math.max(...flux)*100).toFixed(3)+'%')
  }
}finally{await browser.close()}
