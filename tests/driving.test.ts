import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {wheelFrame} from '../src/wheel-frame.ts'
import {teams} from '../src/teams.ts'
import {ContinuousRun,flying} from '../src/moment.ts'
import {incident,atTime,faultTime,sampleMs} from '../src/handling.ts'

test('all 44 mounted wheels keep the same sidewall plane and contact height through a turn',async()=>{
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  let count=0,worst=0,before=0,height=0
  for(const {id} of teams){
    const data=readFileSync(new URL('../assets/cars/'+id+'.glb',import.meta.url))
    const model=(await io.readBinary(data)).getRoot()
    for(const node of model.listNodes().filter(n=>/^(front|rear)-wheels_[LR]$/.test(n.getName()))){
      const points:[number,number,number][]=[]
      const {min,max}=getBounds(node),m=node.getWorldMatrix()
      for(const p of node.getMesh()!.listPrimitives()){
        const pos=p.getAttribute('POSITION')!
        for(let j=0;j<pos.getCount();j++){
          const [x,y,z]=pos.getElement(j,[0,0,0])
          const at=(i:number)=>x*m[i]+y*m[4+i]+z*m[8+i]+m[12+i]-(min[i]+max[i])/2
          points.push([at(0),at(1),at(2)])
        }
      }
      const basis=wheelFrame(points,(max[1]-min[1])/2)
      function runout({axis:a,slope:k,scale:b}:typeof basis){
        const top:number[]=[],low:number[]=[],contact:number[]=[]
        for(let j=0;j<36;j++){
          const s=Math.sin(j*Math.PI/18),c=Math.cos(j*Math.PI/18)
          let left=-1,right=1,bottom=1
          for(const [x,y,z] of points){
            const u=(y-a*z)/b,v=z-k*y
            const h=(b*(s*x+c*u)+a*v)/(1-k*a)
            const w=v+k*h
            if(h>.2)left=Math.max(left,w)
            if(h<-.2)right=Math.min(right,w)
            bottom=Math.min(bottom,h)
          }
          top.push(left);low.push(right);contact.push(bottom)
        }
        const span=(v:number[])=>1000*(Math.max(...v)-Math.min(...v))
        return [Math.max(span(top),span(low)),span(contact)]
      }
      const [side,h]=runout(basis)
      before=Math.max(before,runout({axis:0,slope:0,scale:1})[0])
      worst=Math.max(worst,side);height=Math.max(height,h)
      assert.ok(side<.85&&h<1.1,id+' '+node.getName()+' '+side+' / '+h)
      count++
    }
  }
  assert.equal(count,44)
  console.log('Maximum lateral envelope variation (mm)',before.toFixed(3),'→',worst.toFixed(3),'ground',height.toFixed(3))
})

test('endless running preserves wheel and crank phase at each join and on long seeks',()=>{
 for(const {id} of teams){
   for(const sample of [undefined,{...flying(id),speed:0,rpm:3500,gear:1,travel:27,steer:.8}]){
     const run=new ContinuousRun(id,sample)
     const late=run.sample(86_400_000)
     assert.ok(late.distance>3e6&&late.theta>1e7)
     let prev=run.sample(0)
     for(let ms=10;ms<=38000;ms+=10){
       const f=run.sample(ms)
       assert.ok(f.distance>=prev.distance&&f.distance-prev.distance<1.01,id+' wheel continuity '+ms)
       assert.ok(f.theta>prev.theta&&f.theta-prev.theta<13,id+' crank '+ms)
       assert.ok(Math.abs(f.speed-prev.speed)<2&&Math.abs(f.steer-prev.steer)<.06,id+' chassis '+ms)
       prev=f
     }
     assert.deepEqual(run.sample(86_400_000),late)
   }
 }
})

test('failure paths coast before loss, account for reaction delay and reach zero speed',()=>{
  for(const k of ['wing','floor','tyre'] as const)for(const v of [80,250,350]){
    const f=incident(v,k)
    const start=atTime(f,faultTime),end=f.at(-1)!
    assert.equal(start.v,v/3.6)
    assert.equal(start.loss,0)
    assert.equal(atTime(f,faultTime+520).braking,0)
    assert.ok(atTime(f,faultTime+650).braking>0)
    assert.equal(end.v,0)
    assert.ok(end.x>start.x)
    assert.ok(f.every((p,i)=>p.v>=0&&p.v<=(f[i-1]?.v??Infinity)&&Number.isFinite(p.yaw)))
    assert.ok(incident(v,k,.85).at(-1)!.x>incident(v,k,.21).at(-1)!.x)
    assert.deepEqual(atTime(f,sampleMs*f.length*2),end)
    if(k==='tyre')assert.ok(f.some(p=>p.slip>.1))
  }
})
