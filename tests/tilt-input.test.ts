import test from 'node:test'
import assert from 'node:assert/strict'
import {screenRoll,TiltFilter,tiltCommand,autoInputMode,turnDifference} from '../src/tilt-input.ts'
const rad=Math.PI/180,deg=1/rad
// Construct the same physical screen-relative gravity vector for either
// landscape orientation, portrait and reverse portrait.
function sample(roll:number,angle:number,projection=.8){
  const sx=-Math.sin(roll*rad)*projection,sy=Math.cos(roll*rad)*projection
  const x=Math.cos(angle*rad)*sx+Math.sin(angle*rad)*sy
  const y=-Math.sin(angle*rad)*sx+Math.cos(angle*rad)*sy
  const z=Math.sqrt(1-projection*projection)
  return [Math.asin(y)*deg,Math.atan2(-x,z)*deg] as const
}
test('right and left tilt map to the same steering sign in portrait and both landscape orientations',()=>{
  for(const a of [0,90,180,270,-90])for(const roll of [-40,-20,0,20,40]){
    assert.ok(Math.abs(screenRoll(...sample(roll,a),a)!-roll)<1e-8)
  }
  assert.equal(screenRoll(0,0,0),undefined)
  assert.equal(screenRoll(null,0,90),undefined)
  assert.equal(screenRoll(0,NaN,90),undefined)
})
test('calibration, short deadzone, bounded steering and frame-rate independent smoothing',()=>{
  const runs=[30,60,120].map(hz=>{
    const f=new TiltFilter()
    assert.equal(f.read(...sample(12,90),90),true)
    assert.equal(f.step(1/60),0)
    f.read(...sample(14,90),90);assert.equal(f.step(1/60),0)
    f.read(...sample(42,90),90)
    for(let i=0;i<hz/2;i++)f.step(1/hz)
    assert.ok(f.value>.75&&f.value<1)
    const value=f.value
    f.read(...sample(-20,90),90);for(let i=0;i<hz;i++)f.step(1/hz)
    assert.ok(f.value<-.8)
    // Turning the screen automatically takes a fresh neutral.
    f.read(...sample(-20,270),270)
    assert.equal(f.step(1/60),0)
    f.read(...sample(20,270),270)
    for(let i=0;i<hz;i++)f.step(1/hz)
    assert.equal(f.value,1)
    f.reset();assert.equal(f.value,0);assert.equal(f.calibrated,false)
    return value
  })
  assert.ok(Math.max(...runs)-Math.min(...runs)<.002)
  assert.equal(tiltCommand(2.5),0);assert.equal(tiltCommand(35),1);assert.equal(tiltCommand(-120),-1)
  assert.ok(Math.abs(turnDifference(-179,179)-2)<1e-9)
})
test('capability-based auto recognition distinguishes phones, tablets, PCs and hybrid touch laptops',()=>{
  const pc={coarse:false,fine:true,hover:true,touchPoints:0,shortSide:900}
  const laptop={...pc,touchPoints:10}
  const phone={coarse:true,fine:false,hover:false,touchPoints:5,shortSide:390}
  assert.equal(autoInputMode(pc),'desktop')
  assert.equal(autoInputMode(laptop),'desktop')
  assert.equal(autoInputMode(laptop,true),'touch')
  assert.equal(autoInputMode(phone),'touch')
  assert.equal(autoInputMode({...phone,shortSide:820}),'touch')
  assert.equal(autoInputMode({coarse:false,fine:false,hover:false,touchPoints:5,shortSide:390}),'touch')
  assert.equal(autoInputMode({coarse:false,fine:false,hover:false,touchPoints:0,shortSide:390}),'desktop')
})
