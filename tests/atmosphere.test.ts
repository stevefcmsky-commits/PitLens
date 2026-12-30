import test from 'node:test'
import assert from 'node:assert/strict'
import {Atmosphere,cell,coast} from '../src/atmosphere.ts'
import {unpackGrid,width,height,depth} from '../src/grid.ts'
import {RollingRoad,wheelRPM,maxSpeed,maxDensity,slowFactors} from '../src/rolling.ts'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {teams} from '../src/teams.ts'
import {readScene,sceneLink} from '../src/scene-link.ts'

function advance(a:Atmosphere,seconds:number,speed=240){
  for(let i=0;i<seconds*60;i++)a.step(1/60,speed)
}

test('a powered-down tunnel continues to advect, with decreasing kinetic energy',()=>{
  const a=new Atmosphere()
  advance(a,1)
  a.fan=false
  const before=a.phase.value
  let previous=240
  for(let i=1;i<=600;i++){
    const position=a.phase.value
    a.step(1/60,450)
    assert.ok(a.speed<previous&&a.speed>0)
    assert.ok(a.phase.value>position)
    assert.equal(a.energy,(a.speed/240)**2)
    if(i===180)assert.ok(a.speed>60&&a.speed<70)
    previous=a.speed
  }
  const expected=coast(240,10/15)
  assert.ok(Math.abs(a.phase.value-before-expected.distance)<1e-9)
  assert.ok(expected.distance>9&&expected.distance<11)
  advance(a,100,360)
  assert.equal(a.air.value,0)
  assert.equal(a.opacity.value,1)
  const position=a.phase.value
  advance(a,1)
  assert.equal(a.phase.value,position)
  a.paused=true
  const frozen=JSON.stringify(a)
  advance(a,5)
  assert.equal(JSON.stringify(a),frozen)
  a.paused=false
  a.fan=true
  advance(a,1)
  assert.equal(a.air.value,1)
  assert.ok(a.phase.value>position)
})

test('bulk momentum and kinetic energy losses use the same physical time at every playback rate',()=>{
  for(const factor of slowFactors){
    const f=new Atmosphere()
    f.fan=false
    for(let i=0;i<factor*60;i++)f.step(1/60,40,factor)
    const expected=coast(240,1)
    assert.ok(Math.abs(f.phase.value-expected.distance)<1e-8)
    assert.ok(Math.abs(f.speed-expected.speed)<1e-8)
    assert.ok(Math.abs(f.energy-(expected.speed/240)**2)<1e-8)
  }
  const u=240/3.6,dt=.000001,v=coast(240,dt).speed/3.6
  assert.ok(Math.abs((v-u)/dt+4.2*u+.064*u*u)<.005)
})

test('inertia is independent of frame rate, and a quick restart keeps remaining speed',()=>{
  const distances=[24,60,144].map(hz=>{
    const a=new Atmosphere()
    a.fan=false
    for(let i=0;i<hz/2;i++)a.step(1/hz,240)
    const speed=a.speed
    a.fan=true
    a.step(1/hz,240)
    assert.ok(a.speed>speed&&a.speed<240)
    for(let i=1;i<hz;i++)a.step(1/hz,240)
    a.fan=false
    for(let i=0;i<3*hz;i++)a.step(1/hz,240)
    assert.ok(a.speed>60&&a.speed<70)
    return a.phase.value
  })
  assert.ok(Math.max(...distances)-Math.min(...distances)<1e-9)
})

test('new smoke arrives at inlet while old smoke and the gap both travel downstream',()=>{
  for(const hz of [24,60,144]){
    const a=new Atmosphere()
    const at=(m:number)=>a.profile[Math.round(m/cell)]
    const run=(seconds:number)=>{for(let i=0;i<hz*seconds;i++)a.step(1/hz,216)}
    a.toggleFog()
    run(.75)
    assert.deepEqual([at(1),at(2.5),at(3.5)],[0,0,255])
    a.toggleFog()
    run(.5)
    assert.deepEqual([at(1),at(2.5),at(3.5),at(5.5)],[255,0,0,255])
    a.toggleFog()
    run(.25)
    a.toggleFog()
    run(.25)
    assert.deepEqual([at(.5),at(1.5),at(3),at(6),at(7.5)],[255,0,255,0,255])
    run(3)
    assert.ok(a.profile.every(c=>c===255))
    a.toggleFog()
    run(3)
    assert.equal(a.opacity.value,0)
    a.toggleFog()
    run(.5)
    assert.deepEqual([at(1),at(3),at(7)],[255,0,0])
  }
})

test('still-air diffusion and pause do not teleport residual smoke',()=>{
  const a=new Atmosphere()
  a.set(false,false)
  a.toggleFog()
  advance(a,2)
  assert.ok(a.profile.every(c=>c===255))
  assert.equal(a.phase.value,0)
  a.toggleFog()
  advance(a,.5)
  assert.ok(a.profile.every(c=>c>0&&c<255))
  advance(a,2)
  assert.equal(a.opacity.value,0)
  a.fan=true
  advance(a,1)
  a.toggleFog()
  advance(a,1)
  a.fan=false
  advance(a,.25)
  a.paused=true
  const prior=a.profile.slice(),phase=a.phase.value,speed=a.speed
  a.toggleFog()
  advance(a,1)
  assert.deepEqual(a.profile,prior)
  assert.equal(a.phase.value,phase)
  assert.equal(a.speed,speed)
  a.paused=false
  advance(a,20)
  assert.equal(a.opacity.value,0)
})

test('shared links round trip all switch combinations and default to flowing clouds',()=>{
  for(const fan of [true,false])for(const fog of [true,false])for(const thin of [true,false]){
    const url=new URL(sceneLink({team:'fer',mode:'wind',fan,fog,thin,density:155}))
    const data=readScene(url.hash,['fer'],[])
    assert.deepEqual([data?.fan,data?.fog,data?.thin,data?.density],[fan,fog,thin,155])
  }
  const scene=readScene('#fer/wind',['fer'],[])
  assert.deepEqual([scene?.fan,scene?.fog,scene?.thin],[true,true,false])
})

test('fast playback changes transit and tyre travel together and survives sharing',()=>{
  for(const [pace,divisor] of slowFactors.entries()){
    const hash=new URL(sceneLink({team:'wil',mode:'wind',pace,density:maxDensity,airspeed:maxSpeed})).hash
    const state=readScene(hash,['wil'],[])
    assert.deepEqual([state?.pace,state?.density,state?.airspeed],[pace,400,450])
    const air=new Atmosphere(),road=new RollingRoad(true)
    for(let k=0;k<60;k++)road.step(1/60,maxSpeed,divisor)
    const before=road.travel
    for(let k=0;k<60;k++){
      air.step(1/60,maxSpeed,divisor)
      road.step(1/60,maxSpeed,divisor)
    }
    assert.ok(Math.abs(air.phase.value-maxSpeed/3.6/divisor)<.00001)
    assert.ok(Math.abs(air.phase.value-(road.travel-before))<.00001)
  }
})

test('22 three-dimensional fields preserve inlet speed, solid walls, lateral flow and wake reversal',()=>{
  for(const {id} of teams){
    const pair=unpackGrid(gunzipSync(readFileSync(new URL('../assets/volumes/'+id+'.gz',import.meta.url))))
    assert.notDeepEqual(pair[0],pair[1])
    for(const data of pair){
      let inlet=0,reverse=0,solid=0,spanwise=0
      assert.equal(data.length,width*height*depth*4)
      for(let i=0;i<data.length;i+=4){
        const x=i/4%width
        if(x===0)inlet+=(data[i]-128)/80
        if(!data[i+3])solid++
        if(data[i]<125&&x>=94)reverse++
        if(Math.abs(data[i+2]-128)>5)spanwise++
      }
      assert.ok(Math.abs(inlet/(height*depth)-1)<.002,id+' inlet')
      assert.ok(reverse>10&&solid>50&&spanwise>100,id)
    }
  }
  assert.throws(()=>unpackGrid(new Uint8Array(15)))
})

test('roll-in distance matches tyre travel and the rolling road follows fan speed',()=>{
  const road=new RollingRoad()
  const start=road.x
  for(let k=0;k<120;k++){
    road.step(1/60,0)
    assert.ok(Math.abs(road.x+road.travel-start)<1e-9)
  }
  assert.ok(road.ready)
  assert.equal(road.x,0)
  function distance(speed:number){
    for(let k=0;k<60;k++)road.step(1/60,speed)
    const begin=road.travel
    for(let k=0;k<60;k++)road.step(1/60,speed)
    return road.travel-begin
  }
  const low=distance(80),high=distance(320)
  assert.ok(Math.abs(high-4*low)<1e-8)
  assert.equal(distance(0),0)
  assert.equal(wheelRPM(0,.358),0)
  assert.equal(Math.round(wheelRPM(240,.358)),1778)
  assert.ok(new RollingRoad(true).ready)
})
