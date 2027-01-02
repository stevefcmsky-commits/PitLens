import {sound} from './sound'
import * as T from 'three'
import {CloudVolume,noiseVolume,cloudExtent} from './cloud'
import {wakeGuide} from './wake'
import {Transport,velocity} from './transport'
import {Atmosphere} from './atmosphere'
import {RollingRoad,wheelRPM,slowFactors,maxSpeed,maxDensity,defaultDensity} from './rolling'
import type {Studio} from './studio'
import {noiseTexture,smoke,rake} from './smoke'
import {dynamicPressure} from './potential'
import {WindDiagnostics} from './wind-diagnostics'
import {height,depth} from './grid'
import {spacing} from './wind-samples'
import {streamlines} from './wind-lines'
import {$,icon,t,keyButton,level,range,aeroControl} from './ui'

const palette=`
vec3 ramp(float s){
  vec3 cool=mix(vec3(.16,.25,.68),vec3(.17,.82,1.),smoothstep(.25,1.,s));
  vec3 warm=mix(vec3(.24,.94,.88),vec3(1.,.79,.21),smoothstep(1.16,1.66,s));
  return mix(mix(cool,warm,smoothstep(1.,1.22,s)),vec3(1.,.29,.16),smoothstep(1.66,2.12,s));
}`

function speedPlane(transport:Transport,blend:{value:number},phase:{value:number},section:number,full:boolean){
  const mat=new T.ShaderMaterial({
    uniforms:{blend,phase,cornerGrid:transport.cornerGrid,straightGrid:transport.straightGrid,
      section:{value:section},full:{value:Number(full)}},
    side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 point;
      void main(){
        point=position.xy+vec2(0.,1.12);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${velocity}
      ${palette}
      varying vec2 point;
      uniform float phase,section,full;
      void main(){
        float inDomain=step(-4.96,point.x)*step(point.x,5.28);
        vec4 cell=inDomain>.5?flowAt(vec3(point,section)):vec4(1.,0.,0.,1.);
        float x=point.x;
        float rate=length(cell.xyz);
        float fade=1.-smoothstep(28.,32.,abs(x));
        fade*=1.-smoothstep(1.5,2.18,point.y);
        fade*=smoothstep(.12,.7,cell.w);
        if(fade<.002)discard;
        vec2 grid=point/.185;
        vec2 centre=floor(grid)+.5;
        vec2 dir=inDomain>.5?flowAt(vec3(centre*.185,section)).xy:vec2(1.,0.);
        float speed=length(dir);
        dir/=max(.0001,speed);
        vec2 r=grid-centre;
        vec2 q=vec2(dot(r,dir),dot(r,vec2(-dir.y,dir.x)));
        float detail=fwidth(q.y)*.55;
        float head=abs(abs(q.y)+q.x-.33);
        float arrow=(1.-smoothstep(.026,.039+detail,head))*step(.17,q.x)*step(q.x,.36);
        float shaft=(1.-smoothstep(.018,.03+detail,abs(q.y)))*step(-.31,q.x)*step(q.x,.32);
        float pulse=.7+.3*cos(6.283*(q.x*.66-phase*.7*speed));
        float glyph=max(arrow,shaft)*pulse*smoothstep(.015,.09,speed);
        vec3 tint=mix(ramp(rate),vec3(1.,.36,.49),smoothstep(.02,.075,-cell.x));
        float wash=(1.-full)*(.17+.45*min(abs(rate-1.)*2.,1.));
        // Only the computed domain receives a coloured velocity ratio.
        // Outside it use subdued dashed free-stream direction guides, never
        // a claim of measured wake velocity beyond the solver boundary.
        float guide=(.34+.18*(.5+.5*cos(6.283*(centre.x*.167-phase*.20))))*glyph;
        float numericEdge=inDomain*smoothstep(0.,.54,min(x+4.96,5.28-x));
        vec3 color=mix(vec3(.49,.63,.69),mix(tint,vec3(1.),glyph*.48),numericEdge);
        gl_FragColor=vec4(color,fade*mix(guide,max(glyph,wash),numericEdge));
      }`
  })
  mat.forceSinglePass=true
  const layer=new T.Mesh(new T.PlaneGeometry(cloudExtent*2,2.24),mat)
  layer.position.set(0,1.12,full?section:1.026)
  return layer
}
export class Tunnel{
  speed=240
  private effect=1
  private mist?:CloudVolume
  private flow=new Atmosphere()
  private transport?:Transport
  private guide?:ReturnType<typeof wakeGuide>
  private probeTexture=new T.DataTexture(new Uint8Array(2*depth*height*4),2*depth,height)
  private probe=new T.Mesh(new T.PlaneGeometry(2*depth*spacing,height*spacing),
    new T.MeshBasicMaterial({map:this.probeTexture,side:T.DoubleSide,transparent:true,opacity:.42,
      depthWrite:false,toneMapped:false}))
  private diagnostics=new WindDiagnostics((data,x,on)=>{
    this.probe.visible=on
    if(on){
      this.probeTexture.image.data.set(data)
      this.probeTexture.needsUpdate=true
      this.probe.position.x=x
    }
    this.studio.changed=true
  })
  private inspectWing={value:0}
  get wake(){return !!this.inspectWing.value}
  private set wake(on:boolean){this.inspectWing.value=Number(on)}
  private supply={value:new T.DataTexture(this.flow.profile,this.flow.profile.length,1,T.RedFormat)}
  private uploaded=-1
  private meterTime=0
  private updateMeter=()=>{}
  private road=new RollingRoad()
  private mistStrength={value:0}
  private get white(){return this.effect!==0}
  failed=false
  private density={value:defaultDensity/100}
  private pace=1
  private get slowFactor(){return slowFactors[this.pace]}
  private noiseMap={value:noiseTexture()}
  private turbulence=noiseVolume()
  band=-1
  private phase=this.flow.phase
  group=new T.Group()
  blend={value:0}
  private get solutions(){return this.studio.car.fields}
  get settings(){
    return {airspeed:this.speed,pace:this.pace,density:Math.round(this.density.value*100),band:this.band,colours:!this.white,
      wake:this.wake,fan:this.flow.fan,fog:this.flow.fog,thin:this.effect===2}
  }
  configure(airspeed=240,density=defaultDensity,band=-1,colours=false,fan=true,fog=true,thin=false,pace=1,wake=false){
    this.pace=Math.round(pace)
    this.speed=Math.round(airspeed/5)*5
    this.density.value=Math.round(density/5)/20
    this.flow.set(fan,fog,this.speed)
    this.transport?.reset()
    if(this.wake&&!wake)this.studio.setView('side')
    this.wake=wake
    if(this.wake)this.focusWake()
    const effect=colours?0:thin?2:1
    const same=this.effect===effect&&Math.round(band)===this.band
    this.effect=effect
    this.band=Math.round(band)
    if(!same)this.draw()
    this.studio.changed=true
    this.render()
    if(this.wake)this.revealKey()
  }
  constructor(public studio:Studio){
    this.supply.value.minFilter=this.supply.value.magFilter=T.LinearFilter
    this.probe.rotation.y=Math.PI/2
    this.probe.position.y=height*spacing/2
    this.probeTexture.colorSpace=T.SRGBColorSpace
    this.probeTexture.minFilter=this.probeTexture.magFilter=T.NearestFilter
    this.probe.visible=false
    studio.scene.add(this.group,this.probe)
    studio.windVolumeRender=()=>{
      if(this.group.visible)this.mist?.render(studio.renderer,studio.scene,studio.camera,studio.flowTier,[this.probe,...(this.guide?[this.guide]:[])])
    }
    this.changeCar()
  }
  private focusWake(){
    this.studio.setView('side')
    Object.assign(this.studio.desired,{x:2.11,y:.53,yaw:.38,elevation:.29,zoom:3.58})
  }
  private revealKey(){
    $('#wake-key')?.scrollIntoView({block:'nearest'})
  }
  setWake(on:boolean){
    this.wake=on
    if(on)this.focusWake()
    else this.studio.setView('side')
    $('#wake-compare')?.setAttribute('aria-pressed',String(on))
    const key=$('#wake-key')
    if(key)key.hidden=!on
    if(on)this.revealKey()
    this.studio.changed=true
  }
  private removeGuide(){
    if(!this.guide)return
    this.studio.scene.remove(this.guide)
    this.guide.geometry.dispose()
    this.guide.material.dispose()
    this.guide=undefined
  }
  changeCar(){
    this.removeGuide()
    if(this.solutions){
      this.guide=wakeGuide(this.solutions,this.blend)
      this.studio.scene.add(this.guide)
    }
    this.road=new RollingRoad(matchMedia('(prefers-reduced-motion: reduce)').matches)
    this.studio.car.root.position.x=this.studio.shadow.position.x=this.road.x
    this.transport?.dispose()
    const grid=this.studio.car.grid
    this.diagnostics.setData(grid,this.solutions,this.studio.car.team.id)
    this.transport=grid?new Transport(this.studio.renderer,grid,this.blend,this.flow):undefined
    this.failed=!this.solutions||!grid
    this.blend.value=this.studio.aero
    this.draw()
    this.status()
  }
  reset(){
    this.mist?.dispose()
    this.mist=undefined
    for(const m of [...this.group.children] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>[]){
      if(m instanceof T.InstancedMesh)m.dispose()
      m.material.dispose();m.geometry.dispose();this.group.remove(m)
    }
  }
  draw(){
    this.reset()
    if(!this.solutions)return
    const [fields,straight]=this.solutions
    if(this.white){
      const nozzles:number[][]=[]
      const {age,air}=this.flow
      const inputs={phase:this.phase,blend:this.blend,density:this.density,noiseMap:this.noiseMap,age,air,opacity:this.mistStrength,supply:this.supply}
      if(this.effect===1){
        if(this.transport){
          this.mist=new CloudVolume(this.transport.parcels,this.band,inputs,this.turbulence,this.inspectWing)
          this.group.add(this.mist.mesh)
        }
        this.studio.changed=true
        return
      }
      const grid=this.studio.car.grid
      if(grid){
        for(const line of streamlines(grid,this.band,this.blend,this.phase,this.density,this.mistStrength))this.group.add(line)
        this.studio.changed=true
        return
      }
      const emit=(i:number,z:number,which:number[],strength:number)=>{
        const paths=fields[i].paths
        this.group.add(smoke(paths,straight[i].paths,z,which,strength,inputs))
        for(const k of which)nozzles.push([paths[k][26][1],z])
      }
      if(this.band<0){
        emit(0,0,[1,3,5,7,9,11,13],.91)
        for(const sign of [-1,1]){
          emit(1,.42*sign,[4,6,8,10,12],sign>0?.68:.43)
          emit(2,.8*sign,[2,5,7,9,11],sign>0?.72:.39)
        }
      }else emit(this.band,[.038,.419,.808][this.band],[1,3,4,5,6,7,8,9,10,11,12,13],1)
      this.group.add(rake(nozzles))
    }else if(this.transport){
      const slices=this.band<0?[0,.405,-.405,.81,-.81]:[[0,.405,.81][this.band]]
      for(const section of slices)this.group.add(speedPlane(this.transport,this.blend,this.phase,section,this.band<0))
    }
    this.studio.changed=true
  }
  status(){
    const status=$('#wind-status')
    if(status)status.textContent=this.failed?t('流场不可用','Flow unavailable'):this.solutions?t('流场就绪','Flow ready'):t('计算截面…','Solving…')
  }
  render(){
    const options=[['整车','Full car'],['中轴','Centre'],['侧箱','Sidepod'],['车轮','Wheels']]
    $('#panel').innerHTML=`<div class="panel-inner wind-panel">
      <div class="panel-title"><h2>${t('虚拟风洞','Wind tunnel')}</h2>${keyButton('close',t('返回展厅','Showroom'),'X')}</div>
      <div class="switch wind-mode">
        <button data-smoke="1" aria-pressed="${this.effect===1}">${icon('Cloud',16)} ${t('云雾','Clouds')}</button>
        <button data-smoke="2" aria-pressed="${this.effect===2}">${icon('Wind',16)} ${t('3D 流线','3D lines')}</button>
        <button data-smoke="0" aria-pressed="${!this.white}">${icon('Layers',16)} ${t('速度场','Speed field')}</button>
      </div>
      <div class="wind-power">
        ${this.white?`<button class="soft" id="fog-toggle">${icon(this.effect===2?'Wind':'Cloud',17)} ${this.effect===2?t('流线','Lines'):t('烟雾','Smoke')}<span></span></button>`:''}
        <button class="soft" id="fan-toggle">${icon('Fan',17)} ${t('送风','Fan')}<span></span></button>
        <button class="soft" id="pause-flow"></button>
      </div>
      <div class="flow-info"><span id="wind-status"></span><span id="air-state" aria-live="polite"></span></div>
      ${this.studio.car.grid?`<button class="wind-data-jump" id="wind-data-jump">${icon('Layers',14)} ${t('数值流场测量与图表','Flow diagnostics & plots')} ${icon('ChevronDown',14)}</button>`:''}
      ${this.white?`<div class="smoke-options">${range('density',this.effect===2?t('流线可见度','Line visibility'):t('烟雾浓度','Smoke density'),15,maxDensity,Math.round(this.density.value*100),'%',5)}</div>`:''}
      <div class="readout"><span class="eyebrow">${t('来流动压','Free-stream dynamic pressure')}</span>
        <strong id="pressure"></strong> <span id="pressure-unit">kPa</span><small>ρ = 1.225 kg/m³</small>
      </div>
      <div id="coast" hidden><div><span>${t('余风','Coast')}</span><b id="moving-air"></b>
        <span>${t('剩余动能','Energy left')}</span><b id="energy"></b></div>
        <div class="energy-bar"><i></i></div></div>
      ${range('speed',t('来流速度','Air speed'),40,maxSpeed,this.speed,' km/h',5)}
      <div class="wheel-rate"><span>${t('等效前轮转速','Front wheel estimate')}</span><b id="wheel-speed"></b></div>
      <div class="pace"><span>${t('播放速度','Playback')}</span><div class="switch">
        ${[['慢放','Slow'],['标准','Normal'],['高速','Fast']].map(([zh,eng],i)=>`<button data-pace="${i}" aria-pressed="${i===this.pace}">${t(zh,eng)}</button>`).join('')}
      </div></div>
      <div class="settings">${aeroControl(this.studio.targetAero,
        `<button id="wake-compare" aria-pressed="${this.wake}" ${this.failed?'disabled':''}>${icon('Focus',15)}${t('尾翼对比','Compare wake')}</button>`)}
        <div id="wake-key" ${this.wake?'':'hidden'}>
          <span>${t('当前翼位','Current')}</span><span>${t('另一翼位','Other setting')}</span>
          <small>${t('送风时显示中轴流线。暂停后切换翼位，可对比同一时刻。','Centre lines appear with the fan on. Pause to compare wing settings at the same instant.')}</small>
        </div>
        <div class="label">${t('纵向截面','Longitudinal section')}</div><div class="switch section">
        ${options.map(([zh,eng],i)=>`<button data-band="${i-1}" aria-pressed="${this.band===i-1}">${t(zh,eng)}</button>`).join('')}</div>
      </div>
      ${this.diagnostics.html()}
      ${this.effect===2?`<p class="note">${t('实线是计算域内三维速度场的积分曲线；灰色虚线只示意来流与出口方向，阻塞或停止的流线不会向后延伸。移动亮点表示方向。','Solid lines integrate the 3D endpoint velocity fields. Subdued dashed continuations indicate only inlet/outlet direction; stopped traces are not continued. Moving highlights indicate direction.')}</p>`:this.white?`<p class="note">${t('关风后，余风逐渐减弱，白雾留在车旁。送风时重新开雾，新雾从车头进入，残雾继续向车尾排出。暂停可定格画面。','Air coasts to a stop when the fan is off. With the fan on, new smoke enters at the nose while older smoke moves aft. Pause to freeze motion.')}</p>
        `:`<div class="legend"><div class="label">${t('局部速度 / 来流速度','Local speed / air speed')}</div><div class="spectrum"></div><div class="scale"><span>0</span><span>0.5</span><span>1.0</span><span>1.5</span><span>2.0+</span></div><p class="note">${t('箭头表示截面内的流向，粉红色为向车头回流。计算域外的灰色虚线箭头仅示意进出口方向，不对应速度测量值。','Arrows show in-plane direction. Pink indicates flow towards the nose. Muted dashed arrows outside the computed domain only indicate the inlet/outlet direction.')}</p></div>`}
      <p class="note">${t('动能按关风瞬间的来流动能归一。转速按当前风速和模型前轮半径估算，假设轮胎无滑移。轮动与气流均放慢','Energy is relative to the instant of cutoff. RPM uses current air speed and model radius with no slip. Wheel and flow animations are slowed')} <span id="slow-factor">${this.slowFactor}</span> ${t('倍。慢放会同时拉长滑行时间。','times. Slow playback also stretches the coast.')}</p>
      <p class="note">${t('云雾沿每条视线积分连续三维示踪密度，用赛车真实深度裁切遮挡。数值域外仅延续边界示踪效果，并非新增求解数据。','Clouds integrate a continuous 3D tracer density along each camera ray, clipped by the opaque car depth. Outside the computed domain, fog visually continues the boundary tracer; no additional flow is solved.')}</p>
      <p class="note">${t('云雾与速度场使用同一套三维格子玻尔兹曼数据。两种翼位分别预计算，切换时插值。车身半模网格 256 × 72 × 56，浏览器采样间距 8 cm。','Clouds and speed map use two precomputed 3D lattice Boltzmann fields, interpolated by wing position. Half-domain grid 256 × 72 × 56, displayed at 8 cm spacing.')}</p>
      <p class="note">${t('三维流线积分离线速度场，翼位切换时淡出；尾翼导流线使用二维势流。低雷诺数、对称、滑移地面与固定车轮限制精度。风机惯性损耗为示意，不能预测真实气动力。','3D lines integrate the delivered endpoint velocity grids; they fade during wing movement. Wing guides use 2D potential flow. Coast losses are illustrative. Low Reynolds number, symmetry, slip floor and fixed wheels limit accuracy. No real force predictions.')}</p>
    </div>`
    const flow=this.flow
    const stateLabel=$('#air-state'),rpm=$('#wheel-speed'),pressure=$('#pressure'),unit=$('#pressure-unit')
    const coast=$('#coast'),wind=$('#moving-air'),energy=$('#energy'),bar=$('.energy-bar i')
    const meter=()=>{
      coast.hidden=flow.fan||flow.speed===0
      if(!coast.hidden){
        wind.textContent=(flow.speed<.1?'< 0.1':flow.speed.toFixed(1))+' km/h'
        const pct=100*flow.energy
        energy.textContent=pct<.01?'< 0.01%':pct.toFixed(pct<1?2:1)+'%'
        bar.style.transform='scaleX('+flow.energy+')'
      }
      const state=status()
      if(stateLabel.textContent!==state)stateLabel.textContent=state
      rpm.textContent=Math.round(wheelRPM(flow.speed,this.studio.car.frontRadius))+' rpm'
      const q=dynamicPressure(flow.speed)
      const small=q>0&&q<50
      unit.textContent=small?'Pa':'kPa'
      pressure.textContent=small?(q<.01?'< 0.01':q.toFixed(2)):(q/1000).toFixed(2)
    }
    const switches=()=>{
      const mark=(id:string,on:boolean)=>{
        const btn=$(id)
        btn.setAttribute('aria-pressed',String(on))
        btn.querySelector('span')!.textContent=on?t('开','On'):t('关','Off')
      }
      if(this.white)mark('#fog-toggle',flow.fog)
      mark('#fan-toggle',flow.fan)
      $('#speed').parentElement!.querySelector('span')!.textContent=flow.fan?t('来流速度','Air speed'):t('预设风速','Fan setting')
      $('#pause-flow').innerHTML=flow.paused?icon('Play',15)+t('继续','Play'):icon('Pause',15)+t('暂停','Pause')
      $('#pause-flow').setAttribute('aria-pressed',String(flow.paused))
      meter()
      this.studio.changed=true
    }
    this.updateMeter=meter
    const status=()=>flow.paused?t('已定格','Paused'):
        flow.changing?(flow.fan?t('风速上升中','Fan accelerating'):t('余风减速中','Coasting')):
        !this.white?(flow.fan?t('显示速度比','Velocity ratio'):t('送风已关','Fan off')):
        this.effect===2?(flow.fog&&flow.speed>0?t('三维端点流线','3D endpoint streamlines'):t('流线隐藏','Lines hidden')):
        flow.fog?(flow.fan?t('持续供雾 · 顺风流动','Smoke flowing'):t('无风 · 白雾留驻','Still air · smoke stays')):
        flow.fan?t('仅送风 · 停止供雾','Fan only'):t('白雾与送风已关','Both off')
    $('#fan-toggle').onclick=()=>{flow.fan=!flow.fan;switches()}
    if(this.white)$('#fog-toggle').onclick=()=>{flow.toggleFog();switches()}
    $('#pause-flow').onclick=()=>{flow.paused=!flow.paused;switches()}
    document.querySelectorAll<HTMLButtonElement>('[data-smoke]').forEach(b=>b.onclick=()=>{
      const effect=Number(b.dataset.smoke)
      if(this.effect===effect)return
      this.effect=effect
      if(!this.white&&this.band===-1)this.band=0
      this.draw();this.render()
    })
    if(this.white)$('#density').oninput=e=>{
      const el=e.target as HTMLInputElement
      level(el,'%');this.density.value=el.valueAsNumber/100;this.studio.changed=true
    }
    const paceButtons=document.querySelectorAll<HTMLButtonElement>('[data-pace]')
    paceButtons.forEach((button,i)=>button.onclick=()=>{
      this.pace=i
      paceButtons.forEach(el=>el.setAttribute('aria-pressed',String(button===el)))
      $('#slow-factor').textContent=String(this.slowFactor)
    })
    $('#speed').oninput=e=>{
      const el=e.target as HTMLInputElement
      level(el,' km/h');this.speed=el.valueAsNumber;flow.selectSpeed(this.speed);meter()
    }
    document.querySelectorAll<HTMLButtonElement>('[data-band]').forEach(b=>b.onclick=()=>{
      if(this.band===Number(b.dataset.band))return
      this.band=Number(b.dataset.band)
      document.querySelectorAll('[data-band]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)))
      this.draw()
    })
    switches();this.status()
    this.diagnostics.mount(this.studio.aero,this.flow.speed)
    const jump=$('#wind-data-jump')
    if(jump)jump.onclick=()=>{
      const section=$<HTMLDetailsElement>('#wind-diagnostics')
      section.open=true
      section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    }
  }
  tick(dt:number){
    this.blend.value=this.studio.aero
    const visible=this.group.visible
    const wasChanging=this.flow.changing
    const start=this.phase.value
    this.flow.step(dt,this.speed,this.slowFactor)
    this.diagnostics.update(this.blend.value,this.flow.speed)
    sound.wind(this.flow.paused?0:this.flow.speed)
    // Keep existing fog moving when switching between the three views.
    this.transport?.step(dt,this.phase.value-start)
    if(this.uploaded!==this.flow.revision){
      this.uploaded=this.flow.revision
      this.supply.value.needsUpdate=true
    }
    if(!this.flow.paused&&wasChanging){
      this.meterTime+=dt
      if(this.meterTime>=.075||!this.flow.changing){this.updateMeter();this.meterTime=0}
    }
    const showGuide=this.wake&&this.road.ready&&this.flow.speed>0&&this.studio.explode<.015
    if(this.guide&&showGuide!==this.guide.visible){
      this.guide.visible=showGuide
      this.studio.changed=true
    }
    const rolling=!this.flow.paused&&this.road.step(dt,this.flow.speed,this.slowFactor)
    const car=this.studio.car
    this.studio.shadow.position.x=car.root.position.x=this.road.x
    car.roll(this.road.travel)
    const strength=this.effect===1?this.transport?.strength??0:this.effect===2?this.flow.opacity.value*Math.min(1,this.flow.speed/40):this.flow.opacity.value
    this.mistStrength.value=strength*this.road.settled
    this.group.visible=this.studio.explode<.015&&(this.white?strength>0:this.road.ready&&this.flow.speed>0)
    return rolling||visible!==this.group.visible||!!this.solutions&&this.group.visible&&!this.flow.paused
  }
  dispose(){
    sound.wind(0)
    this.studio.windVolumeRender=undefined
    this.studio.shadow.position.x=this.studio.car.root.position.x=0
    this.studio.car.roll(0)
    this.removeGuide()
    this.transport?.dispose()
    this.studio.scene.remove(this.probe)
    this.probe.geometry.dispose();this.probe.material.dispose();this.probeTexture.dispose()
    this.reset();this.supply.value.dispose();this.turbulence.dispose();this.noiseMap.value.dispose();this.studio.scene.remove(this.group)
  }
}
