// Bake small, textured race-distance copies from the eleven credited cars.
import {NodeIO,Document,Logger} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dedup,prune,meshopt,weld,simplify,mergeDocuments,dequantize,join,unpartition} from '@gltf-transform/functions'
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer'
import {readdirSync} from 'node:fs'
import sharp from 'sharp'
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
const out=new Document(),scene=out.createScene('field')
const log=new Logger(Logger.Verbosity.ERROR)
out.setLogger(log)
for(const f of readdirSync('assets/cars').filter(n=>n.endsWith('.glb'))){
  const doc=await io.read('assets/cars/'+f)
  doc.setLogger(log)
  const group=out.createNode(f.slice(0,3))
  scene.addChild(group)
  for(const m of doc.getRoot().listMaterials()){
    m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null)
  }
  for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives())p.setAttribute('TANGENT',null)
  await doc.transform(dequantize(),prune(),dedup(),weld(),simplify({simplifier:MeshoptSimplifier,ratio:.029,error:.055}),prune())
  for(const t of doc.getRoot().listTextures()){
    t.setImage(await sharp(t.getImage()).resize({width:256,height:256,fit:'inside',withoutEnlargement:true}).webp({quality:76}).toBuffer()).setMimeType('image/webp')
  }
  const src=doc.getRoot().listScenes()[0]
  for(const name of ['body','wheels']){
    const nodes=src.listChildren().filter(n=>/wheels/.test(n.getName())===(name==='wheels'))
    if(!nodes.length)continue
    const holder=doc.createNode(name)
    src.addChild(holder)
    for(const n of nodes)holder.addChild(n)
  }
  await doc.transform(join({keepNamed:false}),prune())
  const map=mergeDocuments(out,doc)
  const copy=map.get(src)
  for(const n of copy.listChildren())group.addChild(n)
  copy.dispose()
  console.log(f,doc.getRoot().listMeshes().reduce((a,m)=>a+m.listPrimitives().reduce((n,p)=>n+(p.getIndices()?.getCount()??0)/3,0),0))
}
await out.transform(unpartition(),dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'high',quantizationVolume:'mesh',quantizePosition:12}))
await io.write('assets/field.glb',out)
