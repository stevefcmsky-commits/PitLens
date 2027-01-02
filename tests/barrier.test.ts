import test from 'node:test'
import assert from 'node:assert/strict'
import {Course} from '../src/course.ts'
import {courseRails,railReach,railDepth,railHeight,sweptRail,pursuitRailInner,pursuitRailContact} from '../src/barrier.ts'
import {basicFootprint} from '../src/pursuit-collision.ts'
import {DrivePath} from '../src/drive-path.ts'
import {Dynamics} from '../src/dynamics.ts'
import {guardrailGeometry} from '../src/guardrail-model.ts'
import {Pursuit} from '../src/pursuit.ts'

const shape=basicFootprint(5.5,1.94)
const course=()=>new Course({profile:'sprint',seed:12345})
const close=(a:number,b:number,tolerance=.005)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`)

test('visible solid rail has exact inner face, width and height used by collision',()=>{
  const rail=courseRails(course().points).find(r=>Math.abs(r.az-13)<1e-7&&r.ax<-15&&r.ax>-100)!
  const geom=guardrailGeometry([rail],0)
  geom.computeBoundingBox()
  const b=geom.boundingBox!
  close(b.min.z,railReach);close(b.max.z,railReach+railDepth);close(b.max.y,railHeight)
  geom.dispose()
})
test('a five centimetre gap stays clear and crossing hits the actual face on both sides',()=>{
  const points=course().points
  for(const sign of [-1,1]){
    const start={x:-43,z:sign*10,heading:0}
    assert.equal(sweptRail(points,shape,start,{...start,z:sign*(railReach-.97-.05)}),undefined)
    const hit=sweptRail(points,shape,start,{...start,z:sign*14})!
    close(hit.fraction,(railReach-.97-10)/4,.001)
    close(hit.nz,sign,.001)
  }
})
test('even a high-speed perpendicular sweep stops the nose at the guardrail and loses energy',()=>{
  const p=new DrivePath(3.4);p.course=course();p.x=-43;p.z=8;p.heading=Math.PI/2
  const hit=p.integrate(20,0,0,1.6)!
  assert.ok(hit)
  close(p.z,railReach-2.75,.008)
  const d=new Dynamics(p);d.longitudinal=90
  d.hitBarrier(hit)
  assert.ok(Math.hypot(d.longitudinal,d.sideSpeed)<10)
  assert.ok(d.barrierImpact>80)
  // Steering away can leave the wall without getting trapped.
  p.integrate(-.2,0,0,1.6)
  assert.ok(p.z<railReach-2.8)
})
test('glancing contact removes the velocity into the rail and preserves forward travel',()=>{
  const p=new DrivePath(3.4);p.course=course();p.x=-43;p.z=11.9
  const hit=p.integrate(3,.5,0,1.6)!
  const d=new Dynamics(p);d.longitudinal=55;d.sideSpeed=8
  d.hitBarrier(hit)
  assert.ok(d.longitudinal>45&&d.longitudinal<55)
  assert.ok(d.sideSpeed<=0)
  assert.ok(Math.hypot(d.longitudinal,d.sideSpeed)<Math.hypot(55,8))
  assert.ok(p.z+.97<railReach+.001)
  // Reapply sustained steering and throttle displacement at the wall:
  // every step must remain on the road-facing side.
  for(let i=0;i<240;i++)p.integrate(.25,.15,0,1.6)
  assert.ok(p.z+.97<railReach+.001)
})
test('pursuit uses the outside of the actual car, not an invisible track-limit trigger',()=>{
  assert.equal(pursuitRailContact(shape,0,0,4.5,0),undefined)
  const hit=pursuitRailContact(shape,0,0,8,0)!
  close(hit*8,pursuitRailInner-.97,.002)
  const p=new Pursuit(5.5,9,245)
  for(let i=0;i<600&&!p.result;i++)p.advance(1/120,1,0,1,1)
  assert.equal(p.result,'edge')
  const c=Math.cos(p.heading),s=Math.sin(p.heading)
  const edge=Math.abs(p.z)+2.75*Math.abs(s)+.95*Math.abs(c)
  close(edge,pursuitRailInner,.002)
})
