import * as T from 'three'
import type {Bench} from './bench'
import type {Car} from './car'
import {DrivePath} from './drive-path'

export class Practice {
  private offset={value:new T.Vector2()}
  private ground=new T.Mesh(new T.PlaneGeometry(190,190),new T.ShaderMaterial({
    uniforms:{offset:this.offset},transparent:true,depthWrite:false,
    vertexShader:`varying vec3 ground;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        ground=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec3 ground;
      uniform vec2 offset;
      float line(float d,float width){
        float edge=max(fwidth(d),.012);
        return 1.-smoothstep(width-edge,width+edge,d);
      }
      void main(){
        vec2 p=ground.xz+offset;
        vec2 tile=mod(p,96.);
        vec2 crossRoad=abs(mod(p+48.,96.)-48.);
        float lane=min(crossRoad.x,crossRoad.y);
        float along=crossRoad.x<crossRoad.y?p.y:p.x;
        float skidpad=length(tile-48.);
        float curve=abs(skidpad-29.);
        float width=min(lane,curve);
        float asphalt=1.-smoothstep(5.85,6.05,width);
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
        vec3 color=mix(vec3(.021,.029,.042),vec3(.045,.052,.062),asphalt);
        float sheen=pow(max(0.,cos(p.x*.39)*cos(p.y*.39)),6.);
        color*=.88+.17*noise+.45*sheen;
        color*=1.-.18*exp(-pow(abs(width-1.)*1.65,2.));
        float curb=line(abs(width-5.17),.34);
        float stripe=lane<curve?fract(along/3.):fract(atan(tile.y-48.,tile.x-48.)*9.5493);
        float crossing=max(crossRoad.x,crossRoad.y);
        float edges=line(abs(width-4.7),.065);
        float centre=line(width,.045)*(1.-smoothstep(.98,1.02,mod(abs(along),12.)));
        if(curve<lane)centre=line(width,.055)*step(.54,stripe);
        color=mix(color,vec3(.58,.64,.69),max(edges,centre));
        color=mix(color,mix(vec3(.53,.047,.068),vec3(.45),step(.5,stripe)),curb);
        float joints=line(abs(mod(p.x+4.,8.)-4.),.024)+line(abs(mod(p.y+4.,8.)-4.),.024);
        color+=vec3(.023,.029,.04)*min(1.,joints)*(1.-asphalt);
        float marker=line(abs(mod(along+12.,24.)-12.),.14)*line(abs(lane-4.06),.36);
        color=mix(color,vec3(.8,.48,.09),marker*step(6.,crossing));
        float rim=line(abs(skidpad-38.),.07)+line(abs(skidpad-39.),.03);
        color+=vec3(.14,.08,.015)*rim;
        float spots=line(abs(mod(along+3.,6.)-3.),.095)*line(abs(lane-5.72),.08);
        color+=vec3(1.5,1.8,2.)*spots;
        float fade=1.-smoothstep(40.,83.,length(ground.xz));
        gl_FragColor=vec4(color,fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  // The ceiling is seen from the seat and low trackside cameras only.
  private ceiling=new T.Mesh(new T.PlaneGeometry(180,180),new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,
    uniforms:{offset:this.offset},
    vertexShader:`varying vec3 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec3 world;
      uniform vec2 offset;
      void main(){
        vec2 grid=abs(mod(world.xz+offset+6.,12.)-6.);
        float beam=min(grid.x,grid.y);
        float rail=min(abs(grid.x-3.),abs(grid.y-3.));
        float glow=exp(-rail*3.8);
        float panel=(1.-smoothstep(.07,.14,rail))*smoothstep(.5,.62,beam);
        vec3 base=mix(vec3(.008,.012,.021),vec3(.022,.033,.049),smoothstep(.1,.24,beam));
        vec3 light=vec3(.62,.79,1.)*(glow*.24+panel*1.7);
        gl_FragColor=vec4(base+light,1.-smoothstep(26.,76.,length(world.xz)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  readonly path:DrivePath
  private rear:number
  private trace:{x:number,z:number}[]=[]
  private map=document.createElement('canvas')
  private context=this.map.getContext('2d')!
  private lastDraw=-1
  constructor(private car:Car){
    const front=car.specimen('front-wheels')!.center.x
    const rear=car.specimen('rear-wheels')!.center.x
    this.path=new DrivePath(rear-front,rear)
    this.rear=rear
    this.map.width=this.map.height=240
    this.map.className='course-map'
    this.map.setAttribute('aria-hidden','true')
    this.ground.rotation.x=-Math.PI/2
    this.ground.position.y=-.009
    this.ground.renderOrder=-7
    this.ground.visible=false
    this.ceiling.rotation.x=-Math.PI/2
    this.ceiling.position.y=6.4
    this.ceiling.renderOrder=-8
    car.root.parent!.add(this.ground,this.ceiling)
  }
  attach(parent:HTMLElement){
    parent.append(this.map)
    this.drawMap()
  }
  private drawMap(){
    const ctx=this.context
    const {x,z,heading}=this.path
    ctx.setTransform(1,0,0,1,120,120)
    ctx.clearRect(-120,-120,240,240)
    ctx.fillStyle='rgba(8,13,20,.87)'
    ctx.fillRect(-120,-120,240,240)
    // Fixed north, 120-metre window. The map shares the ground's 96 m tile.
    const north=Math.floor(x/96)*96,east=Math.floor(z/96)*96
    const px=(lateral:number)=>2*(z-lateral),py=(forward:number)=>2*(forward-x)
    ctx.beginPath()
    for(const shift of [0,96]){
      ctx.moveTo(-120,py(north+shift));ctx.lineTo(120,py(north+shift))
      ctx.moveTo(px(east+shift),-120);ctx.lineTo(px(east+shift),120)
    }
    for(const dx of [-48,48,144])for(const dz of [-48,48,144]){
      ctx.moveTo(px(east+dz)+58,py(north+dx))
      ctx.arc(px(east+dz),py(north+dx),58,0,2*Math.PI)
    }
    ctx.lineWidth=21;ctx.strokeStyle='#404955';ctx.stroke()
    ctx.lineWidth=1;ctx.strokeStyle='#a6afbd';ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([])
    ctx.beginPath()
    for(const sample of this.trace)ctx.lineTo(px(sample.z),py(sample.x))
    ctx.lineTo(0,0);ctx.lineWidth=3.6;ctx.strokeStyle='#ff5761';ctx.stroke()
    ctx.rotate(-heading)
    ctx.beginPath()
    ctx.moveTo(0,-16);ctx.lineTo(11,12);ctx.lineTo(0,7);ctx.lineTo(-11,12);ctx.closePath()
    ctx.lineWidth=4;ctx.strokeStyle='#10141a';ctx.stroke()
    ctx.fillStyle='white';ctx.fill()
    this.lastDraw=performance.now()
  }
  get heading(){
    const degrees=Math.round(-this.path.heading*180/Math.PI)
    return (degrees+360)%360
  }
  step({speed,dynamics:d}:Bench){
    if(!d.frontDistance&&!d.rearDistance)return
    for(const {pivot,spin,radius} of this.car.wheels){
      const {x,z}=pivot.position
      const forward=(x<0?d.frontDistance:d.rearDistance)-z*d.rotation
      const offset=this.rear-this.path.wheelbase*.46-x
      const side=d.cross+offset*d.rotation
      // Only the projection along the rolling direction spins a wheel.
      const arc=forward*Math.cos(pivot.rotation.y)+side*Math.sin(pivot.rotation.y)
      spin.rotation.z=(spin.rotation.z+arc/radius)%(2*Math.PI)
    }
    this.offset.value.set(this.path.x%96,this.path.z%96)
    const {x,z}=this.path,last=this.trace.at(-1)
    if(!last||Math.hypot(x-last.x,z-last.z)>.5){
      this.trace.push({x,z})
      if(this.trace.length>180)this.trace.shift()
    }
    if(speed===0||performance.now()-this.lastDraw>50)this.drawMap()
  }
  show(visible:boolean){
    this.ground.visible=this.ceiling.visible=visible
    this.car.root.rotation.y=visible?this.path.heading:0
  }
  reset(){
    this.path.reset()
    this.trace=[]
    this.drawMap()
    this.offset.value.set(0,0)
    this.car.root.rotation.y=0
  }
  dispose(){
    this.car.root.rotation.y=0
    this.map.remove()
    this.ceiling.removeFromParent()
    this.ceiling.geometry.dispose()
    this.ceiling.material.dispose()
    this.ground.removeFromParent()
    this.ground.geometry.dispose()
    this.ground.material.dispose()
  }
}
