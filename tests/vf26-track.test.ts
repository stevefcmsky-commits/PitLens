import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import type {Node} from '@gltf-transform/core'
type Point=[number,number,number]
function points(n:Node){
 const m=n.getWorldMatrix()
 return n.getMesh()!.listPrimitives().flatMap(p=>{
  const pos=p.getAttribute('POSITION')!
  return Array.from({length:pos.getCount()},(_,i)=>{
   const [x,y,z]=pos.getElement(i,[0,0,0])
   return [0,1,2].map(j=>m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12]) as Point
  })
 })
}
test('VF-26 photographed early-track body retains model-specific wing slots and mounting geometry',async()=>{
 await MeshoptDecoder.ready
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
 const nodes=(await io.readBinary(readFileSync(new URL('../assets/cars/haa.glb',import.meta.url)))).getRoot().listNodes()
 const get=(key:string)=>nodes.find(n=>n.getName()===key)!
 const nose=points(get('nose')),fixed=points(get('front-wing')),flaps=points(get('front-wing_F'))
 const peak=(p:Point[],axis:number)=>Math.max(...p.map(a=>Math.abs(a[axis])))
 // Compare with the wheel-centred track photographs, not proprietary CAD.
 const tip=nose.filter(([x])=>x>-2.725&&x< -2.62)
 assert.ok(peak(tip,2)>.098&&peak(tip,2)<.13,'rounded nose tip width')
 const rear=nose.filter(([x])=>x>-1.76&&x< -1.6)
 assert.ok(peak(rear,2)>peak(tip,2)*1.35,'nose tapers toward the tip')
 assert.ok(peak(fixed,2)>.68&&peak(fixed,2)<.70,'continuous fixed span')
 assert.ok(peak(flaps,2)>.66&&peak(flaps,2)<.679,'moving flap span')
 assert.ok(flaps.every(p=>Math.abs(p[2])>.121),'moving elements do not cross central nose')
 assert.ok(fixed.some(([x,y,z])=>x>-2.69&&x< -2.55&&y>.19&&Math.abs(z)>.075&&Math.abs(z)<.105),'twin mounting pylons reach the nose skin')
 for(const side of ['L','R']){
  const plate=points(get('front-plates_'+side))
  assert.ok(peak(plate,2)>.85&&peak(plate,2)<.88,'curved outwash foot and endplate')
  assert.ok(plate.some(([,,z])=>Math.abs(z)>.81),'outboard diveplane')
  const inboard=plate.filter(([x,y,z])=>x< -2.21&&y>.24&&Math.abs(z)<.70)
  assert.ok(inboard.length>200,'shaped sealed upper endplate')
 }
 const cheek=get('nose').getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='haa_nose_cheek_paint')!
 assert.ok(cheek.getMaterial()?.getBaseColorTexture(),'dedicated track flank texture')
 const uv=cheek.getAttribute('TEXCOORD_0')!,ix=cheek.getIndices()
 for(let i=0;i<(ix?.getCount()??uv.getCount());i+=3){
  const vs=[0,1,2].map(j=>uv.getElement(ix?ix.getScalar(i+j):i+j,[0,0])[1])
  assert.ok(Math.max(...vs)-Math.min(...vs)<.15,'flank material never bridges mirrored atlas strips')
 }
 const front=getBounds(get('front-wheels_L')),back=getBounds(get('rear-wheels_L'))
 assert.ok(Math.abs((back.min[0]+back.max[0]-front.min[0]-front.max[0])/2-3.39)<.001,'existing wheel and internal attachment frame')
 const names=nodes.map(n=>n.getName())
 for(const key of ['nose','chassis','sidepods_L','sidepods_R','engine-cover','halo','front-wing','front-wing_F','front-suspension_L','front-suspension_R','rear-wing','rear-wing_F','floor','cockpit','rain-light'])assert.ok(names.includes(key),key)
})
