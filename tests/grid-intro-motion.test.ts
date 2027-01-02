
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {channel,sample,seconds,tracks,introSubparts,subpartTravel,IntroCamera} from '../src/intro-motion.ts'
import type {Part} from '../src/car.ts'
import cues from '../tools/intro-foley-cues.json' with {type:'json'}

const at=(name:string,frame:number)=>sample(tracks[name],frame,[])
const near=(a:number[],b:number[],eps=1e-5)=>a.every((v,i)=>Math.abs(v-b[i])<=eps)

test('selected-car intro uses a five-second, finite continuous trajectory with exact stored endpoints',()=>{
  assert.equal(seconds,5)
  for(const [name,rows] of Object.entries(tracks)){
    assert.ok(rows.length>=2,name)
    assert.equal(rows[0][0],0,name)
    assert.equal(rows.at(-1)![0],149,name)
    for(let i=0;i<rows.length;i++){
      assert.ok(rows[i].every(Number.isFinite),name)
      if(i)assert.ok(rows[i][0]>rows[i-1][0],name)
      assert.ok(near(at(name,rows[i][0]),rows[i].slice(1)),name)
    }
    for(let f=0;f<150;f+=.5)assert.ok(at(name,f).every(Number.isFinite),name)
    assert.ok(near(at(name,-1),rows[0].slice(1)),name)
    assert.ok(near(at(name,150),rows.at(-1)!.slice(1)),name)
  }
})

test('all selected-car mechanical groups and four distinct wheel/brake positions have valid assembly tracks',()=>{
  const center:Part[]=['chassis','battery','v6','electric','turbo','gearbox','floor','cockpit','halo','engine-cover','cameras','nose','front-wing','rear-wing','rain-light','exhaust','ftm']
  const lateral:Part[]=['front-suspension','rear-suspension','sidepods','boards','mirrors','front-plates','rear-plates','front-wheels','rear-wheels']
  for(const key of center)assert.ok(tracks[channel(key,0,'')],key)
  for(const key of lateral)for(const side of [-1,1])assert.ok(tracks[channel(key,side,'')],key)
  const brakes=[]
  for(const side of [-1,1])for(const axle of ['F','R']){
    const name=channel('brakes',side,axle)
    assert.ok(tracks[name],name);brakes.push(name)
  }
  assert.equal(new Set(brakes).size,4)
})

test('transport shell swaps only after all three sections have seated and internal culling follows closure',()=>{
  const shell=['cell-core','cell-lower','cell-rear']
  for(const f of [82,96,117,149]){
    assert.ok(shell.every(name=>near(at(name,f),at('cell-core',f))),String(f))
  }
  for(const name of ['engine-cover','sidepods-P','sidepods-N','boards-P','boards-N']){
    assert.ok(near(at(name,96),[0,.24,0]),name)
    assert.ok(near(at(name,149),[0,0,0]),name)
  }
  for(const name of ['front-wheels-P','front-wheels-N','rear-wheels-P','rear-wheels-N'])assert.ok(near(at(name,149),[0,0,0]),name)
})

test('nested visual assembly reaches each installed position before its parent and exactly matches Foley cues',()=>{
 const picture=introSubparts.map(x=>[x.part,x.start,x.end])
 const audio=cues.illustrativeInternalGroups.map(x=>[x.outerTrack,x.firstTravelFrame,x.seatFrame])
 assert.deepEqual(picture,audio)
 assert.equal(picture.length,10)
 for(const item of introSubparts){
  assert.ok(item.end<(item.part==='v6'?39:55))
  assert.equal(subpartTravel(item.start,item.start,item.end),1)
  assert.equal(subpartTravel(item.end,item.start,item.end),0)
  assert.equal(subpartTravel(150,item.start,item.end),0)
  let prev=1
  for(let f=0;f<=150;f+=.5){
   const next=subpartTravel(f,item.start,item.end)
   assert.ok(next<=prev+1e-8&&next>=0&&next<=1)
   prev=next
  }
 }
})

test('power-unit reveal smoothly settles the fixed chassis joint without a lateral snap',()=>{
  for(const aspect of [16/9,4/3,.6]){
    const motion=new IntroCamera()
    const joint=new Vector3(.15,.55,-.28)
    let last:number|undefined,velocity:number|undefined
    for(let f=20;f<=39;f+=.5){
      const cam=new PerspectiveCamera(35,aspect,.01,100)
      cam.position.set(-4,2,-6);cam.lookAt(0,.5,0)
      motion.apply(cam,f)
      const x=joint.clone().project(cam).x
      if(last!==undefined){
        const delta=x-last
        // At 60 Hz the fixed joint may coast back but must not whip sideways.
        assert.ok(delta>-.0045,'lateral reversal at '+f+' / '+aspect)
        if(velocity!==undefined)assert.ok(Math.abs(delta-velocity)<.004,'lateral acceleration at '+f+' / '+aspect)
        velocity=delta
      }
      last=x
    }
  }
})