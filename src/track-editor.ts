import {compileTrack,fromTrackWorld,readTrack,starterTrack,trackLimits,type TrackDesign,type TrackGeometry,type TrackIssue} from './custom-track'
import {t} from './ui'

const storageKey='pitlens-custom-track-v1'
const clone=(d:TrackDesign):TrackDesign=>({version:1,name:d.name,vertices:d.vertices.map(p=>({...p}))})
function savedTrack(){try{return readTrack(localStorage.getItem(storageKey)??'')}catch{return}}
function issueText(issue:TrackIssue){
  switch(issue){
    case 'format':return t('坐标或半径超出允许范围。','Coordinate or radius is out of range.')
    case 'vertex-count':return t('需要至少四个控制点。','Use at least four control points.')
    case 'short-edge':return t('相邻控制点至少相距 55 米。','Adjacent control points must be at least 55 m apart.')
    case 'u-turn':return t('转弯接近折返，请移动控制点。','A bend nearly doubles back. Move the control point.')
    case 'radius':return t('圆角无法容纳在相邻直线中，请减小半径或拉开控制点。','A radius is too large for the connecting straights. Reduce it or move points apart.')
    case 'straight':return t('P1 到 P2 的发车直线至少需要 100 米圆角后的净长度。','P1–P2 needs at least 100 m of straight after filleting.')
    case 'length':return t('赛道长度必须在 0.8–12 公里之间。','Track length must be between 0.8 and 12 km.')
    case 'intersection':return t('赛道中心线发生自交。','The track centreline intersects itself.')
    case 'clearance':return t('非相邻赛段间距不足，护栏或设施会重叠。','Non-adjacent sections are too close for their barriers or structures.')
    case 'closure':return t('赛道未形成单一闭环，请检查交叉或折返点。','The track is not a single closed loop. Check intersections or reversals.')
  }
}
const ns='http://www.w3.org/2000/svg'
function svgEl<K extends keyof SVGElementTagNameMap>(tag:K){return document.createElementNS(ns,tag)}
export function trackEditor(initial:TrackDesign|undefined,onRun:(design:TrackDesign)=>void){
  let draft=clone(initial??savedTrack()??starterTrack()),selected=0,adding=false
  const undo:TrackDesign[]=[],redo:TrackDesign[]=[]
  let view={x:0,z:0,w:1,h:1}
  let drag:{id:number,before:TrackDesign,changed:boolean}|undefined
  const dialog=document.createElement('dialog')
  dialog.className='track-editor'
  dialog.setAttribute('aria-label',t('赛道设计器','Track designer'))
  dialog.innerHTML=`<header><div><small>APEXFORM / TRACK LAB</small><h2>${t('赛道设计器','Track designer')}</h2></div><button data-track-close aria-label="${t('返回赛道选择','Back to course selection')}">×</button></header>
    <div class="track-toolbar">
      <button data-track-add aria-pressed="false">${t('添加控制点','Add point')}</button>
      <button data-track-delete>${t('删除点','Delete point')}</button>
      <button data-track-undo>${t('撤销','Undo')}</button>
      <button data-track-redo>${t('重做','Redo')}</button>
      <button data-track-reset>${t('重置模板','Reset template')}</button>
      <button data-track-fit>${t('完整视图','Fit view')}</button>
    </div>
    <div class="track-workspace">
      <section class="track-canvas"><svg tabindex="0" role="application" aria-label="${t('赛道控制点编辑，选择点后可按方向键移动','Track point editor. Select a point then use arrow keys to move it.')}" preserveAspectRatio="xMidYMid meet">
        <defs><pattern id="track-grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0 L0 0 0 100" fill="none" stroke="#23313c" stroke-width="1" vector-effect="non-scaling-stroke"/></pattern></defs>
        <rect class="track-grid" x="-6000" y="-6000" width="12000" height="12000" fill="url(#track-grid)"/>
        <path class="track-poly" fill="none" stroke="#465560" stroke-width="1.25" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/>
        <path class="track-road" fill="none" stroke="#2a3d4d" stroke-width="27" stroke-linejoin="round"/>
        <path class="track-asphalt" fill="none" stroke="#516875" stroke-width="12" stroke-linejoin="round"/>
        <path class="track-line" fill="none" stroke="#7be4ed" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        <line class="track-start" stroke="#ff5461" stroke-width="4" vector-effect="non-scaling-stroke"/>
        <g class="track-points"></g></svg>
        <small>${t('100 米网格 · 红线为起跑 / 计时线 · 拖动控制点调整布局','100 m grid · Red line = timing line · Drag control points to edit')}</small>
      </section>
      <aside class="track-inspector"><label>${t('赛道名称','Track name')}<input name="track-name" maxlength="64" autocomplete="off"></label>
      <div class="track-selected"></div>
      <label>${t('选中圆角半径 (米)','Selected corner radius (m)')}<input type="range" name="track-radius" min="${trackLimits.minRadius}" max="${trackLimits.maxRadius}" step="1"><output class="track-radius-number"></output></label>
      <div class="track-stats">
        <div><small>${t('赛道长度','Length')}</small><b data-stat="length"></b></div><div><small>${t('最长直道','Longest straight')}</small><b data-stat="straight"></b></div>
        <div><small>${t('弯道数','Turns')}</small><b data-stat="turns"></b></div><div><small>${t('最小半径','Min radius')}</small><b data-stat="radius"></b></div></div>
      <p data-track-valid role="status"></p>
      <p class="track-help">${t('固定12米路面、13米护栏偏移、平地闭环。新赛道支持自由试跑，暂不支持22车比赛。','Flat closed loops, fixed 12 m paved width and rails 13 m from centre. Free practice only; 22-car racing is not yet supported.')}</p>
      </aside>
    </div>
    <footer><div class="track-files"><button data-track-save>${t('保存草稿','Save draft')}</button><button data-track-import>${t('导入 JSON','Import JSON')}</button><button data-track-export>${t('导出 JSON','Export JSON')}</button><input type="file" accept=".json,application/json" name="track-file" hidden></div>
      <span data-track-status role="status"></span><button data-track-run class="track-run">${t('驾驶此赛道','Drive this track')} →</button></footer>`
  document.body.append(dialog)
  const $=<T extends Element=HTMLElement>(s:string)=>dialog.querySelector<T>(s)!
  const svg=$<SVGSVGElement>('svg'),points=$<SVGGElement>('.track-points')
  const radius=$<HTMLInputElement>('[name=track-radius]'),name=$<HTMLInputElement>('[name=track-name]')
  const status=$('[data-track-status]')
  const snapshots=(from:TrackDesign[],to:TrackDesign[])=>{
    if(!from.length)return
    to.push(clone(draft));draft=from.pop()!;selected=Math.min(selected,draft.vertices.length-1);adding=false
    name.value=draft.name;paint()
  }
  const remember=(d=clone(draft))=>{undo.push(d);if(undo.length>45)undo.shift();redo.length=0}
  function fit(){
    const a=draft.vertices
    const minX=Math.min(...a.map(v=>v.x)),maxX=Math.max(...a.map(v=>v.x)),minZ=Math.min(...a.map(v=>v.z)),maxZ=Math.max(...a.map(v=>v.z))
    const w=Math.max(550,maxX-minX),h=Math.max(400,maxZ-minZ)
    view={x:minX-w*.12,z:minZ-h*.14,w:w*1.24,h:h*1.28}
    svg.setAttribute('viewBox',[view.x,view.z,view.w,view.h].join(' '))
  }
  function dPath(a:{x:number,z:number}[]){return a.length?'M'+a.map(v=>v.x+' '+v.z).join(' L')+' Z':''}
  let queued=0
  const schedule=()=>{if(!queued)queued=requestAnimationFrame(()=>{queued=0;paint()})}
  function paint(){
    const v=draft.vertices,result=compileTrack(draft),point=selected>=0?v[selected]:undefined
    $<SVGPathElement>('.track-poly').setAttribute('d',dPath(v))
    let g:TrackGeometry|undefined
    if(result.ok)g=result.geometry
    const curve=g?dPath(g.points.map(p=>fromTrackWorld(g!,p))):''
    for(const k of ['.track-road','.track-asphalt','.track-line'])$<SVGPathElement>(k).setAttribute('d',curve)
    const line=$<SVGLineElement>('.track-start')
    line.style.display=g?'':'none'
    if(g){
      const a=fromTrackWorld(g,{x:0,z:-17}),b=fromTrackWorld(g,{x:0,z:17})
      for(const [key,value] of Object.entries({x1:a.x,y1:a.z,x2:b.x,y2:b.z}))line.setAttribute(key,String(value))
    }
    const transform=svg.getScreenCTM(),scale=Math.max(.01,Math.hypot(transform?.a??.3,transform?.b??0))
    const r=6/scale
    points.replaceChildren()
    v.forEach((p,i)=>{
      const group=svgEl('g');group.dataset.vertex=String(i);group.setAttribute('class','track-point'+(i===selected?' selected':''))
      const hit=svgEl('circle');hit.setAttribute('cx',String(p.x));hit.setAttribute('cy',String(p.z));hit.setAttribute('r',String(Math.max(14/scale,r)));hit.setAttribute('class','track-hit')
      const circle=svgEl('circle');circle.setAttribute('cx',String(p.x));circle.setAttribute('cy',String(p.z));circle.setAttribute('r',String(r));circle.setAttribute('class','track-node')
      const label=svgEl('text');label.setAttribute('x',String(p.x));label.setAttribute('y',String(p.z-12/scale));label.setAttribute('font-size',String(11/scale));label.textContent='P'+(i+1)
      group.append(hit,circle,label);points.append(group)
    })
    $('.track-selected').textContent=point?`P${selected+1} · ${Math.round(point.x)}, ${Math.round(point.z)} m · ${v.length}/${trackLimits.maxVertices}`:''
    if(point){radius.value=String(point.r);$('.track-radius-number').textContent=point.r+' m'}
    const stats={length:g?(g.length/1000).toFixed(2)+' km':'–',straight:g?Math.round(g.longest)+' m':'–',turns:g?String(g.turns):'–',radius:g?Math.round(g.radius)+' m':'–'}
    for(const [key,value] of Object.entries(stats))$('b[data-stat='+key+']').textContent=value
    const valid=$('[data-track-valid]')
    valid.dataset.valid=String(result.ok)
    valid.textContent=result.ok?t('✓ 通过几何校验，可试跑。','✓ Geometry validated. Ready to drive.'):issueText(result.issue)+(result.index===undefined?'':' (P'+(result.index+1)+')')
    $<HTMLButtonElement>('[data-track-run]').disabled=!result.ok
    $<HTMLButtonElement>('[data-track-add]').disabled=v.length>=trackLimits.maxVertices
    $<HTMLButtonElement>('[data-track-add]').setAttribute('aria-pressed',String(adding))
    $<HTMLButtonElement>('[data-track-delete]').disabled=v.length<=trackLimits.minVertices
    $<HTMLButtonElement>('[data-track-undo]').disabled=!undo.length
    $<HTMLButtonElement>('[data-track-redo]').disabled=!redo.length
    svg.classList.toggle('adding',adding)
    dialog.dataset.valid=String(result.ok)
  }
  function position(e:PointerEvent){
    const m=svg.getScreenCTM()
    if(!m)return
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse())
    return {x:Math.max(-trackLimits.coordinate,Math.min(trackLimits.coordinate,Math.round(p.x/5)*5)),z:Math.max(-trackLimits.coordinate,Math.min(trackLimits.coordinate,Math.round(p.y/5)*5))}
  }
  svg.onpointerdown=e=>{
    if(e.button!==0)return
    const target=(e.target as Element).closest<SVGGElement>('[data-vertex]')
    if(target){
      selected=Number(target.dataset.vertex);adding=false;drag={id:e.pointerId,before:clone(draft),changed:false}
      svg.setPointerCapture(e.pointerId);svg.focus({preventScroll:true});e.preventDefault();paint()
    }else if(adding){
      const p=position(e)
      if(!p||draft.vertices.length>=trackLimits.maxVertices)return
      remember();const i=selected+1
      draft.vertices.splice(i,0,{...p,r:80});selected=i;adding=false;paint()
    }
  }
  svg.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const p=position(e),v=draft.vertices[selected]
    if(p&&(p.x!==v.x||p.z!==v.z)){Object.assign(v,p);drag.changed=true;schedule()}
  }
  const finish=(e:PointerEvent)=>{
    if(drag?.id!==e.pointerId)return
    if(drag.changed)remember(drag.before)
    drag=undefined;paint()
  }
  svg.onpointerup=finish;svg.onpointercancel=finish;svg.onlostpointercapture=finish
  function remove(){
    if(draft.vertices.length<=trackLimits.minVertices)return
    remember();draft.vertices.splice(selected,1);selected=Math.min(selected,draft.vertices.length-1);paint()
  }
  svg.onkeydown=e=>{
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopPropagation();remove();return}
    const delta:Record<string,[number,number]>={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]}
    const d=delta[e.key]
    if(d){e.preventDefault();e.stopPropagation();remember();const v=draft.vertices[selected];v.x=Math.max(-trackLimits.coordinate,Math.min(trackLimits.coordinate,v.x+d[0]));v.z=Math.max(-trackLimits.coordinate,Math.min(trackLimits.coordinate,v.z+d[1]));paint()}
  }
  let beforeRadius:TrackDesign|undefined
  radius.onpointerdown=()=>{beforeRadius=clone(draft)}
  radius.onkeydown=()=>{beforeRadius??=clone(draft)}
  radius.oninput=()=>{beforeRadius??=clone(draft);draft.vertices[selected].r=Number(radius.value);schedule()}
  radius.onchange=()=>{if(beforeRadius){remember(beforeRadius);beforeRadius=undefined};paint()}
  name.value=draft.name
  name.onchange=()=>{const value=name.value.trim()||starterTrack().name;if(value!==draft.name){remember();draft.name=value;name.value=value;paint()}}
  $('[data-track-add]').onclick=()=>{adding=!adding;status.textContent=adding?t('点击地图，在选中点之后添加控制点。','Click the map to insert a point after the selected point.'):'';paint()}
  $('[data-track-delete]').onclick=remove
  $('[data-track-undo]').onclick=()=>snapshots(undo,redo)
  $('[data-track-redo]').onclick=()=>snapshots(redo,undo)
  $('[data-track-fit]').onclick=()=>{fit();paint()}
  $('[data-track-reset]').onclick=()=>{remember();draft=starterTrack();selected=0;adding=false;name.value=draft.name;fit();paint()}
  const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(draft));status.textContent=t('已保存在此浏览器。','Saved in this browser.')}catch{status.textContent=t('本地保存不可用，请导出文件。','Local storage unavailable. Export a file instead.')}}
  $('[data-track-save]').onclick=save
  $('[data-track-export]').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'})),a=document.createElement('a')
    a.href=url;a.download='apexform-track.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
    status.textContent=t('已导出版本1赛道文件。','Exported version 1 track file.')
  }
  const file=$<HTMLInputElement>('[name=track-file]')
  $('[data-track-import]').onclick=()=>file.click()
  file.onchange=async()=>{
    const f=file.files?.[0];file.value=''
    if(!f)return
    let d:TrackDesign|undefined
    try{if(f.size<=12000)d=readTrack(await f.text())}catch{}
    if(!dialog.open)return
    if(!d){status.textContent=t('文件无效或过大，原稿未改变。','Invalid or oversized file. Draft unchanged.');return}
    remember();draft=d;selected=0;adding=false;name.value=draft.name;fit();paint();status.textContent=t('已导入，可继续编辑。','Imported. You can keep editing.')
  }
  $('[data-track-run]').onclick=()=>{if(!compileTrack(draft).ok)return;save();const result=clone(draft);dialog.close();onRun(result)}
  $('[data-track-close]').onclick=()=>dialog.close()
  const observer=new ResizeObserver(schedule)
  observer.observe(svg)
  dialog.onclose=()=>{observer.disconnect();if(queued)cancelAnimationFrame(queued);dialog.remove()}
  dialog.showModal();fit();paint()
  return dialog
}
