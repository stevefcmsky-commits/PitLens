import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DrivingPad,axis,type PadSample} from '../src/gamepad.ts'
import {Bench} from '../src/bench.ts'

test('standard pad ignores drift, latches buttons, disconnects and re-arms only at rest',()=>{
 const pad=new DrivingPad()
 const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}))
 const sample:PadSample={id:'test',mapping:'standard',index:0,axes:[.05,0,0,0],connected:true,buttons}
 buttons[7].value=.86
 pad.read(sample);assert.equal(pad.gas,0);assert.equal(pad.steer,0)
 buttons[7].value=0;pad.read(sample)
 buttons[7].value=.5;buttons[0].pressed=true;pad.read(sample)
 assert.ok(pad.pressed(0)&&pad.gas>.45&&pad.gas<.51)
 pad.read(sample);assert.ok(!pad.pressed(0))
 buttons[6].value=.45;pad.read(sample);assert.ok(pad.brake>.4&&!pad.gas)
 buttons[6].value=0;pad.read(sample,true);pad.read(sample)
 assert.equal(pad.gas,0)
 pad.read();assert.ok(!pad.connected&&!pad.gas&&!pad.brake)
 pad.read({...sample,mapping:''});assert.equal(pad.connected,false)
 assert.equal(axis(0.11),0);assert.equal(axis(Infinity),0)
 assert.equal(axis(-1),-1);assert.ok(axis(-.55)<-.45)
})

test('triggers apply progressive throttle and braking independently of sampling',()=>{
 const run=(gas:number,brake:number,speed=0)=>{
   const b=new Bench('fer');b.speed=speed
   for(let i=0;i<40;i++)b.step(.01,gas,brake,0)
   return b.speed
 }
 assert.ok(run(.35,0)>0&&run(.35,0)<run(.75,0)&&run(.75,0)<run(1,0))
 assert.ok(run(0,.35,80)>run(0,1,80))
 assert.equal(run(1,1,80),run(0,1,80))
})
