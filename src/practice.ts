import * as T from 'three'
import type {Bench} from './bench'
import type {Car} from './car'
import {circuitFit,Course,LapTimer,type Route} from './course'
import {autoRange,currentRoute,routeMenu,mapRange} from './route-menu'
import {Road} from './road'
import {Skids} from './skids'
import {t} from './ui'
import type {Duel} from './duel'
import {DrivePath} from './drive-path'
import type {WeatherState} from './race-weather'
import {landGLSL,sunVector,trackLightState,type TrackLight} from './track-visuals'
import {carRailFootprint} from './guardrail-model'
import {driveRubber} from './rubber-finish'

export class Practice {
  private rubberVisible=false
  private road:Road
  private skids:Skids
  get fading(){return this.skids.fading}
  private driving={value:0}
  private wet={value:0}
  private snow={value:0}
  private snowfall={value:0}
  private daylight={value:1}
  private sun={value:sunVector(14)}
  private climate:TrackLight={hour:14,day:1,dusk:0,wet:0,rain:0}
  private sunset={value:0}
  private rainPhase=0
  private snowPhase=0
  private snowGeo=new T.BufferGeometry()
  private snowPositions=new Float32Array(560*3)
  private snowMesh=new T.Points(this.snowGeo,new T.PointsMaterial({color:0xe4eff7,size:.047,sizeAttenuation:true,transparent:true,opacity:0,depthWrite:false}))
  private rainGeo=new T.BufferGeometry()
  private rainPositions=new Float32Array(560*6)
  private rainMesh=new T.LineSegments(this.rainGeo,new T.LineBasicMaterial({color:0x92abb9,transparent:true,opacity:0,depthWrite:false}))
  private rainSeed=Array.from({length:560},(_,i)=>[Math.sin(i*78.233+10)*43758.5453,Math.sin(i*13.94+86)*46229.443,Math.sin(i*37.726)*28659.825].map(x=>x-Math.floor(x)))
  private button=document.createElement('button')
  private label=document.createElement('span')
  private picker?:HTMLDialogElement
  get choosing(){return !!this.picker?.open}
  private offset={value:new T.Vector2()}
  private ground=new T.Mesh(new T.PlaneGeometry(1440,1440),new T.ShaderMaterial({
    uniforms:{offset:this.offset,driving:this.driving,wet:this.wet,snow:this.snow,snowfall:this.snowfall,day:this.daylight,dusk:this.sunset,sun:this.sun},transparent:true,depthWrite:false,
    vertexShader:`varying vec3 ground;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        ground=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec3 ground;
      uniform vec2 offset;
      uniform float driving;
      uniform float wet,snow,snowfall,day,dusk;
      uniform vec3 sun;
      ${landGLSL}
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
        if(driving>.5){
          color=tvGrass(p,day,dusk,wet);
          float meadow=tvNoise(p*.55)*.5+tvNoise(p*2.6)*.3+tvNoise(p*11.)*.2;
          float cover=smoothstep(.15,.72,snow*1.27+meadow*.37-.22);
          vec3 powder=mix(vec3(.045,.065,.10),vec3(.72,.77,.79),day*.85+.12);
          color=mix(color,powder*(.91+meadow*.14),cover);
        }
        if(driving<.5){color*=1.-.31*wet; color+=color*.62*day;}
        float distanceToEye=length(ground.xz);
        color=mix(color,driving>.5?tvHaze(day,dusk,wet):vec3(.046,.065,.097),smoothstep(80.,driving>.5?680.:230.,distanceToEye));
        float fade=1.-smoothstep(620.,716.,distanceToEye);
        gl_FragColor=vec4(color,fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  // A camera-centred backdrop. Keep the indoor lights on the skid pad.
  private ceiling=new T.Mesh(new T.SphereGeometry(775,40,20),new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,
    uniforms:{offset:this.offset,driving:this.driving,wet:this.wet,snow:this.snow,snowfall:this.snowfall,day:this.daylight,dusk:this.sunset,sun:this.sun},
    vertexShader:`varying vec3 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec3 world;
      uniform vec2 offset;
      uniform float driving;
      uniform float wet,snow,snowfall,day,dusk;
      uniform vec3 sun;
      ${landGLSL}
      void main(){
        vec3 ray=normalize(world-cameraPosition);
        vec2 p=ray.xz*6.4/max(.001,ray.y);
        vec2 grid=abs(mod(p+offset+6.,12.)-6.);
        float beam=min(grid.x,grid.y);
        float rail=min(abs(grid.x-3.),abs(grid.y-3.));
        float glow=exp(-rail*3.8);
        float panel=(1.-smoothstep(.07,.14,rail))*smoothstep(.5,.62,beam);
        vec3 base=mix(vec3(.008,.012,.021),vec3(.022,.033,.049),smoothstep(.1,.24,beam));
        vec3 light=vec3(.62,.79,1.)*(glow*.24+panel*1.7);
        if(driving>.5){
          float a=atan(ray.z,ray.x),h=max(0.,ray.y);
          float horizon=exp(-h*7.5);
          float ridge=.034+.014*sin(a*7.)+.007*sin(a*16.+2.)+.003*cos(a*33.);
          float farRidge=ridge+.016+.008*cos(a*5.+2.);
          vec3 sky=mix(vec3(.008,.019,.043),vec3(.16,.23,.35),horizon);
          vec3 clear=mix(vec3(.105,.28,.53),vec3(.51,.62,.70),horizon);
          sky=mix(sky,clear,day);
          sky=mix(sky,mix(vec3(.12,.19,.34),vec3(.75,.38,.18),horizon),dusk*.72);
          // A low frequency, soft cloud layer. Fixed direction coordinates
          // avoid scrolling the sky with floating-world road coordinates.
          vec2 p=ray.xz/(h+.21)*1.26;
          float cloud=tvNoise(p)*.64+tvNoise(p*2.8+3.5)*.27+tvNoise(p*7.2-4.)*.09;
          float over=smoothstep(.32,.69,cloud)*smoothstep(.012,.21,h);
          float storm=max(wet,snowfall*.85);
          vec3 clouds=mix(vec3(.035,.061,.097),vec3(.75,.79,.81),day);
          clouds=mix(clouds,vec3(.68,.42,.25),dusk*.70);
          sky=mix(sky,clouds,over*(.62+.28*storm));
          float solar=max(0.,dot(ray,sun));
          float glare=exp(-48.*(1.-solar))*day*(1.-storm*.88);
          sky+=vec3(1.,.65,.34)*glare*.72;
          sky+=vec3(3.6,3.2,2.3)*smoothstep(.99977,.99995,solar)*day*(1.-storm);
          sky=mix(sky,mix(vec3(.029,.039,.054),mix(vec3(.40,.46,.50),vec3(.54,.57,.59),snowfall),day),storm*.75);
          sky=mix(sky,clouds,over*storm*.25);
          vec3 hills=mix(vec3(.028,.047,.054),vec3(.12,.20,.15),day);
          hills=mix(hills,mix(vec3(.08,.12,.16),vec3(.55,.59,.61),day),snow*.9);
          hills=mix(hills,tvHaze(day,dusk,wet),smoothstep(.0,.055,h)*.52);
          float edge=smoothstep(ridge-.002,ridge+.002,ray.y);
          vec3 distant=mix(hills,tvHaze(day,dusk,wet),.69);
          sky=mix(distant,sky,smoothstep(farRidge-.003,farRidge+.003,ray.y));
          gl_FragColor=vec4(mix(hills,sky,edge),1.);
        }else{
          gl_FragColor=vec4(base+light,1.-smoothstep(50.,155.,length(p)));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  readonly path:DrivePath
  private trace:{x:number,z:number}[]=[]
  private map=document.createElement('canvas')
  private context=this.map.getContext('2d')!
  private lastDraw=-1
  private timer?:LapTimer
  get lapTiming(){return this.onlineMap?.timer??this.duel?.timer??this.timer}
  duel?:Duel
  /** Optional authoritative timing and rival positions for an online session. */
  onlineMap?:{timer:LapTimer,elapsed:()=>number,rivals:()=>readonly {x:number,z:number}[]}
  private lap=document.createElement('i')
  private preview=mapRange(0)
  constructor(private car:Car){
    const front=car.specimen('front-wheels')!.center
    const rear=car.specimen('rear-wheels')!.center
    this.path=new DrivePath(rear.x-front.x,rear.x,Math.abs(front.z)*2,Math.abs(rear.z)*2)
    this.path.railShape=carRailFootprint(car)
    this.map.width=this.map.height=240
    this.button.className='course-map'
    this.button.type='button'
    this.button.append(this.map,this.lap,this.label)
    this.map.setAttribute('aria-hidden','true')
    this.ground.rotation.x=-Math.PI/2
    this.ground.position.y=-.009
    this.ground.renderOrder=-7
    this.ground.visible=false
    this.ceiling.renderOrder=-8
    this.rainGeo.setAttribute('position',new T.BufferAttribute(this.rainPositions,3).setUsage(T.DynamicDrawUsage))
    this.rainMesh.frustumCulled=false;this.rainMesh.visible=false
    this.snowGeo.setAttribute('position',new T.BufferAttribute(this.snowPositions,3).setUsage(T.DynamicDrawUsage))
    this.snowMesh.frustumCulled=false;this.snowMesh.visible=false
    this.snowMesh.material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>','float snowRadius=length(gl_PointCoord-vec2(.5));diffuseColor.a*=1.-smoothstep(.16,.5,snowRadius);\n#include <alphatest_fragment>')}
    car.root.parent!.add(this.ground,this.ceiling,this.rainMesh,this.snowMesh)
    this.road=new Road(car.root.parent!)
    this.skids=new Skids(car.root.parent!)
    this.choose(currentRoute())
  }
  private choose(route:Route){
    this.path.course=route.profile==='pad'?undefined:new Course(route)
    this.driving.value=this.path.course?1:0
    this.road.mesh.visible=!!this.path.course&&this.ground.visible
    this.reset()
    this.routeTitle()
  }
  private routeTitle(){
    const name=this.path.course?.route.design?.name
    this.button.title=t('选择赛道或恢复','Change course or recover')+(name?' · '+name:'')
    this.button.setAttribute('aria-label',this.button.title)
  }
  attach(parent:HTMLElement,reset:()=>void,changed?:(recovered:boolean)=>void){
    parent.append(this.button)
    this.button.title=t('点击更换赛道或回到路面','Change course or recover')
    this.routeTitle()
    this.button.onclick=()=>{
      if(this.choosing)return
      this.picker=routeMenu((route,recover)=>{
        const p=this.path,position=recover?p.course?.locate(p.x,p.z):undefined
        reset()
        if(!recover)this.choose(route)
        else{
          this.reset()
          if(position){
            p.x=position.x;p.z=position.z;p.heading=position.heading
            this.timer?.recover(position.at)
            this.syncRoad()
            this.drawMap()
          }
        }
        changed?.(recover)
      },!this.duel)
    }
    this.drawMap()
  }
  private syncRoad(){
    const {course,x,z}=this.path
    this.offset.value.set(x,z)
    if(course){
      course.update(x)
      this.road.sync(course,x,z)
    }
  }
  private drawCircuit(course:Course,timer:LapTimer){
    const {x,z,heading}=this.path,ctx=this.context
    const fit=circuitFit(course.points,169,94)
    const px=(a:number)=>fit.k*(fit.x-a),py=(b:number)=>fit.k*(fit.z-b)+6
    const time=(seconds:number)=>Math.floor(seconds/60)+'∶'+(Math.floor(seconds%60)).toString().padStart(2,'0')+'.'+Math.floor(seconds*10)%10
    ctx.lineJoin='round';ctx.beginPath()
    for(const p of course.points)ctx.lineTo(px(p.x),py(p.z))
    ctx.lineWidth=12;ctx.strokeStyle='#101820';ctx.stroke()
    ctx.lineWidth=6;ctx.strokeStyle='#d8e8f3';ctx.stroke()
    ctx.beginPath()
    for(const p of course.points){
      if(p.at>timer.progress)break
      ctx.lineTo(px(p.x),py(p.z))
    }
    ctx.strokeStyle=timer.valid?'#82f6d0':'#ff8359';ctx.stroke()
    ctx.fillStyle='#fff';ctx.fillRect(px(0)-2,py(0)-8,4,16)
    const rivals=this.onlineMap?.rivals()??this.duel?.others.map(r=>r.dynamics.path)??[]
    for(const q of rivals){
      ctx.beginPath();ctx.arc(px(q.x),py(q.z),8.5,0,Math.PI*2)
      ctx.lineWidth=4;ctx.strokeStyle='#060d17';ctx.stroke();ctx.fillStyle='#65e3ff';ctx.fill()
    }
    ctx.save();ctx.translate(px(x),py(z));ctx.rotate(-heading)
    ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-10,-10);ctx.lineTo(-6,0);ctx.lineTo(-10,10);ctx.closePath()
    ctx.lineWidth=4;ctx.strokeStyle='#0a0c11';ctx.stroke();ctx.fillStyle='#ff4657';ctx.fill()
    ctx.restore()
    ctx.font='bold 18px Barlow, sans-serif';ctx.textAlign='center'
    ctx.fillStyle=timer.valid?'#a9cfde':'#ff9260'
    ctx.fillText('L'+timer.number+'  /  '+(timer.valid?'S'+timer.sector:t('无效','OUT')),0,-89)
    if(timer.best){ctx.fillStyle='#82f6d0';ctx.fillText('PB '+time(timer.best),0,72)}
    this.lap.textContent=time(this.onlineMap?.elapsed()??timer.elapsed)
    const here=course.locate(x,z)
    this.label.textContent=here.distance>6?t('救援','Recover'):(here.turn>0?'↰ ':'↱ ')+(here.ahead<4?'R'+Math.round(1/Math.abs(here.turn)):Math.round(here.ahead)+' m')
  }
  private drawMap(){
    const ctx=this.context
    const {x,z,heading}=this.path
    ctx.setTransform(1,0,0,1,120,120)
    ctx.clearRect(-120,-120,240,240)
    const course=this.path.course
    this.button.dataset.range=String(Math.round(this.preview))
    const circuit=course&&(this.onlineMap?.timer??this.duel?.timer??this.timer)
    if(circuit&&autoRange()){
      this.lap.hidden=false
      this.drawCircuit(course,circuit)
      this.lastDraw=performance.now()
      return
    }
    this.lap.hidden=true
    const scale=course?159/this.preview:2
    const px=(lateral:number)=>scale*(z-lateral),py=(forward:number)=>scale*(forward-x)
    if(course){
      const here=course.locate(x,z)
      ctx.translate(0,43);ctx.rotate(heading)
      ctx.beginPath()
      for(const p of course.points)ctx.lineTo(px(p.z),py(p.x))
      ctx.lineWidth=11;ctx.strokeStyle='#546676';ctx.stroke()
      ctx.lineWidth=2;ctx.strokeStyle='#b8cfde';ctx.stroke()
      ctx.beginPath()
      for(let i=here.index;i<course.points.length;i++){
        const p=course.points[i]
        if(p.at-here.at>this.preview*1.2)break
        ctx.lineTo(px(p.z),py(p.x))
      }
      ctx.lineWidth=5;ctx.strokeStyle='#83ffe2';ctx.stroke()
      // Range ticks track arc length around bends, not straight-line range.
      let next=100
      for(let i=here.index+1;i<course.points.length&&next<=this.preview;i++){
        const a=course.points[i-1],b=course.points[i]
        if(b.at-here.at<next)continue
        const k=(here.at+next-a.at)/(b.at-a.at)
        ctx.beginPath();ctx.arc(px(a.z+(b.z-a.z)*k),py(a.x+(b.x-a.x)*k),4.3,0,Math.PI*2)
        ctx.fillStyle='#fafcff';ctx.fill()
        next+=100
      }
      if(here.distance>6){
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(px(here.z),py(here.x))
        ctx.lineWidth=3;ctx.strokeStyle='#ffbd65';ctx.stroke()
      }
      this.label.textContent=here.distance>6?t('救援','Recover'):here.ahead<=Math.max(540,this.preview)?
        (here.turn>0?'↰ ':'↱ ')+(here.ahead<4?'R'+Math.round(1/Math.abs(here.turn)):Math.round(here.ahead)+' m'):t('换赛道','Course')
    }else{
      this.label.textContent=t('换赛道','Course')
    // Fixed north, 120-metre window. The map shares the ground's 96 m tile.
    const north=Math.floor(x/96)*96,east=Math.floor(z/96)*96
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
    }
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
  weather(state:WeatherState,dt:number,speed:number,light={hour:14,day:1,dusk:0}){
    this.wet.value=state.water;this.snow.value=state.snow;this.snowfall.value=state.snowfall;this.daylight.value=light.day;this.sunset.value=light.dusk
    Object.assign(this.climate,light,{wet:state.water,rain:state.rain,snow:state.snow,snowfall:state.snowfall});sunVector(light.hour,this.sun.value)
    this.road.weather(state.water,!!this.path.course?.lap,light.day,light.dusk,this.sun.value,state.rain,state.snow)
    this.rainMesh.visible=this.ground.visible&&state.rain>.01
    this.rainMesh.material.opacity=.28*Math.sqrt(state.rain)
    this.snowMesh.visible=this.ground.visible&&state.snowfall>.01
    this.snowMesh.material.opacity=.65*Math.sqrt(state.snowfall)
    if(state.snowfall>.01){
      this.snowPhase+=dt
      const n=Math.max(0,Math.min(this.rainSeed.length,Math.ceil(state.snowfall*this.rainSeed.length)))
      this.snowGeo.setDrawRange(0,n)
      const wrap=(v:number,m:number)=>((v%m)+m)%m
      for(let i=0;i<n;i++){
        const [a,b,c]=this.rainSeed[i],phase=this.snowPhase
        const x=wrap(a*38+phase*(speed/3.6*.64+.8),38)-19
        const y=wrap(c*10-phase*(.65+.5*a),10)
        const z=wrap(b*29+phase*.44+.26*Math.sin(phase*1.8+i),29)-14.5
        this.snowPositions.set([x,y,z],i*3)
      }
      this.snowGeo.attributes.position.needsUpdate=true
    }
    if(state.rain<=.01)return
    this.rainPhase+=dt
    for(let i=0;i<this.rainSeed.length;i++){
      const [a,b,c]=this.rainSeed[i],j=i*6
      const wrap=(v:number,n:number)=>((v%n)+n)%n
      const x=wrap(a*44+this.rainPhase*(speed/3.6*.46+1.9),44)-22,z=wrap(b*30+this.rainPhase*.8,30)-15,y=wrap(c*12-this.rainPhase*10.5,12)
      this.rainPositions.set([x,y,z,x+.052+speed*.0009,y-.32,z+.022],j)
    }
    this.rainGeo.attributes.position.needsUpdate=true
  }
  step(b:Bench,dt:number){
    const {speed,dynamics:d}=b
    if(this.rubberVisible)driveRubber(this.car.wheels,d.tyres,d.water,true,d.snow)
    this.skids.update(b,dt)
    const course=this.path.course
    if(this.timer&&course){
      if(!this.duel&&!this.onlineMap){
        const here=course.locate(this.path.x,this.path.z)
        this.timer.step(here.at,here.distance,dt,speed>0)
      }
      if(performance.now()-this.lastDraw>70)this.drawMap()
    }
    if(!speed&&!d.frontDistance&&!d.rearDistance){
      if(this.preview!==mapRange(0)){this.preview=mapRange(0);this.drawMap()}
      return
    }
    for(const {pivot,spin,radius} of this.car.wheels){
      const {x,z}=pivot.position
      const tyre=d.tyres[(x<0?0:2)+(z>0?0:1)]
      spin.rotation.z=(spin.rotation.z+tyre.travel/radius)%(2*Math.PI)
    }
    this.syncRoad()
    const {x,z}=this.path,last=this.trace.at(-1)
    if(!last||Math.hypot(x-last.x,z-last.z)>.5){
      this.trace.push({x,z})
      if(this.trace.length>180)this.trace.shift()
    }
    this.preview=mapRange(speed)
    if(speed===0||performance.now()-this.lastDraw>50)this.drawMap()
  }
  show(visible:boolean){
    if(visible!==this.rubberVisible){this.rubberVisible=visible;driveRubber(this.car.wheels,undefined,0,visible)}
    this.car.showRacer(visible)
    this.ground.visible=this.ceiling.visible=visible
    this.rainMesh.visible=visible&&this.rainMesh.material.opacity>.01
    this.snowMesh.visible=visible&&this.snowMesh.material.opacity>.01
    this.road.mesh.visible=visible&&!!this.path.course
    const parent=this.car.root.parent
    if(parent){if(this.road.mesh.visible)parent.userData[trackLightState]=this.climate;else if(parent.userData[trackLightState]===this.climate)delete parent.userData[trackLightState]}
    this.skids.show(visible)
    this.button.hidden=!visible
    this.car.root.rotation.y=visible?this.path.heading:0
  }
  checkpoint(){return {trace:this.trace.map(v=>({...v})),spin:this.car.wheels.map(w=>w.spin.rotation.z),rainPhase:this.rainPhase,snowPhase:this.snowPhase,preview:this.preview}}
  restoreCheckpoint(saved:ReturnType<Practice['checkpoint']>){
    this.trace=saved.trace.map(v=>({...v}));this.rainPhase=saved.rainPhase;this.snowPhase=saved.snowPhase;this.preview=saved.preview
    this.car.wheels.forEach((w,i)=>w.spin.rotation.z=saved.spin[i]);this.skids.reset()
    this.car.root.rotation.y=this.path.heading;this.syncRoad();this.drawMap()
  }
  reset(){
    this.skids.reset()
    this.path.reset()
    this.timer=this.path.course?.lap?new LapTimer(this.path.course.lap):undefined
    this.trace=[]
    this.preview=mapRange(0)
    this.drawMap()
    this.syncRoad()
    this.car.root.rotation.y=0
  }
  dispose(){
    this.car.clearRacer()
    this.car.root.rotation.y=0
    this.button.remove()
    if(this.picker?.open)this.picker.close();else this.picker?.remove()
    this.show(false)
    this.road.dispose()
    this.rainMesh.removeFromParent();this.rainGeo.dispose();this.rainMesh.material.dispose()
    this.snowMesh.removeFromParent();this.snowGeo.dispose();this.snowMesh.material.dispose()
    this.skids.dispose()
    this.ceiling.removeFromParent()
    this.ceiling.geometry.dispose()
    this.ceiling.material.dispose()
    this.ground.removeFromParent()
    this.ground.geometry.dispose()
    this.ground.material.dispose()
  }
}
