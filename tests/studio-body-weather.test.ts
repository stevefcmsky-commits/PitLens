import assert from 'node:assert/strict'
import test from 'node:test'
import {advanceBodySurface,advanceSurface} from '../src/studio-surface.ts'
test('body sheds rain faster than the ground, and rain adds liquid to melting snow',()=>{
  const saturated={water:1,snow:0}
  assert.ok(advanceBodySurface(saturated,'clear',5).water<advanceSurface(saturated,'clear',5).water)
  const thawing=advanceBodySurface({water:0,snow:.8},'rain',3)
  assert.ok(thawing.water>.3&&thawing.snow>0&&thawing.snow<.8)
})
test('body weather accumulates then drains/melts without instant transitions',()=>{
  const first=advanceBodySurface({water:0,snow:0},'snow',5)
  assert.ok(first.snow>0&&first.snow<.5)
  assert.deepEqual(advanceBodySurface(first,'clear',0),first)
  const full=advanceBodySurface(first,'snow',30)
  assert.equal(full.snow,1)
  const thawed=advanceBodySurface(full,'clear',10)
  assert.ok(thawed.snow<full.snow&&thawed.snow>0)
  assert.ok(thawed.water>0,'melting snow leaves residual moisture')
  assert.deepEqual(advanceBodySurface(thawed,'clear',60),{water:0,snow:0})
})
