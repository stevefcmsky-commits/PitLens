import assert from 'node:assert/strict'
import test from 'node:test'
import {Moment,duration,flying} from '../src/moment.ts'
import {fieldSampler,trace} from '../src/field-sample.ts'
import {width,height,depth} from '../src/grid.ts'
test('frame steps and rewind keep crank, distance and suspension in phase',()=>{
 const m=new Moment('fer')
 const a=m.sample(11.1),b=m.sample(11.2)
 assert.ok(Math.abs(b.theta-a.theta-a.rpm*2*Math.PI/600000)<1e-9)
 assert.ok(Math.abs(b.distance-a.distance-300/36000)<1e-10)
 assert.ok(m.sample(940).pitch>0)
 assert.ok(m.sample(1510).roll>0)
 assert.deepEqual(m.sample(11.1),a)
 assert.deepEqual(m.sample(1e6),m.sample(duration))
 const capture={...flying('wil'),travel:14.1,steer:.5,pitch:.013}
 assert.deepEqual(new Moment('wil',capture).sample(0),{...capture,distance:0,theta:0})
})
test('grid sampling mirrors lateral flow and does not cross stagnant cells',()=>{
 const bytes=new Uint8Array(width*height*depth*4)
 for(let i=0;i<bytes.length;i+=4)bytes.set([208,128,144,255],i)
 const f=fieldSampler(bytes)
 const a=trace(f,[-1,.2,.3],1,.1),b=trace(f,[-1,.2,-.3],1,.1)
 assert.ok(Math.abs(a[5][0]+.5)<1e-9)
 assert.equal(a[5][2],-b[5][2])
 bytes.fill(128)
 assert.equal(trace(f,[-1,.2,0],1).length,1)
})
