import test from 'node:test'
import assert from 'node:assert/strict'
import {LapTimer,Course,circuit,circuitStats,roadside,sector,sectorSize,type Route} from '../src/course.ts'
import {DrivePath} from '../src/drive-path.ts'

const options:Route={seed:58271,profile:'mixed'}
test('different seeds and modes vary the line, with stable sections in either direction',()=>{
  const c=new Course(options)
  const first=c.points
  const same=c.update(-.1)
  assert.equal(same,false)
  c.update(-1e7);c.update(1e7)
  assert.ok(c.points.length<2400)
  c.update(0)
  assert.deepEqual(c.points,first)
  assert.notDeepEqual(new Course({...options,seed:28227}).points,first)
  assert.notDeepEqual(new Course({...options,profile:'fast'}).points,first)
})
test('generated routes join on straight tangents without folding the road edges',()=>{
  for(const profile of ['fast','mixed','technical'] as const){
    for(let k=-320;k<320;k++){
      const points=sector({profile,seed:10000+k*11},k)
      const a=points[0],b=points.at(-1)!
      assert.equal(a.x,-k*sectorSize)
      assert.equal(b.x,-k*sectorSize-sectorSize)
      assert.ok(a.z===0&&b.z===0&&a.heading===0&&b.heading===0)
      for(let i=1;i<points.length;i++){
        const p=points[i-1],q=points[i]
        assert.ok(Math.abs(q.heading-p.heading)<.042)
        assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<=5.001)
        for(const z of [-8,8])assert.ok(q.x+z*Math.sin(q.heading)<p.x+z*Math.sin(p.heading))
      }
    }
  }
})
test('all four wheel contacts use the visible corridor including the seam and turn apex',()=>{
  const path=new DrivePath(3.4)
  const c=path.course=new Course({...options,profile:'technical'})
  for(const x of [-240,-480,-720,240,480,-5e5]){
    c.update(x)
    for(const p of c.points.filter((_,i)=>i%7===0)){
      assert.ok(c.width(p.x,p.z)<1e-6)
      for(const offset of [-6.7,-5.17,5.17,6.7]){
        const width=path.width(p.x+offset*Math.sin(p.heading),p.z+offset*Math.cos(p.heading))
        assert.ok(Math.abs(width-Math.abs(offset))<.01)
      }
    }
  }
})

test('the visible road never reaches the ends of the rolling window',()=>{
  const c=new Course(options)
  for(const x of [-240.001,-239.999,240,721,-1e7,1e8]){
    c.update(x)
    assert.ok(c.points[0].x-x>=1200&&x-c.points.at(-1)!.x>=1200)
    assert.equal(c.points.filter(p=>p.x%sectorSize===0).length,7)
    for(let i=1;i<c.points.length;i++)assert.ok(c.points[i].at>c.points[i-1].at)
  }
})

test('sprint provides a kilometre-scale long sightline with a reproducible bend after it',()=>{
  for(let seed=10000;seed<10100;seed++){
    const c=new Course({profile:'sprint',seed})
    for(const x of [0,-239.99,-240.01,-719.99,-720.01,-960]){
      c.update(x)
      assert.equal(c.width(x,0),0)
      for(const p of c.points)if(p.x<=0&&p.x>=-960)assert.equal(p.z,0)
    }
    const turn=c.locate(-960,0)
    assert.ok(Number.isFinite(turn.ahead)&&turn.ahead>0&&turn.turn!==0)
  }
})

test('closed circuits return to the starting tangent, wrap braking hints and use the same tyres and map',()=>{
  for(let seed=10325;seed<10425;seed++){
    const c=new Course({seed,profile:'circuit'})
    const end=c.points.at(-1)!,prev=c.points.at(-2)!
    assert.ok(c.lap>2400&&c.lap<4500)
    assert.ok(Math.abs(Math.abs(end.heading)-Math.PI*2)<1e-8)
    assert.ok(Math.abs(prev.z)<1e-7&&prev.x>0&&prev.x<=5.001)
    assert.ok(c.locate(8,0).ahead>200)
    assert.ok(Math.abs(c.locate(8,0).ahead-8-c.locate(0,0).ahead)<.01)
    for(let i=0;i<c.points.length;i+=9){
      const a=c.points[i]
      assert.ok(c.width(a.x,a.z)<1e-6)
      assert.ok(Math.abs(c.width(a.x+4*Math.sin(a.heading),a.z+4*Math.cos(a.heading))-4)<.11)
    }
    assert.equal(c.update(780),false)
  }
})
test('timing counts only forward laps, rejects shortcuts and keeps a valid personal best',()=>{
  const lap=new LapTimer(1000)
  lap.step(997,0,.1);lap.step(0,0,.1)
  assert.equal(lap.number,1)
  const run=(off=false)=>{for(let i=1;i<=100;i++)lap.step(i*10%1000,off&&i===25?9:0,.1)}
  run();const best=lap.best
  assert.ok(best>10&&best<10.3)
  run(true);assert.equal(lap.last,0)
  lap.step(480,0,.1)
  for(let i=49;i<=100;i++)lap.step(i*10%1000,0,.1)
  assert.equal(lap.last,0)
  assert.equal(lap.best,best)
  assert.equal(lap.number,4)
})

test('changing the seed changes corner sequences, sectors and the main straight',()=>{
  const shapes=new Set(),counts=new Set(),straights=new Set()
  for(let seed=10000;seed<10200;seed++){
    const points=circuit(seed),stats=circuitStats(points)
    if(seed===10000)assert.deepEqual(circuit(seed),points)
    assert.ok(stats.length>=2500&&stats.length<=4350)
    const turns=points.filter((p,i)=>p.curve&&!points[i-1].curve)
    assert.equal(turns.length,stats.turns)
    assert.ok(turns.every(p=>1/Math.abs(p.curve)>=39))
    shapes.add(turns.map(p=>p.curve>0?'L':'R').join(''))
    counts.add(stats.turns);straights.add(Math.floor(stats.longest/100))
  }
  assert.ok(shapes.size>100&&counts.size>=8&&straights.size>=5)
})

test('markers stay on the shoulder on the return leg, at both apexes and at every heading',()=>{
  for(const seed of [58271,12345,78161,92382]){
    const c=new Course({seed,profile:'circuit'})
    for(const p of c.points){
      for(const offset of [6.67,-6.67,-8.1,8.1]){
        const q=roadside(p,offset),dx=q.x-p.x,dz=q.z-p.z
        assert.ok(Math.abs(dx*Math.sin(p.heading)+dz*Math.cos(p.heading)-offset)<1e-8)
        assert.ok(Math.abs(dx*Math.cos(p.heading)-dz*Math.sin(p.heading))<1e-8)
        assert.ok(c.width(q.x,q.z)>6.55)
      }
    }
  }
})
