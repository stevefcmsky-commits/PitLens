import {bodyDrop} from './stance'
import * as T from 'three'
import {mechanism,ramBase,rodJoint,mclRamBase,mclRodJoint} from './wing'

// Externally visible hardware only. Sizes and attachment points are fitted
// to the two display meshes, not drawings of a team's hydraulic system.
export function rearLink(id:'fer'|'rbr'|'mcl',fixed:T.Group,rotor:T.Group){
  const {x,y}=mechanism[id]
  const carbon=new T.MeshStandardMaterial({color:0x232831,metalness:.32,roughness:.32})
  const sleeve=new T.MeshStandardMaterial({color:0x434d59,metalness:.68,roughness:.33})
  const metal=new T.MeshStandardMaterial({color:0xbfc9d4,metalness:.86,roughness:.22})
  const support=new T.Group(),arm=new T.Group()
  support.name=id+'-fixed-carrier';arm.name=id+'-flap-link'
  fixed.add(support);rotor.add(arm)
  support.position.set(x,y-bodyDrop(id),0)
  function bearing(parent:T.Group,px:number,py:number,z:number,r:number,width:number,mat:T.Material){
    const m=new T.Mesh(new T.CylinderGeometry(r,r,width,24),mat)
    m.rotation.x=Math.PI/2;m.position.set(px-x,py-y,z)
    parent.add(m)
  }
  function bracket(parent:T.Group,path:number[][],z:number,depth:number,mat:T.Material){
    const outline=new T.Shape(path.map(([u,v])=>new T.Vector2(u-x,v-y)))
    const g=new T.ExtrudeGeometry(outline,{depth,bevelSize:.0013,bevelThickness:.001,bevelSegments:2})
    const m=new T.Mesh(g,mat)
    m.position.z=z-depth/2
    parent.add(m)
  }
  if(id==='fer'){
    // Small, nearly flush outboard hubs. No central pod on the SF-26.
    for(const s of [-1,1]){
      bracket(arm,[[2.304,.961],[2.32,.979],[2.334,.997],[2.348,.987],[2.34,.969]],s*.525,.007,carbon)
      bearing(support,x,y,s*.552,.011,.054,sleeve)
      bearing(support,x,y,s*.525,.006,.006,metal)
    }
    return (flip:boolean)=>{arm.visible=support.visible=flip}
  }
  if(id==='mcl'){
    // H-wing's central actuation is confirmed; this compact visible
    // crank/rod is only a kinematic fit, not McLaren's proprietary linkage.
    // Small fixed outer journals keep the transverse pivot connected.
    for(const s of [-1,1]){
      bearing(support,x,y,s*.542,.010,.030,sleeve)
      bearing(support,x,y,s*.531,.006,.008,metal)
      bracket(arm,[[x-.021,y-.038],[x-.005,y-.004],[x+.006,y+.012],
        [x+.014,y+.004],[x+.008,y-.025]],s*.525,.008,carbon)
    }
    bracket(support,[[2.008,.974],[2.008,.997],[2.079,.990],[2.103,.965],
      [2.084,.946],[2.038,.949]],0,.034,carbon)
    bearing(support,mclRamBase.x,mclRamBase.y,0,.009,.035,sleeve)
    const joint0=mclRodJoint(0)
    bracket(arm,[[x-.010,y+.008],[x+.013,y+.005],[joint0.x+.009,joint0.y-.004],
      [joint0.x-.011,joint0.y-.004]],0,.014,carbon)
    bearing(arm,joint0.x,joint0.y,0,.007,.020,metal)
    const tube=new T.Mesh(new T.CylinderGeometry(.010,.011,1,20),sleeve)
    const rod=new T.Mesh(new T.CylinderGeometry(.0048,.0048,1,16),metal)
    tube.name='mcl-h-wing-cylinder';rod.name='mcl-h-wing-piston'
    support.add(tube,rod)
    return (flip:boolean,turn:number)=>{
      support.visible=arm.visible=flip
      if(!flip)return
      const tip=mclRodJoint(turn),dx=tip.x-mclRamBase.x,dy=tip.y-mclRamBase.y
      const length=Math.hypot(dx,dy)
      const sleeveLength=Math.min(.092,length*.70)
      const set=(part:T.Mesh,d:number,l:number)=>{
        part.position.set(mclRamBase.x-x+dx*d/length,mclRamBase.y-y+dy*d/length,0)
        part.rotation.z=Math.atan2(-dx,dy);part.scale.y=l
      }
      set(tube,sleeveLength*.5,sleeveLength)
      set(rod,(sleeveLength+length)*.5,length-sleeveLength+.005)
    }
  }
  // Each RB22 tip has a stationary shoe on the endplate and a long,
  // moving cheek. The central cylinder remains in view during the flip.
  for(const s of [-1,1]){
    bracket(support,[[2.106,.883],[2.123,.919],[2.178,.982],[2.2,.983],
      [2.202,.967],[2.158,.914],[2.143,.883]],s*.546,.012,carbon)
    bracket(arm,[[2.181,.976],[2.196,.979],[2.22,.919],[2.236,.907],
      [2.206,.9],[2.199,.911]],s*.528,.007,carbon)
    bearing(support,x,y,s*.542,.013,.038,sleeve)
    bearing(support,x,y,s*.523,.007,.005,metal)
    bearing(arm,2.215,.906,s*.528,.004,.012,metal)
  }
  bearing(support,ramBase.x,ramBase.y,0,.010,.041,sleeve)
  const seat=rodJoint(0)
  bearing(arm,seat.x,seat.y,0,.008,.026,sleeve)
  const body=new T.Mesh(new T.CylinderGeometry(.008,.01,.074,18),sleeve)
  const rod=new T.Mesh(new T.CylinderGeometry(.004,.004,.072,16),metal)
  const ring=new T.Mesh(new T.CylinderGeometry(.009,.009,.006,18),metal)
  body.name='rb22-cylinder';rod.name='rb22-piston'
  support.add(body,rod,ring)
  return (flip:boolean,turn:number)=>{
    arm.visible=support.visible=flip
    if(!flip)return
    const tip=rodJoint(turn),dx=tip.x-ramBase.x,dy=tip.y-ramBase.y
    const length=Math.hypot(dx,dy)
    const set=(part:T.Mesh,d:number)=>{
      part.position.set(ramBase.x-x+dx*d/length,ramBase.y-y+dy*d/length,0)
      part.rotation.z=Math.atan2(-dx,dy)
    }
    set(body,.037);set(rod,length-.036);set(ring,.071)
  }
}
