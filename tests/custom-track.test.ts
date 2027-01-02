import test from 'node:test'
import assert from 'node:assert/strict'
import {compileTrack,starterTrack,readTrack,trackSeed,fromTrackWorld,trackLimits,type TrackDesign} from '../src/custom-track.ts'
import {Course,LapTimer,roadside} from '../src/course.ts'
import {DrivePath} from '../src/drive-path.ts'
import {courseRails,sweptRail,defaultBarrierShape} from '../src/barrier.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'

const design=starterTrack()
function geometry(d:TrackDesign=design){
  const r=compileTrack(d);assert.ok(r.ok,JSON.stringify(r));return r.geometry
}
test('custom fillet circuit is deterministic, tessellated, canonical and closed',()=>{
  const g=geometry(),points=g.points,last=points.at(-1)!
  assert.deepEqual(g,geometry())
  assert.ok(g.length>3000&&g.length<6000)
  assert.ok(g.turns===8&&g.radius>=trackLimits.minRadius)
  assert.deepEqual(points[0],{x:0,z:0,heading:0,at:0,curve:0})
  assert.equal(last.x,0);assert.equal(last.z,0);assert.ok(Math.abs(Math.abs(last.heading)-2*Math.PI)<1e-8)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    assert.ok(b.at>a.at&&b.at-a.at<=5.00001)
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<=5.00001)
    assert.ok(Math.abs(b.heading-a.heading)<=1/30+1e-9)
  }
  const newPoint=fromTrackWorld(g,{x:0,z:0})
  assert.deepEqual(newPoint,g.origin)
  assert.ok(g.straight>=100)
  const moved=structuredClone(design);moved.vertices[3].x+=50
  assert.notEqual(geometry(moved).length,g.length)
})
test('track format caps unsafe or nonfinite inputs and rejects invalid geometry',()=>{
  const tooMany={...design,vertices:Array.from({length:25},()=>design.vertices[0])}
  assert.equal(readTrack(JSON.stringify(tooMany)),undefined)
  assert.equal(readTrack(JSON.stringify({...design,version:2})),undefined)
  assert.equal(readTrack('a'.repeat(12001)),undefined)
  const short=structuredClone(design);short.vertices[1]={...short.vertices[0]}
  assert.equal(compileTrack(short).ok,false)
  const radius=structuredClone(design);radius.vertices[1].r=300;radius.vertices[2]={x:650,z:-280,r:300}
  assert.equal(compileTrack(radius).ok,false)
  const cross=structuredClone(design);[cross.vertices[1],cross.vertices[4]]=[cross.vertices[4],cross.vertices[1]]
  assert.equal(compileTrack(cross).ok,false)
  assert.ok(readTrack(JSON.stringify(design)))
})
test('custom route renders and collides from the same sampled line; timing rejects shortcuts',()=>{
  const course=new Course({profile:'circuit',seed:trackSeed(design),design})
  const g=geometry();assert.deepEqual(course.points,g.points);assert.equal(course.lap,g.length)
  assert.equal(course.update(500),false)
  const path=new DrivePath(3.4);path.course=course
  for(const p of course.points.filter((_,i)=>i%21===0)){
    assert.ok(course.width(p.x,p.z)<1e-6)
    for(const side of [-5.17,5.17]){
      const q=roadside(p,side);assert.ok(Math.abs(path.width(q.x,q.z)-Math.abs(side))<.13)
    }
  }
  assert.equal(courseRails(course.points).length,2*(course.points.length-1))
  // At the canonical start, rails lie 13 m laterally from the centre.
  const shape=defaultBarrierShape(3.4)
  const hit=sweptRail(course.points,shape,{x:0,z:0,heading:0},{x:0,z:20,heading:0})
  assert.ok(hit&&hit.fraction>.5&&hit.fraction<.7)
  const timer=new LapTimer(course.lap)
  for(let at=4;at<course.lap;at+=4)timer.step(at,0,.08)
  timer.step(0,0,.08);assert.equal(timer.number,2);assert.ok(timer.best>0)
  for(let at=4;at<course.lap;at+=4)timer.step(at,at>40&&at<50?9:0,.08)
  timer.step(0,0,.08);assert.equal(timer.number,3);assert.equal(timer.last,0)
})
test('shared course retains exact validated geometry and allows multi-lap AI grid racing',()=>{
  const route={profile:'circuit' as const,seed:trackSeed(design),design}
  const url=sceneLink({team:'fer',mode:'studio',test:'driver',route,grid:true,duel:'sport',secondary:'rbr',laps:5,performance:'reference'})
  const scene=readScene(new URL(url).hash,['fer','rbr'],[])
  assert.deepEqual(scene?.route,route);assert.equal(scene?.duel,'sport');assert.equal(scene?.grid,true);assert.equal(scene?.laps,5);assert.equal(scene?.performance,'reference')
  const fallback=readScene('#fer/studio?test=car&course=circuit&seed=58271&design=%7B%7D',['fer'],[])
  assert.equal(fallback?.route?.design,undefined)
})
