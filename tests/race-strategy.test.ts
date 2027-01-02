import test from 'node:test'
import assert from 'node:assert/strict'
import {weatherMode,raceWeather,raceTime,raceHour,daylight,suggestedTyre,serviceBay,canService} from '../src/race-weather.ts'
import {waterGrip,surfaceWeatherGrip,Contact} from '../src/contact.ts'
import {Service,tyreOptions,isCompound} from '../src/service.ts'
import {snapshot} from '../src/race-sync.ts'
test('deterministic dynamic rain develops gradually and the road drains after it stops',()=>{
 const seed=12345
 assert.deepEqual(raceWeather('dynamic',0,seed),{rain:0,water:0,snow:0,snowfall:0})
 const a=raceWeather('dynamic',60,seed),b=raceWeather('dynamic',110,seed),c=raceWeather('dynamic',190,seed),d=raceWeather('dynamic',260,seed)
 assert.ok(a.rain>0&&a.water<b.water)
 assert.ok(b.rain>.7&&b.water>.7)
 assert.ok(c.rain<b.rain&&c.water>0)
 assert.ok(d.water<c.water)
 assert.deepEqual(raceWeather('dynamic',110,seed),b)
 assert.equal(weatherMode('snow'),'snow')
})
test('intermediate and wet tyres trade dry grip for wet grip; slicks hydroplane at speed',()=>{
 assert.equal(waterGrip('soft',0,80),1)
 assert.ok(waterGrip('intermediate',.45,80)>waterGrip('soft',.45,80))
 assert.ok(waterGrip('wet',1,80)>waterGrip('intermediate',1,80))
 assert.ok(waterGrip('soft',1,80)<waterGrip('soft',1,12))
 assert.equal(suggestedTyre(.1),'medium');assert.equal(suggestedTyre(.4),'intermediate');assert.equal(suggestedTyre(.8),'wet')
 for(const compound of tyreOptions){
   assert.ok(isCompound(compound))
   const w=new Contact(false,1);w.rim=50
   for(let i=0;i<240;i++)w.step(1/240,50,.2,4000,0,1800,0,compound,0,1,.8)
   assert.ok(w.wear>0&&Number.isFinite(w.grip)&&Number.isFinite(w.temperature))
   w.reset(true);assert.equal(w.wear,0)
 }
})
test('a requested service must stop at the signed right-side starting-straight bay at parking speed',()=>{
 assert.ok(serviceBay(20,-3.2).approach)
 assert.ok(serviceBay(80,-3.2).box)
 assert.ok(!canService(80,0,0,0,true))
 assert.ok(!canService(200,-3.2,0,0,true))
 assert.ok(!canService(80,-3.2,5,0,true))
 assert.ok(!canService(80,-3.2,0,0,false))
 assert.ok(canService(80,-3.2,.05,.01,true))
 const s=new Service();s.compound='wet';s.phase='ready';s.start(true)
 for(let i=0;i<600&&String(s.phase)!=='done';i++)s.tick(.01,0)
 assert.equal(s.phase,'done');assert.equal(s.tyres.filter(x=>x.stage===3).length,4);assert.ok(s.seconds>2)
})
test('online tyre snapshot validation rejects invalid wear and unrecognized tyre',()=>{
 const v={seq:1,time:20,x:-100,z:0,heading:0,speed:120,steer:0,travel:100,wing:0,progress:100,penalty:0,finish:null,compound:'wet',wear:.45,stops:1}
 assert.ok(snapshot(v,1000))
 assert.equal(snapshot({...v,wear:1.1},1000),undefined)
 assert.ok(snapshot({...v,compound:'snow'},1000));assert.equal(snapshot({...v,compound:'invalid'},1000),undefined)
})

test('manual and random weather/time choices are valid, deterministic and preserve the daytime default',()=>{
 assert.equal(raceTime(null),14);assert.equal(raceTime('25'),14);assert.equal(raceTime('16'),16);assert.equal(raceTime('random'),'random')
 assert.equal(raceHour('random',123),raceHour('random',123));assert.equal(raceHour(16,123),16)
 assert.ok(daylight(14).day>.8&&daylight(0).day===0);assert.equal(raceWeather('light',0,123).water,.37)
 assert.deepEqual(raceWeather('random',100,123),raceWeather('random',100,123));assert.equal(weatherMode('random'),'random')
})

test('snow intensity determines progressive deterministic cover, retains accumulated deposits after a setting change, and melts into water',()=>{
 const low=raceWeather('snow',35,123,1,.25),heavy=raceWeather('snow',35,123,1,1)
 assert.equal(raceWeather('snow',0,123).snow,0)
 assert.equal(low.snowfall,.25);assert.equal(heavy.snowfall,1)
 assert.ok(heavy.snow>low.snow&&heavy.snow<1&&low.snow>0)
 assert.deepEqual(raceWeather('snow',35,123,1,1),heavy)
 const continued=raceWeather('snow',10,123,1,.5,heavy)
 assert.ok(continued.snow>heavy.snow)
 assert.equal(raceWeather('snow',0,123,1,.5,heavy).snow,heavy.snow)
 const clearing=raceWeather('dry',20,123,1,1,heavy)
 assert.ok(clearing.snow<heavy.snow&&clearing.snow>0&&clearing.water>0)
 assert.equal(raceWeather('snow',60,123,1,0).snow,0)
 assert.ok(raceWeather('snow',60,123,1,0,heavy).snow<heavy.snow)
 assert.equal(raceWeather('rain',0,123,0,1).rain,0)
 assert.ok(raceWeather('rain',50,123,.25).water<raceWeather('rain',50,123,1).water)
})
test('studded snow tyres sacrifice dry pace but restore partial grip on snow, and snow impacts actual contact forces',()=>{
 assert.ok(surfaceWeatherGrip('snow',0,30,1)>surfaceWeatherGrip('soft',0,30,1)*2)
 assert.ok(surfaceWeatherGrip('snow',0,30,0)<surfaceWeatherGrip('medium',0,30,0))
 assert.equal(suggestedTyre(0,.9),'snow')
 const dry=new Contact(false,1),slippery=new Contact(false,1),studded=new Contact(false,1)
 for(let i=0;i<240;i++){
  dry.step(1/240,25,.3,3000,0,1300,0,'medium')
  slippery.step(1/240,25,.3,3000,0,1300,0,'medium',0,1,0,1)
  studded.step(1/240,25,.3,3000,0,1300,0,'snow',0,1,0,1)
 }
 assert.ok(dry.grip>studded.grip&&studded.grip>slippery.grip)
})

test('editing dynamic rain intensity does not restart the storm forecast clock',()=>{
 const old=raceWeather('dynamic',110,12345);const changed=raceWeather('dynamic',0,12345,.5,1,old,110)
 assert.ok(old.rain>.7&&changed.rain>.35&&changed.rain<old.rain);assert.equal(changed.water,old.water)
})
