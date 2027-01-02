import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {teams} from '../src/teams.ts'

test('packed geometry retains the axle, halo and wing envelopes across the fleet',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const kit=await io.readBinary(readFileSync(new URL('../assets/assemblies.glb',import.meta.url)))
  const pipe=kit.getRoot().listNodes().find(n=>n.getName()==='exhaust_case')!
  const hashes=new Map<string,Set<string>>()
  const intake=new Map<string,number>()
  const pickups=new Map<string,number>()
  for(const {id} of teams){
    const glb=readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url))
    const scene=(await io.readBinary(glb)).getRoot()
    const nodes=new Map(scene.listNodes().map(n=>[n.getName(),getBounds(n)]))
    const mesh=(key:string)=>scene.listNodes().find(n=>n.getName()===key)!
    const materials=(key:string)=>mesh(key).getMesh()!.listPrimitives().map(p=>p.getMaterial()!.getName())
    // Sample the reconstructed meshes in model space after compression.
    function section(key:string,axis:number,filter:(x:number,y:number,z:number)=>boolean){
      const n=mesh(key),m=n.getWorldMatrix(),values:number[]=[]
      for(const p of n.getMesh()!.listPrimitives()){
        const pos=p.getAttribute('POSITION')!
        for(let i=0;i<pos.getCount();i++){
          const [x,y,z]=pos.getElement(i,[0,0,0])
          const point=[0,1,2].map(a=>m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12])
          if(filter(point[0],point[1],point[2]))values.push(point[axis])
        }
      }
      assert.ok(values.length>5,id+' section '+key)
      return Math.max(...values)
    }
    if(['wil','haa','alp','vca'].includes(id)){
      for(const key of ['nose','chassis','sidepods_L','engine-cover','floor','halo','front-wing','rear-wing','cockpit','front-suspension_L','rear-suspension_L']){
        const p=mesh(key).getMesh()!.listPrimitives()
        // Platonic tubes can have identical triangle counts. Compare normalised
        // section occupancy so a rescale or different paint cannot pass.
        const {min,max}=nodes.get(key)!
        const occupied=new Set<number>()
        const m=mesh(key).getWorldMatrix()
        for(const g of p){
          const pos=g.getAttribute('POSITION')!
          for(let i=0;i<pos.getCount();i++){
            const [x,y,z]=pos.getElement(i,[0,0,0])
            const bin=[0,1,2].map(a=>Math.round(32*(m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12]-min[a])/(max[a]-min[a])))
            occupied.add(bin[0]*1089+bin[1]*33+bin[2])
          }
        }
        const fingerprint=[...occupied].sort((a,b)=>a-b).join('/')
        if(!hashes.has(key))hashes.set(key,new Set())
        const set=hashes.get(key)!
        assert.ok(!set.has(fingerprint),id+' repeated mesh structure in '+key)
        set.add(fingerprint)
      }
    }
    if(id==='alp'||id==='haa'){
      assert.ok(materials('halo').includes('paint-atlas'),id+' halo decals')
      const crest=mesh('halo').getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='crown_paint')
      assert.ok(crest?.getMaterial()?.getBaseColorTexture(),id+' crown artwork')
      const uvCrest=crest!.getAttribute('TEXCOORD_0')!
      for(let i=0;i<uvCrest.getCount();i++){
        const [u,v]=uvCrest.getElement(i,[0,0])
        assert.ok(u>=0&&u<=1&&v>=0&&v<=1,id+' crown decal wrap')
      }
      // Compare the silhouette to the launch photos in axle-centred model
      // coordinates. A round hoop can pass the overall height/width checks.
      const ledge=nodes.get('halo')!
      assert.ok(ledge.min[0]<-.99&&ledge.min[0]>-1.05,id+' blade reach')
      const tip=section('halo',2,x=>x<-.9)
      const fork=section('halo',2,(x,y)=>x<-.71&&y>.82)
      const throat=section('halo',0,(_x,y,z)=>y>.815&&Math.abs(z)<.035)
      assert.ok(tip<.035&&fork>.085&&fork<.155,id+' narrow blade flares into the crown')
      assert.ok(throat>-.61&&throat<-.55,id+' inner rim of fork')
      const high=section('halo',1,x=>x<-.47)
      const shoulder=section('halo',1,x=>x>-.14)
      assert.ok(high-shoulder>.045&&high-shoulder<.105,id+' shoulders sweep down')
      assert.ok(ledge.max[2]>.30&&ledge.max[2]<.326,id+' arm span')
      // Weld by packed position across the material boundaries. Every
      // directed edge needs an opposite edge, even under the nose joint.
      const halo=mesh('halo'),hm=halo.getWorldMatrix()
      const seams=new Map<string,number>(),sides=new Set<number>()
      for(const part of halo.getMesh()!.listPrimitives()){
        const pos=part.getAttribute('POSITION')!,index=part.getIndices()!
        const key=Array.from({length:pos.getCount()},(_,i)=>{
          const p=pos.getElement(i,[0,0,0])
          if(part.getMaterial()?.getName()==='paint-atlas'){
            const z=hm[2]*p[0]+hm[6]*p[1]+hm[10]*p[2]+hm[14]
            const nz=part.getAttribute('NORMAL')!.getElement(i,[0,0,0])[2]
            assert.ok(nz*z>0,id+' sponsor faces into cockpit')
            sides.add(Math.sign(z))
          }
          return p.join(',')
        })
        for(let i=0;i<index.getCount();i+=3)for(let j=0;j<3;j++){
          const a=key[index.getScalar(i+j)],b=key[index.getScalar(i+(j+1)%3)]
          const edge=a<b?a+'/'+b:b+'/'+a
          seams.set(edge,(seams.get(edge)??0)+(a<b?1:-1))
        }
      }
      assert.equal(sides.size,2,id+' decal pair')
      assert.equal([...seams.values()].filter(n=>n!==0).length,0,id+' exposed Halo edges')
      const spine=section('engine-cover',1,x=>x>1.33&&x<1.41)
      // VF-26 early track imagery shows the fin descending towards the rear axle. Its
      // original launch-render shelf was much higher than the photographed profile.
      const [lo,hi]=id==='alp'?[.8,.86]:[.69,.74]
      assert.ok(spine>lo&&spine<hi,id+' aft spine '+spine)
      // Top and rear are viewed from opposite directions. Compare texture
      // coordinates on one half of the actual packed flap to catch mirroring.
      const flap=mesh('rear-wing_F'),m=flap.getWorldMatrix()
      const face=flap.getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='paint-atlas')!
      const pos=face.getAttribute('POSITION')!,uv=face.getAttribute('TEXCOORD_0')!,norm=face.getAttribute('NORMAL')!
      const top:number[]=[],rear:number[]=[]
      for(let i=0;i<pos.getCount();i++){
        const [x,y,z]=pos.getElement(i,[0,0,0])
        if(m[2]*x+m[6]*y+m[10]*z+m[14]<.3)continue
        const ny=norm.getElement(i,[0,0,0])[1],v=uv.getElement(i,[0,0])[1]
        if(ny>.38)top.push(v)
        if(ny<-.38)rear.push(v)
      }
      const mean=(row:number[])=>row.reduce((sum,x)=>sum+x,0)/row.length
      assert.ok(mean(rear)>mean(top)+.1,id+' rear decal orientation')
    }
    if(id==='alp'||id==='vca'){
      for(const name of ['headrest_foam','harness_webbing','quick_release','buckle_metal']){
        assert.ok(materials('cockpit').includes(name),id+' missing '+name)
      }
      intake.set(id,section('chassis',2,(x,y)=>x>-.02&&x<.079&&y>.96))
    }
    if(id==='mcl'){
      const tip=section('nose',1,x=>x< -2.72)
      assert.ok(tip>.22&&tip<.285,'MCL40 sloping nose tip')
    }
    if(id==='wil'){
      assert.ok(materials('chassis').includes('fw48_intake_rim'),'FW48 integrated airbox lip')
      const spine=section('engine-cover',1,x=>x>1.12&&x<1.41)
      assert.ok(spine>.82&&spine<.925,'FW48 descending fin')
      // These bounds protect the reconstructed silhouette and groupings.
      // They are in model coordinates, not claimed physical measurements.
      assert.ok(section('nose',2,x=>x< -2.7)<.141,'FW48 narrow tip')
      assert.ok(section('halo',2,(_x,y)=>y>.81)>.37,'outboard Halo arcs travel with the guard')
      assert.ok(materials('exhaust').includes('fw48_pipe_lining'))
      for(const side of ['L','R']){
        assert.ok(materials('sidepods_'+side).includes('fw48_carbon'),'rolled lip')
        assert.ok(materials('front-wheels_'+side).includes('rim_print'))
        assert.ok(materials('rear-wheels_'+side).includes('rim_print'))
      }
    }
    if(id==='wil'||id==='haa'){
      assert.ok(nodes.get('cameras')!.min[1]>1.04,id+' independent camera')
      assert.ok(nodes.get('halo')!.max[0]<0,id+' no intake fins in Halo')
      for(const side of ['L','R']){
        assert.ok(materials('sidepods_'+side).includes('duct_carbon'),id+' inlet backing '+side)
        assert.ok(!materials('mirrors_'+side).includes('paint-atlas'),id+' sponsor bleed '+side)
      }
      pickups.set(id,section('front-suspension_L',1,(x,_y,z)=>x>-1.4&&z<.28))
    }
    const width=(part:string,axis:number)=>nodes.get(part)!.max[axis]-nodes.get(part)!.min[axis]
    const mid=(part:string,axis:number)=>nodes.get(part)!.min[axis]+width(part,axis)/2
    const floor=nodes.get('floor')!.min[1]
    assert.ok(floor>.019&&floor<.045,id+' exhibition floor height '+floor)
    for(const side of ['L','R']){
      const front='front-wheels_'+side,rear='rear-wheels_'+side
      for(const key of [front,rear]){
        assert.ok(Math.abs(nodes.get(key)!.min[1])<.001,id+' tyre contact '+key)
        const diameter=key===front?.705:.710
        for(const axis of [0,1])assert.ok(Math.abs(width(key,axis)-diameter)<.001,id+' slick diameter '+key)
        if(id==='haa'||id==='alp'){
          const wheel=mesh(key),m=wheel.getWorldMatrix()
          const lip=wheel.getMesh()!.listPrimitives().find(p=>p.getMaterial()?.getName()==='rim_flange_metal')!
          const pos=lip.getAttribute('POSITION')!
          const radii:number[]=[],z:number[]=[]
          for(let i=0;i<pos.getCount();i++){
            const [x0,y0,z0]=pos.getElement(i,[0,0,0])
            const [x,y,d]=[0,1,2].map(j=>m[j]*x0+m[j+4]*y0+m[j+8]*z0+m[j+12])
            // The hub ring shares the finish. Measure only the outer flange.
            const radius=Math.hypot(x-mid(key,0),y-mid(key,1))
            if(radius<.21)continue
            radii.push(radius)
            z.push(Math.abs(d))
          }
          const span=(a:number[])=>Math.max(...a)-Math.min(...a)
          assert.ok(Math.abs(Math.max(...radii)*2-.496)<.0005,id+' flange diameter '+key)
          assert.ok(Math.abs(span(z)-(key===front?.334:.4203))<.0005,id+' rim width '+key)
          const outer=z.filter(v=>v>Math.max(...z)-.02),inner=z.filter(v=>v<Math.min(...z)+.02)
          assert.ok(Math.abs(span(outer)-.0085)<.0002&&Math.abs(span(inner)-.0105)<.0002,id+' lips '+key)
          assert.ok(Math.abs(Math.min(...outer)-Math.max(...inner)-(key===front?.315:.4013))<.0005,id+' tyre seats '+key)
        }
      }
      if(id==='haa'||id==='alp'){
        const plate='front-plates_'+side
        // Both endplate crowns follow same-season track photo geometry.
        const far=section(plate,2,(_x,y)=>y>(id==='alp'?.257:.277))
        const near=section(plate,2,(_x,y)=>y<.17)
        assert.ok((id==='alp'?Math.abs(far)>.84&&Math.abs(far)<.92:Math.abs(far)>.64&&Math.abs(far)<.685)&&Math.abs(near)>.56,id+' upright location '+side)
        const edge=nodes.get(plate)!
        assert.ok(Math.max(-edge.min[2],edge.max[2])>(id==='haa'?.85:.88),id+' outer footplate '+side)
      }
      const base=mid(rear,0)-mid(front,0)
      assert.ok(base>3&&base<=3.401,id+' model wheelbase '+base)
    }
    for(const [key,{min,max}] of nodes){
      if(key.includes('wheels'))continue
      assert.ok(Math.max(-min[2],max[2])<.951,id+' bodywork '+key)
    }
    assert.ok(width('halo',2)>.55&&width('halo',0)>.74,id+' complete halo')
    assert.ok(width('front-wing_F',0)>.14&&width('front-wing_F',2)>.85,id+' moving front profile')
    assert.ok(width('rear-wing_F',2)>.95,id+' moving rear profile')
    // Assemblies.build supplies the exhaust where the show car lacks one.
    if(!nodes.has('exhaust')){
      assert.ok(id==='wil'||id==='haa',id+' missing exhaust')
      nodes.set('exhaust',getBounds(pipe))
    }
    assert.ok(width('exhaust',0)>.6,id+' exhaust run')
  }
  // Bounds for the two former pairs. These are model-space regressions.
  assert.ok(intake.get('vca')!>intake.get('alp')!*1.2,'distinct VCARB intake')
  assert.ok(pickups.get('wil')!+.03<pickups.get('haa')!,'distinct upper rear pickup')
})
