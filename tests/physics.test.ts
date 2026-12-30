import test from 'node:test'
import assert from 'node:assert/strict'
import {nx,ny,solve,dynamicPressure} from '../src/potential.ts'
import {piston,crankRadius,rodLength,toothCounts,totalTeeth,outputAngle} from '../src/kinematics.ts'

const near=(actual:number,expected:number,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} != ${expected}`)

test('free-stream dynamic pressure uses SI units and scales with the square of speed',()=>{
  near(dynamicPressure(360),6125)
  near(dynamicPressure(160),4*dynamicPressure(80))
})
test('empty tunnel has uniform velocity and straight streamlines',()=>{
  const f=solve(new Uint8Array(nx*ny))
  near(f.error,0)
  near(f.residual,0)
  assert.ok(f.velocities.every(v=>v===1))
  for(const path of f.paths){
    assert.equal(path.length,nx-1)
    for(const [,y,v] of path){near(y,path[0][1]);near(v,1)}
  }
})
test('solid cells have zero speed and displace flow, preserving section flux within 0.6%',()=>{
  const grid=new Uint8Array(nx*ny)
  for(let y=0;y<42;y++)grid.fill(1,y*nx+112,y*nx+190)
  const f=solve(grid)
  assert.ok(f.velocities.every((v,i)=>Number.isFinite(v)&&(!grid[i]||v===0)))
  assert.ok(f.error<.006)
  assert.ok(f.residual<.001)
  for(const line of f.paths){
    assert.ok(line[143][1]>=1.26)
    assert.ok(line[143][2]>1)
  }
})
test('V6 wrist pins follow each cylinder axis while the six rods keep constant length',()=>{
  for(let i=0;i<6;i++){
    let min=Infinity,max=-Infinity
    for(let j=0;j<=360;j++){
      const {pinY,pinZ,y,z,bank}=piston(i,j*Math.PI/180)
      near(Math.hypot(pinY,pinZ),crankRadius)
      near(Math.hypot(pinY-y,pinZ-z),rodLength)
      near(Math.atan2(z,y),bank)
      const stroke=Math.hypot(y,z)
      min=Math.min(min,stroke);max=Math.max(max,stroke)
    }
    near(max-min,2*crankRadius)
  }
})
test('eight meshed gear pairs counter-rotate at equal pitch velocity',()=>{
  assert.equal(toothCounts.length,8)
  toothCounts.forEach((n,i)=>{
    near(1.34*n+outputAngle(i,1.34)*(totalTeeth-n),0)
    if(i)assert.ok(Math.abs(outputAngle(i,1))>Math.abs(outputAngle(i-1,1)))
  })
})
