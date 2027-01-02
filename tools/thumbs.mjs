// Render the current show cars with the same lighting used in the viewer.
// Requires pnpm build once so the lazy model scripts are present.
import {build} from 'esbuild'
import {writeFileSync,unlinkSync,readFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {chromium} from 'playwright-core'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
// Pass team ids to replace only those thumbnails (e.g. node tools/thumbs.mjs alp).
const requested=[...new Set(process.argv.slice(2))]
const html=resolve('dist/__thumbnails-'+process.pid+'.html')
const compiled=await build({
  stdin:{contents:`import {Studio} from './src/studio'
    import {teams} from './src/teams'
    window.renderCars=async function(){
      const ids=${JSON.stringify(requested)},chosen=ids.length?teams.filter(t=>ids.includes(t.id)):teams
      if(ids.length&&chosen.length!==ids.length)throw Error('Unknown requested team')
      const s=new Studio(document.querySelector('canvas'),chosen[0])
      await s.init(()=>{})
      const result={}
      for(const team of chosen){
        await s.changeCar(team)
        s.draw()
        result[team.id]=s.thumbnail()
      }
      return result
    }`,resolveDir:process.cwd()},
  bundle:true,write:false,loader:{'.hdr':'binary','.glb':'binary'},target:'es2022'
})
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge'})
try{
  const page=await browser.newPage()
  const js=compiled.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  writeFileSync(html,`<!doctype html><canvas style="width:506px;height:133px"></canvas><script>${js}</script>`)
  await page.goto(pathToFileURL(html).href)
  const thumbs=await page.evaluate(()=>window.renderCars())
  if(Object.keys(thumbs).length!==(requested.length||11)||!Object.values(thumbs).every(value=>value.startsWith('data:image/webp;base64,')&&value.length>6000)){
    throw Error('Missing car thumbnails')
  }
  const merged=requested.length?{...JSON.parse(readFileSync('data/thumbs.json','utf8')),...thumbs}:thumbs
  writeFileSync('data/thumbs.json',JSON.stringify(merged)+'\n')
  console.log('Updated',Object.keys(thumbs).join(' '))
}finally{await browser.close();unlinkSync(html)}
