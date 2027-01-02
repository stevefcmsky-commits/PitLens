import test from 'node:test'
import assert from 'node:assert/strict'
import {Bench,lock,releaseCurve,roadAngle} from '../src/bench.ts'

function stop(speed:number,assist=true,analog=false,rack=0,hz=120,bias=.60){
  const b=new Bench('fer')
  b.speed=speed
  b.gear=Math.min(8,Math.round(speed/40)+1)
  b.brakeAssist=assist
  b.dynamics.brakeBias=bias
  let locked=0,peak=0
  for(let n=0;n<hz*10&&b.speed>.1;n++){
    b.drive(1/hz,0,1,rack,analog)
    if(b.dynamics.tyres.some(w=>w.locked))locked+=1/hz
    peak=Math.max(peak,b.brake)
  }
  assert.ok(b.speed<=.1)
  return {distance:b.travel,locked,peak}
}

test('wheel rotates 360 degrees between stops at parking speed, separately from the road tyres',()=>{
  const b=new Bench('fer')
  b.speed=20
  assert.equal((b.assisted(1)-b.assisted(-1))*lock,2*Math.PI)
  b.speed=250
  assert.ok(b.assisted(1)>0&&b.assisted(1)<.25)
  assert.ok(Math.abs(roadAngle(1,1,3.4,1.6))<.4)
  for(const sign of [-1,1]){
    b.grid()
    for(let i=0;i<60;i++)b.drive(1/60,0,0,b.assisted(sign))
    assert.equal(b.steer*lock,sign*Math.PI)
  }
})

test('short taps build partial pressure, small analogue inputs keep their full resolution',()=>{
  const b=new Bench('rbr')
  b.speed=160
  b.drive(.064,0,1,0)
  assert.ok(b.brake>.3&&b.brake<.38)
  b.drive(.04,0,0,0)
  assert.equal(b.brake,0)
  for(const value of [.04,.22,.42,0]){
    b.drive(1/120,0,value,0,true)
    assert.equal(b.brake,value)
  }
  for(const kmh of [10,60,120,200,310]){
    for(let n=1;n<=100;n++){
      const x=releaseCurve(n/100,kmh,.05)
      assert.ok(x>releaseCurve((n-1)/100,kmh,.05)&&x<=1)
    }
  }
})

test('dry straight stops avoid sustained lock without sheltering raw pedals or corner overbraking',()=>{
  for(const analog of [false,true]){
    for(const speed of [50,100,160,250,300]){
      const result=stop(speed,true,analog)
      assert.equal(result.locked,0)
      assert.ok(result.peak>.74)
      if(speed===160)assert.ok(result.distance>50&&result.distance<58)
      if(speed===300)assert.ok(result.peak>.99&&result.distance<142)
    }
    assert.ok(stop(160,false,analog).locked>1)
    assert.ok(stop(160,true,analog,.12).locked>.25)
    assert.ok(stop(160,true,analog,0,120,.65).locked>0)
  }
})

test('assisted braking is stable across frame rates',()=>{
  const ref=stop(200)
  for(const hz of [24,30,60,90,144]){
    const other=stop(200,true,false,0,hz)
    assert.equal(other.locked,0)
    assert.ok(Math.abs(ref.distance-other.distance)<.2)
  }
})
