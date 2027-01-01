import * as T from 'three'
import type {Studio} from './studio'
import type {Car} from './car'

// Each glass is a separate mesh. Some models use a metal finish on the
// insert, and the Williams also has a painted housing named mirror_paint.
export const isGlass=(name:string)=>/^(?:metal_satin|mirrors\.002|mirror_left|\w+_mirror(?:[lr]|_left|_right)?(?:\.\d+)?)$/i.test(name)

function mirror(studio:Studio,car:Car,mesh:T.Mesh){
  // Project in the car's local coordinates. The source atlas UVs refer to
  // baked paint, and the two halves may have different object transforms.
  const matrix=new T.Matrix4().copy(car.root.matrixWorld).invert().multiply(mesh.matrixWorld)
  const glass=mesh.geometry.clone()
  const pos=glass.getAttribute('position'),point=new T.Vector3()
  const bounds=new T.Box3()
  for(let i=0;i<pos.count;i++)bounds.expandByPoint(point.fromBufferAttribute(pos,i).applyMatrix4(matrix))
  const center=bounds.getCenter(new T.Vector3()),side=Math.sign(center.z)
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2)
  for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i).applyMatrix4(matrix)
    bounds.getParameter(point,point)
    uv.setXY(i,point.z,point.y)
  }
  glass.setAttribute('uv',uv)
  const target=new T.WebGLRenderTarget(384,112)
  const material=new T.MeshBasicMaterial({map:target.texture,side:T.DoubleSide,fog:false})
  const face=new T.Mesh(glass,material)
  face.matrix.copy(mesh.matrix)
  face.matrixAutoUpdate=false
  const visible=mesh.visible
  mesh.visible=false
  mesh.parent!.add(face)
  const rear=new T.PerspectiveCamera(25,target.width/target.height,.05,880)
  const aim=new T.Vector3()
  // A magnified second view of the same texture helps when the physical
  // mirrors fall outside the forward field of view on narrow displays.
  const plane=new T.PlaneGeometry()
  const hud=new T.Mesh(plane,new T.MeshBasicMaterial({map:target.texture,transparent:true,depthWrite:false,depthTest:false,fog:false}))
  const rim=new T.Mesh(plane,new T.MeshBasicMaterial({color:0x10141b,transparent:true,depthWrite:false,depthTest:false,fog:false}))
  rim.renderOrder=999
  hud.renderOrder=1000
  studio.scene.add(hud,rim)
  return {
    hide(){hud.visible=rim.visible=false},
    render(){
      car.root.localToWorld(rear.position.copy(center))
      aim.copy(center)
      aim.x+=1;aim.y-=.048;aim.z+=side*.26
      rear.lookAt(car.root.localToWorld(aim))
      studio.renderer.setRenderTarget(target)
      studio.renderer.clear()
      studio.renderer.render(studio.scene,rear)
    },
    monitor(cam:T.PerspectiveCamera,show:boolean){
      hud.visible=rim.visible=show
      if(!show)return
      const w=studio.renderer.domElement.clientWidth,h=w/cam.aspect
      const width=Math.min(w*.202,Math.max(92,h*.37),248),height=width*target.height/target.width
      const scale=.16*Math.tan(cam.fov*Math.PI/360)/h
      hud.position.set(-side*(width/2+3)*scale,(h/2-13-height/2)*scale,-.08)
        .applyQuaternion(cam.quaternion).add(cam.position)
      hud.quaternion.copy(cam.quaternion)
      hud.scale.set(-width*scale,height*scale,1)
      rim.position.copy(hud.position)
      rim.quaternion.copy(cam.quaternion)
      rim.scale.set((width+4)*scale,(height+4)*scale,1)
    },
    dispose(){
      mesh.visible=visible
      face.removeFromParent();hud.removeFromParent();rim.removeFromParent()
      glass.dispose();material.dispose();target.dispose()
      plane.dispose();hud.material.dispose();rim.material.dispose()
    }
  }
}

export class Mirrors {
  private sides:ReturnType<typeof mirror>[]
  private last=-Infinity
  private index=0
  constructor(private studio:Studio,private car:Car){
    car.root.updateWorldMatrix(true,true)
    this.sides=car.meshes.filter(m=>m.userData.part==='mirrors'&&isGlass(m.material.name)).map(m=>mirror(studio,car,m))
  }
  update(cam:T.PerspectiveCamera,show:boolean){
    const s=this.studio,r=s.renderer,root=this.car.root
    const now=performance.now()
    if(this.sides.length&&now-this.last>=15){
      const previous=r.getRenderTarget(),player=root.visible,shadow=s.shadow.visible
      // Only the road, scenery and other cars should appear in the glass.
      // Stagger rear passes to cap the cost of rendering a 22-car field.
      for(const side of this.sides)side.hide()
      root.visible=s.shadow.visible=false
      try{
        if(now-this.last>120)for(const side of this.sides)side.render()
        else this.sides[this.index++%this.sides.length].render()
        this.last=now
      }finally{
        root.visible=player;s.shadow.visible=shadow
        r.setRenderTarget(previous)
      }
    }
    for(const side of this.sides)side.monitor(cam,show)
  }
  dispose(){for(const side of this.sides)side.dispose()}
}
