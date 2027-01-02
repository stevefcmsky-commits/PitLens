import test from 'node:test'
import assert from 'node:assert/strict'
import {tracks,seconds} from '../src/intro-motion.ts'
import report from '../tools/intro-foley-cues.json' with {type:'json'}

test('Foley map covers every mechanical transport channel and physical contact phase',()=>{
 const expected=Object.keys(tracks).filter(k=>!['camera','key','strip'].includes(k)).sort()
 assert.equal(report.seconds,seconds)
 assert.equal(report.frameRate,30)
 assert.equal(report.audioSeconds,5.7)
 assert.deepEqual(report.coveredTracks,expected)
 assert.deepEqual(report.uncoveredMotionTracks,[])
 assert.equal(report.motionGroups.length,40)
 const laneVoices=report.voices.filter(c=>c.kind==='travel')
 assert.equal(laneVoices.length,4)
 assert.deepEqual([...new Set(laneVoices.flatMap(c=>c.tracks))].sort(),expected)
 assert.equal(report.voices.filter(c=>c.kind==='contact').length,report.motionGroups.length)
 assert.equal(report.voices.filter(c=>c.kind==='accent').length,8)
 assert.equal(report.foregroundGainDb,2.6)
 assert.equal(report.screwEdgeEqDb,-4.5)
 assert.equal(report.fastenerTrimDb,-4)
 assert.equal(report.wheelGunTrimDb,-3)
 const trim=(c: typeof report.voices[number])=>'trimDb' in c?c.trimDb:0
 const screw=report.voices.filter(c=>trim(c)===-4)
 const guns=report.voices.filter(c=>trim(c)===-3)
 assert.equal(screw.length,25)
 assert.equal(guns.length,5)
 assert.ok(screw.every(c=>['socket','ratchet','ratchet2'].includes(c.source)&&['contact','accent','internal-contact'].includes(c.kind)))
 assert.ok(guns.every(c=>['airlow','heavy'].includes(c.source)&&c.label.includes('wheel/hub')&&['contact','accent'].includes(c.kind)))
 assert.ok(report.voices.filter(c=>!screw.includes(c)&&!guns.includes(c)).every(c=>trim(c)===0))
 const boost=(c: typeof report.voices[number])=>'metalSeatBoostDb' in c?(c.metalSeatBoostDb??0):0
 const metal=report.voices.filter(c=>boost(c)>0)
 assert.equal(metal.length,12)
 assert.deepEqual(metal.map(c=>c.label).sort(),Object.keys(report.metalSeatBoostDb).sort())
 assert.equal(metal.filter(c=>c.source==='hydraulic'&&boost(c)===2.2).length,7)
 assert.equal(metal.filter(c=>c.source==='latch'&&boost(c)===1.9).length,5)
 assert.ok(metal.every(c=>trim(c)===0&&['contact','accent','internal-contact'].includes(c.kind)))
 assert.ok(report.voices.filter(c=>!metal.includes(c)).every(c=>boost(c)===0))
 assert.equal(report.illustrativeInternalGroups.length,10)
 assert.deepEqual(report.illustrativeInternalGroups.map(g=>[g.firstTravelFrame,g.seatFrame]),[[19,30],[21,33],[24,35],[27,37],[28,38],[36,48],[38,50],[41,51],[43,53],[44,54]])
 assert.equal(report.voices.filter(c=>c.kind==='internal-contact').length,10)
 assert.equal(report.voices.filter(c=>c.kind==='internal-travel').length,2)
 assert.equal(report.individualTrackSeats.length,51)
 assert.deepEqual([...new Set(report.individualTrackSeats.map(g=>g.track))].sort(),expected)
 const individual=report.voices.filter(c=>c.kind==='track-contact')
 assert.equal(individual.length,19)
 assert.ok(individual.every(c=>['latch','hydraulic','pneumatic'].includes(c.source)))
 for(const phase of report.individualTrackSeats){
   const contact=phase.primary?report.voices.find(c=>c.label===phase.group+' seat / latch'):
         individual.find(c=>(c.tracks as readonly string[]).includes(phase.track))
   assert.ok(contact,phase.track)
   assert.ok('alignedSeatFrame' in contact)
   assert.equal(contact.alignedSeatFrame,phase.seatFrame)
 }
 for(const group of report.illustrativeInternalGroups){
   const contact=report.voices.find(c=>c.label===group.part+' illustrative internal seat')!
   assert.ok('alignedSeatFrame' in contact)
   assert.equal(contact.alignedSeatFrame,group.seatFrame)
 }
 const a=report.alignment
 assert.equal(a.priorComparable.count,58)
 assert.ok(a.priorComparable.p95Ms>1000/30)
 assert.equal(a.alignedComparable.count,58)
 assert.equal(a.alignedComparable.withinOneFrame,58)
 assert.equal(a.alignedAll.count,77)
 assert.equal(a.alignedAll.withinOneFrame,77)
 assert.ok(a.alignedAll.maxMs<=4)
 const aligned=report.voices.filter(c=>'alignedPeakErrorMs' in c)
 assert.equal(aligned.length,77)
 assert.ok(aligned.every(c=>Math.abs(c.alignedPeakErrorMs!)<=4))
 for(const group of report.motionGroups){
   assert.ok(group.firstTravelFrame<=group.seatFrame,group.group)
   assert.ok(Math.abs(group.seatSeconds-group.seatFrame/30)<.0001,group.group)
   for(const key of group.tracks)assert.ok(tracks[key],key)
   assert.ok(group.tracks.every(key=>laneVoices.some(c=>(c.tracks as readonly string[]).includes(key))))
   assert.equal(report.voices.filter(c=>c.label===group.group+' seat / latch').length,1)
 }
 for(let f=0;f<135;f++){
   const t=f/30
   assert.ok(report.voices.some(c=>c.kind!=='ambient'&&c.start<=t&&t<c.start+c.duration),String(f))
 }
 const foreground=report.voices.filter(c=>c.kind==='contact'||c.kind==='accent'||c.kind==='internal-contact')
 const parallelFrames=Array.from({length:130},(_,f)=>foreground.filter(c=>c.start<=f/30&&f/30<c.start+c.duration).length)
 assert.ok(parallelFrames.filter(n=>n>1).length>=60)
 assert.ok(parallelFrames.filter(n=>n<=4).length>=100)
 assert.ok(Math.max(...parallelFrames)<=8)
 const hero=report.voices.find(c=>c.kind==='reveal')!
 assert.ok(hero.start>=report.motionGroups.find(c=>c.group==='support table lowering')!.seatSeconds)
 assert.equal(hero.start,4.34)
 assert.ok(hero.start>=130/30)
 assert.equal(hero.source,'f1catch-new')
 assert.ok(hero.duration>=1.35)
 assert.ok(hero.start+hero.duration>seconds+.6)
 assert.ok(Math.abs(hero.start+hero.duration-report.audioSeconds)<.0001)
})