import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const path='cache/field-numbers';mkdirSync(path,{recursive:true})
const script=await build({stdin:{resolveDir:process.cwd(),contents:`
 import * as T from 'three'
 import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
 import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
 import raw from './assets/field.glb'
 import {gridModel} from './src/grid-visual.ts'
 import {seasonNumbers,teams} from './src/teams.ts'
 const chars=(root)=>{let all=[];root.traverse(node=>{
 if(node.isMesh)for(const mat of Array.isArray(node.material)?node.material:[node.material])
 all.push(mat)
 });return all}
 const isNumber=(m)=>m.map&&/number|^paint-atlas$|^a526_nose_paint$/i.test(m.name)
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(1400,560);renderer.setClearColor(0x242933);renderer.setScissorTest(true)
 renderer.outputColorSpace=T.SRGBColorSpace;document.body.append(renderer.domElement)
 const field=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer,'')).scene
 function draw(root,x,angle){
   const scene=new T.Scene();scene.add(root,new T.HemisphereLight(0xf9f8ef,0x8195ae,2.15))
   const light=new T.DirectionalLight(0xfff6dc,2.5);light.position.set(-4,7,4);scene.add(light)
   const camera=new T.PerspectiveCamera(angle==='top'?34:32,700/560,.05,60)
   camera.position.set(...(angle==='top'?[-3.5,6.8,4]:[-4,2.4,5.9]));camera.lookAt(-.08,.35,0)
   renderer.setViewport(x,0,700,560);renderer.setScissor(x,0,700,560);renderer.render(scene,camera)
   root.removeFromParent()
 }
 window.preview=(id,angle='side')=>{
   const team=teams.find(t=>t.id===id),base=field.getObjectByName(id),number=seasonNumbers[id][1]
   const left=base.clone(true),right=base.clone(true),before=chars(base)
   const baseModel=gridModel(left,id,team.no),alt=gridModel(right,id,number)
   const a=chars(left),b=chars(right),old=a.filter(isNumber),changed=b.filter(isNumber)
   if(old.length!==changed.length||!old.length)throw Error('missing number materials')
   if(old.some((m,i)=>m===changed[i]||m.map===changed[i].map||!changed[i].map.isCanvasTexture))throw Error('number clone not isolated')
   const source=chars(base)
   if(before.some((m,i)=>source[i]!==m||source[i].map!==m.map))throw Error('shared template mutated')
   if(a.filter(m=>!isNumber(m)).some((m,i)=>b.filter(n=>!isNumber(n))[i]!==m)&&a.length===b.length){
     // Racer body/helmet materials are intentionally independent; the underlying
     // field parts preceding that model must remain unchanged.
     const aa=a.slice(0,before.length),bb=b.slice(0,before.length)
     if(aa.some((m,i)=>!isNumber(m)&&m!==bb[i]))throw Error('non-number field material replaced')
   }
   const variant=changed[0].map.image,original=old[0].map.image
   let atlasDiff=null
   if(['alp','wil','haa'].includes(id)){
     const c=document.createElement('canvas');c.width=variant.width;c.height=variant.height;
     const g=c.getContext('2d');g.drawImage(original,0,0,c.width,c.height)
     const x=g.getImageData(0,0,c.width,c.height).data,y=variant.getContext('2d').getImageData(0,0,c.width,c.height).data
     let count=0;for(let i=0;i<x.length;i+=4)if(x[i]!==y[i]||x[i+1]!==y[i+1]||x[i+2]!==y[i+2]||x[i+3]!==y[i+3])count++
     atlasDiff=count/(x.length/4);if(atlasDiff<=.0001||atlasDiff>.02)throw Error('atlas patch area '+atlasDiff)
   }
   draw(left,0,angle);draw(right,700,angle)
   const originalMaps=changed.map(m=>m.map)
   alt.racer.dispose();baseModel.racer.dispose()
   const restored=chars(right).filter(isNumber)
   if(restored.some((m,i)=>m!==old[i]))throw Error('original material not restored')
   return {id,base:team.no,number,materials:old.length,size:[variant.width,variant.height],atlasDiff}
 }
 document.body.dataset.ready='1'
 `},bundle:true,write:false,format:'esm',target:'es2022',loader:{'.glb':'binary'}}).catch(e=>{throw e})
writeFileSync(path+'/preview.html','<!doctype html><body style="margin:0;background:#242933"><script type="module">'+script.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></body>')
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const p=await browser.newPage({viewport:{width:1400,height:560}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(path+'/preview.html').href,{waitUntil:'domcontentloaded',timeout:90000})
 await p.waitForSelector('body[data-ready="1"]',{timeout:90000})
 for(const id of ['fer','mcl','mer','rbr','amr','wil','alp','haa','vca','aud','cad']){
   const summary=await p.evaluate(id=>window.preview(id),id);console.log(JSON.stringify(summary))
   assert.notEqual(summary.base,summary.number);assert.ok(summary.materials>0)
   await p.screenshot({path:path+'/'+id+'-side.png'})
   await p.evaluate(id=>window.preview(id,'top'),id)
   await p.screenshot({path:path+'/'+id+'-top.png'})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}


