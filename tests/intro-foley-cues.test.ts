import test from 'node:test'
import assert from 'node:assert/strict'
import {tracks,seconds} from '../src/intro-motion.ts'
import report from '../tools/intro-foley-cues.json' with {type:'json'}

test('Foley map covers every mechanical transport channel and physical contact phase',()=>{
 const expected=Object.keys(tracks).filter(k=>!['camera','key','strip'].includes(k)).sort()
 assert.equal(report.seconds,seconds)
 assert.equal(report.frameRate,30)
 assert.deepEqual(report.coveredTracks,expected)
 assert.deepEqual(report.uncoveredMotionTracks,[])
 assert.equal(report.motionGroups.length,40)
 assert.equal(report.voices.filter(c=>c.kind==='travel').length,report.motionGroups.length)
 assert.equal(report.voices.filter(c=>c.kind==='contact').length,report.motionGroups.length)
 for(const group of report.motionGroups){
   assert.ok(group.firstTravelFrame<=group.seatFrame,group.group)
   assert.ok(Math.abs(group.seatSeconds-group.seatFrame/30)<.0001,group.group)
   for(const key of group.tracks)assert.ok(tracks[key],key)
   assert.equal(report.voices.filter(c=>c.label===group.group+' travel').length,1)
   assert.equal(report.voices.filter(c=>c.label===group.group+' seat / latch').length,1)
 }
 for(let f=0;f<135;f++){
   const t=f/30
   assert.ok(report.voices.some(c=>c.kind!=='ambient'&&c.start<=t&&t<c.start+c.duration),String(f))
 }
 const hero=report.voices.find(c=>c.kind==='reveal')!
 assert.ok(hero.start>=report.motionGroups.find(c=>c.group==='support table lowering')!.seatSeconds)
 assert.ok(hero.start+hero.duration<=seconds+.0001)
})