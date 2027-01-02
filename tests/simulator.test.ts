import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DrivingPad} from '../src/gamepad.ts'
import {rigDevices,validRigProfile,rigRead,calibratedAxis,type RigProfile,type PadSample} from '../src/rig-input.ts'
const wheel:PadSample={id:'wheel',index:0,mapping:'',connected:true,axes:[0],buttons:Array.from({length:3},()=>({pressed:false,value:0,touched:false}))}
const pedals:PadSample={id:'pedals',index:1,mapping:'',connected:true,axes:[1,-1],buttons:[]}
const devices=()=>rigDevices([wheel,pedals])
const [w,p]=[...devices().keys()]
const profile:RigProfile={enabled:true,steer:{device:w,kind:'axis',index:0,rest:0,negative:-.8,positive:.9,dead:0},
  gas:{device:p,kind:'axis',index:0,rest:1,positive:-1,dead:0},
  brake:{device:p,kind:'axis',index:1,rest:-1,positive:1,dead:0},
  down:{device:w,kind:'button',index:0},up:{device:w,kind:'button',index:1},boost:{device:w,kind:'button',index:2}}
test('three independently calibrated axis channels support asymmetric steering and inverted pedals',()=>{
  assert.ok(validRigProfile(profile))
  assert.equal(calibratedAxis(-.4,profile.steer,true),-.5)
  assert.equal(calibratedAxis(.45,profile.steer,true),.5)
  assert.equal(calibratedAxis(0,profile.gas),.5)
  assert.equal(calibratedAxis(0,profile.brake),.5)
  assert.equal(calibratedAxis(2,profile.brake),1)
  assert.equal(calibratedAxis(-1,profile.gas),1)
  assert.equal(calibratedAxis(1,profile.gas),0)
  assert.equal(validRigProfile({...profile,steer:{...profile.steer,negative:.8}}),false)
  assert.equal(validRigProfile({...profile,brake:profile.gas}),false)
  assert.equal(validRigProfile({...profile,brake:{...profile.gas,positive:2,rest:1}}),true,'combined opposing pedal axis')
  assert.equal(validRigProfile({...profile,down:profile.up}),false)
  assert.ok(rigRead(profile,devices()))
})
test('rig guards held inputs after connect, disconnect, focus interruption or remap, prioritizes braking and gates shift edges',()=>{
  const pad=new DrivingPad(),axes=pedals.axes as number[],buttons=wheel.buttons as GamepadButton[]
  axes[0]=-1;pad.readRig(profile,devices(),0);assert.equal(pad.gas,0)
  axes[0]=1;pad.readRig(profile,devices(),0);assert.equal(pad.armed,true)
  axes[0]=0;pad.readRig(profile,devices(),0);assert.equal(pad.gas,.5)
  axes[1]=0;pad.readRig(profile,devices(),0);assert.equal(pad.brake,.5);assert.equal(pad.gas,0)
  buttons[1]={value:1,pressed:true,touched:false};pad.readRig(profile,devices(),0);assert.equal(pad.pressed(5),true)
  pad.readRig(profile,devices(),0);assert.equal(pad.pressed(5),false)
  pad.readRig(profile,rigDevices([wheel]),0);assert.equal(pad.connected,false);assert.equal(pad.brake,0);assert.equal(pad.steer,0)
  pad.readRig(profile,devices(),0);assert.equal(pad.gas,0);assert.equal(pad.brake,0)
  axes[0]=1;axes[1]=-1;buttons[1]={value:0,pressed:false,touched:false};pad.readRig(profile,devices(),0);assert.equal(pad.armed,true)
  axes[0]=-1;pad.readRig(profile,devices(),1);assert.equal(pad.gas,0,'new calibration must re-arm')
  pad.readRig(profile,devices(),1,true);assert.equal(pad.gas,0)
  pad.readRig(profile,devices(),1);assert.equal(pad.gas,0)
})