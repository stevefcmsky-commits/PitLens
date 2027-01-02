import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Vector3} from 'three'
import {attachRacer,racerMount,helmetPalettes} from '../src/racer-model.ts'
import {seasonNumbers,teams} from '../src/teams.ts'
const canvas=()=>({width:0,height:0,getContext(){return {
 createImageData(w:number,h:number){return {data:new Uint8ClampedArray(w*h*4)}},
 putImageData(){},strokeText(){},fillText(){}
}}})
Object.defineProperty(globalThis,'document',{value:{createElement:canvas},configurable:true})
test('all 22 season identities have original helmet colors and measured cockpit mounts',()=>{
 const figures=new Set<number>()
 for(const team of teams){
   const mount=racerMount(team.id)
   assert.ok(mount.grip>.10&&mount.grip<.14)
   assert.ok(mount.eye.x>mount.wheel.x+.21&&mount.eye.y>mount.wheel.y+.12)
   for(const n of seasonNumbers[team.id]){
     assert.ok(helmetPalettes[n])
     const root=new Group(),r=attachRacer(root,team.id,n)
     assert.equal(r.number,n);assert.equal(root.children[0],r.root)
     assert.equal(r.root.userData.raceDriver,n)
     assert.equal(r.root.children.length,2)
     figures.add(r.number);r.dispose();assert.equal(root.children.length,0)
   }
 }
 assert.equal(figures.size,22)
})
test('full driver rotates its grasp with the handwheel while the LOD head reacts independently',()=>{
 const root=new Group(),mount=racerMount('fer');mount.staticWheel=false
 const r=attachRacer(root,'fer',44,mount)
 const hand=r.root.getObjectByName('glove-left')!
 const start=hand.position.clone().sub(mount.pivot)
 r.steer(.5)
 assert.ok(hand.position.distanceTo(start.clone().applyAxisAngle(new Vector3(1,0,0),-Math.PI/2).add(mount.pivot))<1e-10)
 assert.ok(r.head.rotation.y>0)
 r.steer(-.5);assert.ok(r.head.rotation.y<0)
 r.steer(0);assert.ok(hand.position.distanceTo(start.add(mount.pivot))<1e-10)
 r.dispose();assert.equal(root.children.length,0)
})
