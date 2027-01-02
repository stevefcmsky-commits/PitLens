import {width,height,depth,type Grid} from './grid'
import type {Solutions} from './flow-data'
import {defaultStation,stationX,sampleZ,spacing,ratioMin,ratioMax,probeProfile,axialSection,fluxProfile,probeCSV} from './wind-samples'
import {$,t,icon,external} from './ui'

const graph={left:36,right:266,top:16,bottom:139}
const xAt=(r:number)=>graph.left+(r-ratioMin)/(ratioMax-ratioMin)*(graph.right-graph.left)
const yAt=(m:number)=>graph.bottom-m/(height*spacing)*(graph.bottom-graph.top)
const chartPath=(samples:ReturnType<typeof probeProfile>,key:'corner'|'straight'|'current')=>{
  let path='',ready=false
  for(const s of samples){
    const v=s[key]
    if(v===null){ready=false;continue}
    path+=(ready?'L':'M')+xAt(v).toFixed(2)+' '+yAt(s.y).toFixed(2)
    ready=true
  }
  return path
}
function plotFrame(){
  const ys=[0,.72,1.44,2.16,2.88],xs=[-.5,0,.5,1,1.5]
  return `<svg class="wind-profile" viewBox="0 0 280 169" role="img" aria-label="${t('轴向速度比随高度分布','Axial velocity ratio versus height')}">
    ${ys.map(y=>`<line x1="${graph.left}" x2="${graph.right}" y1="${yAt(y)}" y2="${yAt(y)}" stroke="#ffffff15"/><text x="30" y="${yAt(y)+3}" text-anchor="end">${y.toFixed(2)}</text>`).join('')}
    ${xs.map(x=>`<line x1="${xAt(x)}" x2="${xAt(x)}" y1="${graph.top}" y2="${graph.bottom}" stroke="${x===0||x===1?'#839da65c':'#ffffff15'}" stroke-dasharray="${x===0||x===1?'3 3':'none'}"/><text x="${xAt(x)}" y="152" text-anchor="middle">${x.toFixed(1)}</text>`).join('')}
    <text x="36" y="9">y [m]</text><text x="${(graph.left+graph.right)/2}" y="166" text-anchor="middle">uₓ / U∞</text>
    <path id="wind-profile-current" fill="none" stroke="#f0f4f9" stroke-width="3" stroke-linecap="round"/>
    <path id="wind-profile-corner" fill="none" stroke="#57d7ee" stroke-width="1.5" stroke-linejoin="round"/>
    <path id="wind-profile-straight" fill="none" stroke="#ffc35d" stroke-width="1.5" stroke-dasharray="4 3" stroke-linejoin="round"/>
  </svg>`
}

export class WindDiagnostics{
  station=defaultStation
  lateral=0
  open=true
  plane=false
  private root?:HTMLElement
  private grid?:Grid
  private values?:ReturnType<typeof fluxProfile>[]
  private fields?:Solutions
  private stamp=''
  private blend=0
  private speed=0
  private teamID=''
  constructor(private onPlane:(data:Uint8Array,x:number,on:boolean)=>void){}
  setData(grid:Grid|undefined,fields:Solutions|undefined,teamID:string){
    this.grid=grid;this.fields=fields;this.teamID=teamID
    this.values=grid?.map(fluxProfile)
    if(!grid)this.hidePlane()
    this.stamp=''
  }
  html(){
    if(!this.grid)return ''
    const [a,b]=this.values!
    const field=this.fields?.flat()
    const maxError=field?Math.max(...field.map(f=>f.error))*100:undefined
    const maxResidual=field?Math.max(...field.map(f=>f.residual)):undefined
    return `<details class="wind-diagnostics" id="wind-diagnostics" ${this.open?'open':''}>
      <summary><span><b>${t('流场测量','Flow diagnostics')}</b><small>${t('数值解 · 3D 采样','Numerical field · 3D sampling')}</small></span>${icon('ChevronDown',17)}</summary>
      <div class="wind-diagnostics-body">
        <div class="wind-probe-control">
          <label for="wind-probe-x">${t('横截面位置','Station')} <b id="wind-probe-x-value">x = ${stationX(this.station).toFixed(2)} m</b></label>
          <input id="wind-probe-x" type="range" min="0" max="${width-1}" step="1" value="${this.station}" aria-label="${t('沿车身移动流场测量截面','Move cross-section along the car')}">
          <div class="wind-axis-caption"><span>${t('入口','Inlet')}</span><button id="wind-probe-plane" aria-pressed="${this.plane}">${icon('Layers',13)} ${t('显示截面','Show plane')}</button><span>${t('出口','Outlet')}</span></div>
        </div>
        <div class="wind-chart-title">${t('轴向速度比 · 横截面','Axial velocity ratio · cross-section')}<b id="wind-probe-blend"></b></div>
        <div class="wind-cross-plot">
          <div class="wind-y-axis"><span>2.88 m</span><span>y</span><span>0</span></div>
          <div class="wind-cross-frame"><canvas width="${depth*2}" height="${height}" id="wind-cross" aria-label="${t('轴向速度分布，黑色为固体或部分流体网格','Axial velocity distribution; dark cells are solid or mixed')}" role="img"></canvas><i id="wind-probe-trace"></i></div>
          <div></div><div class="wind-cross-axis"><span>−2.24</span><span>z [m]</span><span>+2.24</span></div>
        </div>
        <div class="wind-data-legend"><i></i><div><span>−0.5</span><span>0</span><span>0.5</span><span>1.0</span><span>1.5</span></div></div>
        <p class="wind-data-note">${t('uₓ / U∞：负值表示逆流，1 为来流速度。黑色网格不参与采样。','uₓ / U∞: negative is reverse flow; 1 is inlet speed. Dark cells are excluded.')}</p>
        <div class="wind-probe-control wind-profile-control">
          <label for="wind-probe-z">${t('垂直测线','Profile line')} <b id="wind-probe-z-value">z = +${sampleZ(this.lateral).toFixed(2)} m</b></label>
          <input id="wind-probe-z" type="range" min="0" max="${depth-1}" value="${this.lateral}" step="1" aria-label="${t('横向移动垂直测线','Move profile line across span')}">
        </div>
        <div class="wind-chart-title">${t('速度剖面对比','Velocity profiles')}<b id="wind-probe-inlet"></b></div>
        <div class="wind-line-key"><span>${t('弯道','Corner')}</span><span>${t('直道','Straight')}</span><span>${t('当前','Current')}</span></div>
        ${plotFrame()}
        <button class="soft wind-export" id="wind-export">${t('导出测线采样 CSV','Export profile CSV')} ${icon('ArrowUpRight',13)}</button>
        <div class="wind-checks">
          <div class="wind-chart-title">${t('计算质量检查','Numerical checks')}<b>${t('非实验验证','Not experimental validation')}</b></div>
          <dl><div><dt>${t('3D 体积通量波动 · 弯道','3D volume flux spread · corner')}</dt><dd id="wind-flux-corner">${a.spread.toFixed(2)}%</dd></div>
          <div><dt>${t('3D 体积通量波动 · 直道','3D volume flux spread · straight')}</dt><dd id="wind-flux-straight">${b.spread.toFixed(2)}%</dd></div>
          ${maxResidual!==undefined&&maxError!==undefined?`<div><dt>${t('2D 势流最大迭代更新量','2D max iteration update')}</dt><dd>${maxResidual.toExponential(1)}</dd></div>
          <div><dt>${t('2D 势流最大通量波动','2D max flux spread')}</dt><dd>${maxError.toFixed(3)}%</dd></div>`:''}</dl>
          <p class="wind-data-note">${t('3D 波动 = 所有轴向截面体积通量的极差 / 入口通量。依据 8 cm 发布网格的速度和流体占比近似积分，不含密度；不是质量守恒误差。2D 指标来自独立势流求解的六个端点截面。','3D spread = range of section volume flux / inlet flux; integrated from the delivered 8 cm grid using velocity and fluid fraction, without density. It is not mass-flow error. 2D values are from the six separate potential-flow endpoint sections.')}</p>
          <p class="wind-data-note">${t('端点为离线计算，过渡姿态线性插值。没有实验对照或完整网格收敛报告，不能预测真实压力、阻力、下压力或圈速。','Endpoints are computed offline; intermediate poses are interpolated. No experimental validation or complete grid-convergence study: no real pressure, drag, downforce or lap-time predictions.')}</p>
          <div class="wind-sources">${external('https://www.grc.nasa.gov/WWW/wind/valid/tutorial/verassess.html',t('NASA 数值校核','NASA verification'))} ${external('https://www.grc.nasa.gov/WWW/wind/valid/tutorial/valassess.html',t('NASA 实验验证','NASA validation'))}</div>
        </div>
      </div>
    </details>`
  }
  mount(blend:number,speed:number){
    this.root=$('#wind-diagnostics')??undefined
    this.stamp=''
    if(!this.root)return
    const root=this.root as HTMLDetailsElement
    root.ontoggle=()=>{this.open=root.open;this.stamp='';this.update(this.blend,this.speed);if(!this.open)this.hidePlane()}
    $('#wind-probe-x').oninput=e=>{
      this.station=(e.target as HTMLInputElement).valueAsNumber
      this.update(this.blend,this.speed)
    }
    $('#wind-probe-z').oninput=e=>{
      this.lateral=(e.target as HTMLInputElement).valueAsNumber
      this.update(this.blend,this.speed)
    }
    $('#wind-probe-plane').onclick=()=>{
      this.plane=!this.plane
      $('#wind-probe-plane').setAttribute('aria-pressed',String(this.plane))
      this.stamp='';this.update(this.blend,this.speed)
      if(!this.plane)this.hidePlane()
    }
    $('#wind-export').onclick=()=>{
      if(!this.grid)return
      const csv=probeCSV(this.grid,this.station,this.lateral,Math.round(this.blend*100)/100,this.speed/3.6)
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
      const a=document.createElement('a');a.href=url;a.download='pitlens-'+this.teamID+'-flow-profile.csv';a.click()
      setTimeout(()=>URL.revokeObjectURL(url),60000)
    }
    this.update(blend,speed)
  }
  private hidePlane(){this.onPlane(new Uint8Array(),stationX(this.station),false)}
  update(blend:number,speed:number){
    this.blend=blend;this.speed=speed
    if(!this.grid||!this.root?.isConnected||!(this.root as HTMLDetailsElement).open)return
    const inlet=`U∞ = ${(speed/3.6).toFixed(1)} m/s`
    const inletNode=$('#wind-probe-inlet')
    if(inletNode.textContent!==inlet)inletNode.textContent=inlet
    // Redraw only as the controls change; the displayed interpolation has
    // one-percentage-point precision, not a costly per-frame plot refresh.
    const rounded=Math.round(blend*100)/100
    const stamp=`${this.station}/${this.lateral}/${rounded}/${this.plane}`
    if(this.stamp===stamp)return
    this.stamp=stamp
    $('#wind-probe-x-value').textContent='x = '+stationX(this.station).toFixed(2)+' m'
    $('#wind-probe-z-value').textContent='z = +'+sampleZ(this.lateral).toFixed(2)+' m'
    $('#wind-probe-blend').textContent=t('直道插值 ','Straight blend ')+Math.round(rounded*100)+'%'
    for(const id of ['wind-probe-x','wind-probe-z']){
      const control=$<HTMLInputElement>('#'+id)
      control.style.setProperty('--level',100*control.valueAsNumber/Number(control.max)+'%')
      control.setAttribute('aria-valuetext',(id==='wind-probe-x'?stationX(this.station):sampleZ(this.lateral)).toFixed(2)+' m')
    }
    $('#wind-probe-trace').style.left=(50+100*sampleZ(this.lateral)/(2*depth*spacing))+'%'
    const samples=probeProfile(this.grid,this.station,this.lateral,rounded)
    for(const key of ['corner','straight','current'] as const){
      document.querySelector('#wind-profile-'+key)?.setAttribute('d',chartPath(samples,key))
    }
    const data=axialSection(this.grid,this.station,rounded)
    const canvas=$<HTMLCanvasElement>('#wind-cross'),ctx=canvas.getContext('2d')
    if(ctx){
      const row=depth*2*4,image=ctx.createImageData(depth*2,height)
      for(let y=0;y<height;y++)image.data.set(data.subarray(y*row,(y+1)*row),(height-1-y)*row)
      ctx.putImageData(image,0,0)
    }
    if(this.plane)this.onPlane(data,stationX(this.station),true)
  }
}