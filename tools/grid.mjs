// Bake small, textured race-distance copies from the eleven credited cars.
import {NodeIO,Document,Logger,getBounds} from '@gltf-transform/core'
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
  const origins=new Map(doc.getRoot().listScenes()[0].listChildren().filter(n=>/^(front|rear)-wheels_[LR]$/.test(n.getName())).map(n=>[n.getName(),getBounds(n)]))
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
  const staticBody=doc.createNode('body')
  const wheels=src.listChildren().filter(n=>/^(front|rear)-wheels_[LR]$/.test(n.getName()))
  if(wheels.length!==4)throw Error(f+' requires four individually named wheel meshes')
  for(const n of src.listChildren())if(!wheels.includes(n))staticBody.addChild(n)
  src.addChild(staticBody)
  // A grid car has one low-poly body and four true wheel-centre pivots. Keep
  // each tyre/rim under its own spin node; never join the four axles together.
  for(const n of wheels){
    const name=n.getName(),{min,max}=origins.get(name)
    const center=min.map((v,i)=>(v+max[i])/2),radius=(max[1]-min[1])/2
    const index=(name.startsWith('front')?0:2)+(name.endsWith('_L')?0:1)
    const pivot=doc.createNode(name).setTranslation(center).setExtras({radius,wheelIndex:index})
    const spin=doc.createNode('axle-spin')
    n.setName('wheel-shell').setTranslation(n.getTranslation().map((v,i)=>v-center[i]))
    spin.addChild(n);pivot.addChild(spin);src.addChild(pivot)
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
