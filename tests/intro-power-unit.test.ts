import test from 'node:test'
import assert from 'node:assert/strict'
import {teams,seasonNumbers} from '../src/teams.ts'
import {introAudioProfiles,introAudioURL,introAudioStatus} from '../src/intro-audio.ts'
import profiles from '../tools/intro-power-unit-profiles.json' with {type:'json'}

test('all 22 drivers share the correct one of the five 2026 power-unit supplier opening sound designs',()=>{
 const expected={ferrari:['fer','haa','cad'],mercedes:['mcl','mer','wil','alp'],'red-bull-ford':['rbr','vca'],honda:['amr'],audi:['aud']}
 for(const [id,ids] of Object.entries(expected)){
  assert.deepEqual(teams.filter(t=>introAudioProfiles[t.pu]===id).map(t=>t.id),ids)
 }
 assert.equal(teams.flatMap(t=>seasonNumbers[t.id]).length,22)
 assert.equal(new Set(teams.map(t=>introAudioURL(t.pu))).size,5)
 assert.equal(introAudioStatus,'illustrative')
 for(const [key,meta] of Object.entries(profiles)){
  assert.ok(meta.authority.includes('not 2026 recording'),key)
  assert.equal(meta.start,4.34)
  assert.equal(meta.duration,1.36)
  assert.ok(meta.samplePeakDbfs<-1)
 }
})