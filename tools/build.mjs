import {gzipSync,gunzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync,copyFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
mkdirSync('dist/cars',{recursive:true})
mkdirSync('dist/intro',{recursive:true})
for(const file of ['assembly.m4a','pitlens-opening.mp4'])
 copyFileSync('assets/intro/'+file,'dist/intro/'+file)
for(const id of ['ferrari','mercedes','red-bull-ford','honda','audi'])
 copyFileSync('assets/intro/assembly-'+id+'.m4a','dist/intro/assembly-'+id+'.m4a')
for(const file of readdirSync('assets/cars')){
 const id=file.split('.')[0]
 const target='dist/cars/'+id+'.js'
 const field='assets/flows/'+id+'.gz'
 const volume='assets/volumes/'+id+'.gz'
 if(existsSync(target)&&statSync(target).mtimeMs>Math.max(statSync('assets/cars/'+file).mtimeMs,statSync(field).mtimeMs,statSync(volume).mtimeMs,statSync('tools/build.mjs').mtimeMs))continue
 const model=readFileSync('assets/cars/'+file).toString('base64')
 const flow=gzipSync(Buffer.concat([gunzipSync(readFileSync(field)),gunzipSync(readFileSync(volume))]),{level:9}).toString('base64')
 writeFileSync(target,`window.pitlensCars["${id}"]="${model}.${flow}";`)
}
const read=path=>readFileSync(path,'utf8')
const licenses=['peerjs','three','lucide','@fontsource/barlow','@fontsource/barlow-condensed','@fontsource/ibm-plex-mono','@fontsource/orbitron']
    .map(name=>name+'\n'+read('node_modules/'+name+'/LICENSE')).join('\n\n')+
    '\n\nqrcode\n'+read('node_modules/qrcode/license')+
    '\n\nfflate 0.8.2\n'+read('src/fflate-LICENSE.txt')+
    '\n\nMeshoptimizer decoder, Copyright (c) 2016-2024 Arseny Kapoulkine. MIT, same terms as Three.js.'+
    '\n\n'+read('assets/irb4600-LICENSE.txt')+'\n\n'+read('assets/race-asphalt-LICENSE.txt')+'\n\n'+read('assets/scenery-LICENSE.txt')+
    ['tomorrow','spacegrotesk','notosanssc'].map(name=>'\n\n'+read('assets/type/'+name+'-OFL.txt')).join('')
async function bundle(entry,define={}){
 const r=await build({entryPoints:[entry],bundle:true,write:false,minify:true,legalComments:'inline',target:'es2022',define,
   loader:{'.wav':'binary','.hdr':'binary','.glb':'binary','.woff2':'dataurl','.webp':'dataurl','.txt':'text'}})
 return r.outputFiles[0].text
}
const js=await bundle('src/main.ts',{__LICENSES__:JSON.stringify(licenses)})
const css=await bundle('src/main.css')
mkdirSync('dist',{recursive:true})
const html=read('src/index.html').replace('/*STYLE*/',()=>css).replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script'))
writeFileSync('dist/index.html',html)
console.log('Built', (Buffer.byteLength(html)/1048576).toFixed(2),'MiB')

const remoteJS=await bundle('src/controller.ts')
const remoteCSS=await bundle('src/controller.css')
const license=['peerjs','@fontsource/barlow','@fontsource/barlow-condensed','@fontsource/ibm-plex-mono','@fontsource/orbitron']
  .map(name=>read('node_modules/'+name+'/LICENSE')).join('\n')
const remote=read('src/index.html').split('<style>')[0].replace(/<meta (name="description"|property=).*\n/g,'')+
  '<style>'+remoteCSS+'</style></head><body><script>'+remoteJS.replace(/<\/script/gi,'<\\/script')+
  '</script><!--'+license.replaceAll('--','—')+'--></body></html>'
writeFileSync('dist/remote.html',remote)
console.log('Controller',Math.round(Buffer.byteLength(remote)/1024),'KiB')
