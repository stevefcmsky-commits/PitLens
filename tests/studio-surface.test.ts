import assert from 'node:assert/strict'
import test from 'node:test'
import {advanceSurface} from '../src/studio-surface.ts'
test('puddles and snow accumulate gradually, never beyond full cover',()=>{
  const dry={water:0,snow:0}
  const rain=advanceSurface(dry,'rain',6)
  assert.ok(rain.water>.25&&rain.water<.5)
  assert.equal(rain.snow,0)
  const wet=advanceSurface(rain,'rain',60)
  assert.equal(wet.water,1)
  const flakes=advanceSurface(wet,'snow',10)
  assert.ok(flakes.snow>.3&&flakes.snow<.5)
  assert.ok(flakes.water<wet.water&&flakes.water>0)
  const snow=advanceSurface(flakes,'snow',60)
  assert.deepEqual(snow,{water:0,snow:1})
})
test('clear leaves deposits that physically diminish, weather switches do not reset',()=>{
  const state={water:.7,snow:.6}
  assert.deepEqual(advanceSurface(state,'clear',0),state)
  assert.deepEqual(advanceSurface(state,'rain',0),state)
  assert.deepEqual(advanceSurface(state,'snow',0),state)
  const clearing=advanceSurface(state,'clear',4)
  assert.ok(clearing.water<state.water&&clearing.water>0)
  assert.ok(clearing.snow<state.snow&&clearing.snow>0)
  assert.deepEqual(advanceSurface(clearing,'clear',60),{water:0,snow:0})
})
