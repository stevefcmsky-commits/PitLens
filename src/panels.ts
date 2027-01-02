import {recordings} from './sound'
import ratios from '../data/transmission.json'
import sources from '../data/credits.json'
import {teams,seasonSource,techSource,teamSource,fiaSource,type Team} from './teams'
import type {Studio} from './studio'
import {componentInfo} from './component-catalogue'
import {minMechanicalRate,maxMechanicalRate,mechanicalRateStep} from './mechanical-playback'
import {frontAxle} from './front-axle'
import {trackPhotos,suspensionSource,underSkin,wheelPhotos} from './track-photos'
import {groups,guide} from './parts'
import {wingPanel,syncWing} from './wing-panel'
import {wing} from './wing'
import {mirror} from './scene-link'
import {details} from './details'
import {internal,partsFor} from './car'
import {tailPanel,tailLink} from './ftm-panel'
import {circuit,qualifying,round} from './telemetry'
import {$,aeroControl,en,escape,external,icon,keyButton,logo,nameOf,pad,range,t} from './ui'

export const replica=(team:Team)=>['alp','wil','haa','vca'].includes(team.id)
export const label=(team:Team)=>`<span class="team-line"><i style="background:${team.accent}"></i>${team.full}${replica(team)?`<small>${team.id==='wil'?t('巴林测试 · 参考还原','Bahrain test · Approx.'):t('参考还原','Reconstruction')}</small>`:''}</span>`

const motionNotes={
  v6:['慢放时，曲轴转两圈，凸轮轴转一圈。可单独查看 24 个气门的开闭。','The cams turn once per two crank revolutions. Isolate the valves to watch all 24 move.'],
  brakes:['导流罩已移除。制动盘和轮毂一起转，卡钳保持固定。','The duct is removed. Disc and hub turn together while the caliper stays fixed.'],
  electric:['转子在定子内旋转。拉开机壳，观察铜线如何绕过定子齿。','Separate the housing to see how the copper turns wrap around the stationary teeth.'],
  gearbox:['八对常啮合齿轮按各自的齿数比旋转。齿数为示例，未模拟换挡。','Eight gear pairs turn at different ratios. Tooth counts are illustrative. Shifting is omitted.'],
  turbo:['压气机和排气涡轮同轴旋转。转到正视和后视，比较两端叶片。','Both wheels share a shaft. Try front and rear views to compare their blades.']
} as const
function mechanicalPlayback(s:Studio){
  const rate=s.mechanicalRate,label=t('演示速度','Motion speed')
  const fill=100*(rate-minMechanicalRate)/(maxMechanicalRate-minMechanicalRate)
  return `<div class="mechanical-playback">
    <label class="range mechanical-rate" for="mechanical-rate"><span>${label}</span><output for="mechanical-rate">${rate}×</output>
      <input type="range" id="mechanical-rate" min="${minMechanicalRate}" max="${maxMechanicalRate}" step="${mechanicalRateStep}" value="${rate}" aria-label="${label}" aria-valuetext="${rate}×" aria-describedby="mechanical-rate-note" style="--level:${fill}%">
    </label>
    <div class="mechanical-rate-limits" aria-hidden="true"><span>0.25×</span><span>12×</span></div>
    <small id="mechanical-rate-note" class="mechanical-rate-note">${t('自由调节教学动画速度，并非实车转速。暂停时保持当前机械位置。','Adjust the teaching animation at any time; not actual vehicle RPM. Pause holds the current position.')}</small>
  </div>`
}
function inspectPanel(s:Studio){
  const kit=s.kit!,k=s.active!
  const active=kit.layers.find(l=>l.id===s.layer)
  const motion=motionNotes[k as keyof typeof motionNotes]
  const suspension=k.endsWith('-suspension')
  const team=s.car.team
  const entry=componentInfo(k,team.id,active?.id,part=>s.car.assemblies.kitFor(part))!
  const cooler=kit.layers.find(l=>l.id==='cooler')
  const source=k==='v6'?(cooler?t('中冷布局参考公开分析。管路、铸件与缸内结构为示意。','Cooling based on published analysis. Plumbing, castings and internals are illustrative.'):t('进气室与盖板为示意。未确认该车中冷布局，暂不展示。','Illustrative plenum and covers. Unverified cooler layout omitted.')):k==='gearbox'?t('按网站收录的 20 站遥测估算相对传动比，齿数为演示值。','Relative spacing estimated from 20 qualifying sessions. Illustrative tooth counts.'):
    k==='front-suspension'?t('外侧杆件来自展车模型。内侧机构按安装点推测，尺寸未经车队确认。','Outer links from the display car. Inboard geometry estimated from pickups.'):
    k==='sidepods'||k==='engine-cover'?t('按车身空间重建，内部位置为推测。','Reconstructed to fit the model. Internal routing is estimated.'):
    k==='brakes'&&s.layer==='hub'?t('模型轴向间距约 '+Math.round(s.car.assemblies.hub.reach*1000)+' mm（'+(s.car.assemblies.hub.observed?'盘面':'车轮中面')+'至轮组外缘）。锁母与止退件形状为示意。','Model span ~'+Math.round(s.car.assemblies.hub.reach*1000)+' mm from '+(s.car.assemblies.hub.observed?'disc':'wheel centre plane')+' to wheel outer edge. Fastener and tabs are illustrative.'):
    k==='cockpit'||suspension?t('按展示网格分组，尺寸未经车队确认。','From the display mesh. Dimensions unconfirmed.'):
    t('通用原理演示，内部图纸未公开。','Shared mechanism demo. Factory drawings unavailable.')
  const hint=k==='chassis'?['分离复合材料外壳，观察后隔板、同轴定位销及管路接头。','Separate the tub to inspect the bulkhead, aligned locators and service couplings.']:k==='engine-cover'?['分开整流罩和进气道，沿入口向后找到压气机接口。','Separate the bodywork to trace the inlet duct to the compressor.']:suspension?['左侧悬架按杆件的空间位置拆分。分组保留原模型连续的曲面。','Left suspension grouped by link position, preserving the original continuous surfaces.']:k==='cockpit'?['点选方向盘，再点「只看此组」从车手视角查看。','Select the steering wheel and isolate it to see the driver’s view.']:motion??(k==='sidepods'?['沿入口向后观察，导风道如何把空气送到倾斜的散热芯？','Trace the inlet duct back to the inclined heat exchanger.']:['从上到下依次是汇流排、电芯、冷却板和托盘。','From the top, inspect busbars, cells, cold plate and tray.'])
  const button=(id:string,name:string)=>`<button data-layer="${id}" aria-pressed="${s.layer===id}">${name}</button>`
  return `<div class="inspection">
    ${s.only?'':range('split',t('内部拆解','Internal separation'),0,100,Math.round(s.targetSplit*100),'%')}
    <div class="layers">${button('',t('全部','All'))}${kit.layers.map(l=>button(l.id,l.name[en()?1:0])).join('')}</div>
    <div class="part-actions">
      ${active?`<button data-do="only" class="soft" aria-pressed="${s.only}">${icon('Focus',15)}${s.only?t('显示全部','Show all'):t('只看此组','Isolate group')}</button>`:`<button data-do="spread" class="soft">${icon('Boxes',16)}${s.targetSplit>.95?t('合拢','Reassemble'):t('拆至最大','Fully separate')}</button>`}
      ${k==='cockpit'&&['wheel','display'].includes(s.layer)?`<button data-do="wheel-test" class="soft">${icon('Gauge',15)}${t('试转方向盘','Test wheel')}</button>`:''}
      ${k==='brakes'&&s.layer==='hub'?`<button data-do="pit" class="soft">${t('进站换胎','Pit stop')}</button>`:''}
      ${motion?`<button data-do="drive" class="soft" aria-pressed="${s.driving}">${icon(s.driving?'Pause':'Play',15)}${s.driving?t('暂停演示','Pause'):t('播放演示','Play motion')}</button>`:''}
    </div>
    ${motion?mechanicalPlayback(s):''}
    <div class="motion-note" data-component-key="${entry.key}"><strong data-component-title>${escape(t(...entry.name))}</strong><p data-component-note>${escape(t(...entry.note))}</p>${active?'':`<small>${t(hint[0],hint[1])}</small>`}</div>
    <small>${team.car} · ${k==='v6'?team.pu+' · ':''}${source}</small>
    ${k==='front-suspension'?`<small class="axle-sources">${frontAxle[team.id].pull?t('前拉杆','Front pullrod'):t('前推杆','Front pushrod')} ${external(trackPhotos[team.id].url,t('实车照片','Track photo'))} ${external(suspensionSource(team.id),t('技术分析','Analysis'))}</small>`:''}
    ${k==='cockpit'&&wheelPhotos[team.id]&&['wheel','display'].includes(s.layer)?external(wheelPhotos[team.id],team.id==='alp'?t('阿尔派展示车方向盘','Alpine show car wheel'):t('奥康巴林测试方向盘','Ocon’s wheel in Bahrain')):''}
    ${kit.layers.some(l=>l.id==='divider')?external(trackPhotos[team.id].url,t('查看进气口实拍','Intake reference')):''}
    ${kit.layers.some(l=>l.id==='reservoir'||l.id==='auxiliary')?external(underSkin,t('查看拆罩实拍','See under the bodywork')):''}
    ${k==='gearbox'?`<small>${external('https://openf1.org/docs/','OpenF1')} · ${t('1–8 挡转速 / 车速','Gears 1–8 · RPM / speed')} · rpm/(km/h)<br>${ratios[team.id].rate.map(r=>r.toFixed(1)).join(' · ')}</small>`:''}
    ${k==='v6'&&s.layer==='injection'?external('https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=72',t('FIA C5.9 · 供油上限','FIA C5.9 · Fuel pressure limit')):''}
    ${k==='v6'&&team.id==='amr'?external('https://global.honda/en/newsroom/news/2026/c260120aeng/image_download.html',t('本田 RA626H 实拍','Honda RA626H photo')):''}
    ${cooler?external(['amr','rbr'].includes(team.id)?'https://motorsport.tech/formula-1/f1-testing-tech-top-5-craig-scarborough-on-the-best-2026-innovations-from-bahrain':'https://f1i.autojournal.fr/magazine/magazine-features/decryptage-magazine-features/images-exclusives-les-secrets-techniques-des-f1-2026-reveles/',t('查看实车技术分析','Technical analysis')):''}
    ${k==='brakes'?external('https://www.brembo.com/en/motorsport/formula1/2026/facts-miami-2026','Brembo · Miami 2026'):''}
  </div>`
}
export function renderParts(s:Studio){
  const key=s.active,parts=partsFor(s.car.team)
  const groupsForCar=groups.map(([zh,en,keys])=>[zh,en,keys.filter(k=>parts.includes(k))] as const)
  const group=groupsForCar.find(g=>key&&g[2].includes(key))??groupsForCar[0]
  const selected=key?`<article class="description" ${s.solo&&s.kit?'':`data-component-key="${key}"`}>
    <div class="eyebrow"><span>${pad(parts.indexOf(key)+1)} / ${parts.length}</span>${t(group[0],group[1])}</div>
    ${s.solo&&s.kit?'':`<h2 data-component-title>${nameOf(key)}</h2>`}
    ${s.kit&&s.solo?inspectPanel(s):''}
    ${s.solo&&s.kit?'':`<p data-component-note>${escape(guide[key][en()?3:2])}</p>`}
    ${key==='ftm'&&s.car.tail?tailPanel(s.car.tail):key==='rear-wing'&&(wing(s.car.team.id)||s.car.team.id==='alp')?wingPanel(s):''}
    ${s.car.tail&&['exhaust','rear-wing','ftm'].includes(key)?tailLink(key):''}
    ${key==='halo'&&s.car.team.id==='haa'?`<small>${t('VF-26 外观参考 · 从侧面看白色上弧如何过渡到黑色柱脚，再看后支座与座舱边缘的衔接。轮廓按公开照片估绘。','VF-26 · In profile, follow the white arch to the black lower pillar and the rear shoulders at the cockpit rim. Contours estimated from public photos.')}</small>`:''}
    ${key==='halo'&&s.car.team.id==='alp'?`<small>${t('A526 外观参考 · 正面看粉色中柱在底部逐渐变宽，侧面看上弧如何接入蓝色后支座。轮廓按公开照片估绘。','A526 · From the front, look for the flared foot of the pink upright. From the side, follow the arc into the blue rear mounts. Contours estimated from public photos.')}</small>`:''}
    ${key==='cockpit'?`<div class="part-actions"><button class="plain" data-do="wheel-guide">${icon('Wheel',16)} ${t('交互方向盘','Interactive wheel')}</button></div>`:''}
    ${key==='cockpit'&&s.plate?`<div class="part-actions"><button class="soft" data-do="plate">${icon('Focus',16)}${t('铭牌特写','Chassis plate')}</button></div>`:''}
    ${key==='cockpit'&&['vca','alp'].includes(s.car.team.id)?`<small>${t('肩带、腰带和胯带汇入中央旋转锁扣。织带走向与头枕形状为示意。','Shoulder, lap and crotch straps meet at the rotary buckle. Belt routing and headrest contours are illustrative.')}</small>`:''}
    ${!s.solo&&internal.includes(key)||key==='exhaust'||key==='rain-light'?`<small>${t('内部结构及安装位置为教学示意。','Internal geometry and placement are illustrative.')}</small>`:''}

    <div class="part-actions"><button class="soft" data-do="solo" aria-pressed="${s.solo}">${icon('Focus',16)} ${s.solo?t('显示周围部件','Show context'):s.kit?t('拆解内部','Explore inside'):t('单独查看','Isolate')}</button><button data-do="unselect" class="plain">${t('返回整车','Show car')}</button></div>
    ${details(key,s.car.team)}
    </article>`:''
  const tag=(k:typeof parts[number])=>{
    if(k==='gearbox')return t('遥测拟合','Telemetry')
    if(k==='v6'&&s.car.assemblies.kitFor(k)?.layers.some(l=>l.id==='cooler'))return t('含中冷器','With cooler')
    if(internal.includes(k)||k==='brakes')return t('原理演示','Illustration')
    return t('可拆内部','Inside')
  }
  const all=groupsForCar.map(([zh,eng,keys])=>`<details ${keys===group[2]?'open':''}><summary>${t(zh,eng)}<small>${pad(keys.length)}</small>${icon('ChevronDown',15)}</summary>
    <div>${keys.map(k=>`<button aria-pressed="${k===key}" data-part="${k}"><small>${pad(parts.indexOf(k)+1)}</small>${nameOf(k)}${s.car.assemblies.kitFor(k)?`<span class="nested">${tag(k)}</span>`:''} ${icon('ChevronRight',14)}</button>`).join('')}</div></details>`).join('')
  $('#panel').innerHTML=`<div class="panel-inner">
    <div class="panel-title"><h2>${s.solo&&s.kit&&key?nameOf(key):t('部件拆解','Components')}</h2>${keyButton('close',t('返回展厅','Showroom'),'X')}</div>
    ${!key||key==='engine-cover'?`<button class="engine-link" data-do="engine">${icon('Boxes',17)}<span>${t('拆解 V6 发动机','Explore the V6')}</span><small>${t('原理演示','Illustration')}</small>${icon('ChevronRight',15)}</button>`:''}
    ${selected}
    <div class="settings" ${s.solo&&s.kit?'hidden':''}>${range('explode',t('拆解程度','Separation'),0,100,Math.round(s.targetExplode*100),'%')}
      <div class="part-actions"><button class="soft" data-do="explode">${icon('Boxes',17)}${s.targetExplode>.95?t('组装','Assemble'):t('完全拆开','Explode')}</button>
      <button class="soft" data-do="ghost" aria-pressed="${s.ghost}">${icon('Layers',16)}${t('透视车身','X-ray')}</button></div>
      ${key==='rear-wing'&&wing(s.car.team.id)?'':aeroControl(s.targetAero)}
    </div>
    <div class="section-title">${t('部件目录','Parts index')} <small>${parts.length}</small></div>
    <div class="parts-list">${all}</div>
    <p class="note">${t('外壳按功能分区切分，拆装路径和翼面角度仅作演示。','The shell is split into functional regions. Separation paths and flap angles are illustrative.')}</p></div>`
  if(key==='rear-wing')syncWing(s)
}

export function showCredits(){
  const dialog=$<HTMLDialogElement>('#dialog')
  const sourceRows=Object.values(sources).filter(s=>s.url.includes("sketchfab.com")).map(s=>`<li>${external(s.url,s.title)} <small>${s.author}</small></li>`).join('')
  dialog.innerHTML=`<div class="modal"><div class="panel-title"><div class="brand">${logo}</div>${keyButton('dismiss',t('关闭','Close'),'X')}</div>
  <h2>${t('关于赛车实验室','About the lab')}</h2>
  <p>${t('APEXFORM 是个人交互作品，独立制作，与 F1、FIA、车队和赞助商没有隶属或代言关系。以 2026 赛季为例，探索赛车各系统的配合。','APEXFORM is an independent portfolio project exploring the 2026 cars. It is unaffiliated with and not endorsed by F1, the FIA, teams or sponsors.')}</p>
  <p>${external('https://github.com/stevefcmsky-commits/PitLens',t('GitHub 源码','GitHub source'))} · ${external('https://stevefcmsky-commits.github.io/PitLens/',t('GitHub 演示','GitHub demo'))} · ${external(mirror,t('备用站点（部分功能为旧版）','Backup site (some features may be older)'))}</p>
  <p>${t('试车台按各队排位遥测估算各挡转速与车速的关系。轮速、制动、胎温和磨损为模拟值。前轴制动基准在高速时会向后轴偏移。起步成绩包含设备和浏览器延迟。','Test rig revs per gear are estimated from qualifying telemetry. Wheel speeds, braking, tyre heat and wear are simulated. Brake bias migrates rearwards at speed. Launch times include device and browser latency.')}</p>
  <h3>${t('哪些细节是近似的？','What is approximate?')}</h3>
  <p>${t('哈斯 VF-26 和阿尔派 A526 根据公开图片独立绘制曲面。威廉姆斯 FW48 和小红牛 VCARB 03 分别使用各自的社区模型，按照片修改车身。各站的翼面、涂装和装备可能不同。11 辆车的冷却与进气通道按车身空间推测。发动机内部、制动盘、电机和电池等沿用通用原理演示。','APEXFORM built separate VF-26 and A526 surfaces from public images. The FW48 and VCARB 03 use their respective community models with photo-based adjustments. Race specifications vary. Inlet and cooling routes are inferred per car. Engine internals, brake discs, motors and batteries use shared teaching models.')}</p>
  <p>${external(sources.haa.url,'Haas VF-26')} · ${external(sources.alp.url,'Alpine A526')} · ${external('https://www.raceteq.com/articles/2026/07/decoding-gear-ratios-and-what-mclarens-f1-gear-choice-reveals',t('变速箱供应关系','Gearbox suppliers'))}</p>
  <p>FW48 · ${t('以阿尔本 23 号巴林季前测试车为外观参考。底板、座舱和后悬架保留部分原展车形状。','Based on Albon’s no. 23 at Bahrain testing. Floor, cockpit and rear suspension retain parts of the original display model.')} ${external('https://www.williamsf1.com/articles/b3f51d5c-4baa-499e-a2bd-a88e24c9c371/report-bahrain-testing-w2-d1',t('车队照片','Team photos'))} · ${external('https://www.alexalbon.com/articles/148f8da5-6bca-468e-acf8-b0d8e99d2b42/gallery-albono-takes-to-the-track-for-test-2',t('阿尔本图集','Albon gallery'))}</p>
  <p>${external('https://motorsport.tech/formula-1/f1-team-tech-previews-2026',t('威廉姆斯与哈斯车身','Williams & Haas bodywork'))} · ${external('https://www.formula1.com/en/latest/article/colapinto-concedes-alpine-performance-is-tricky-to-tell-despite-very-helpful.234V15Ry9tQfN2H8Gszawb',t('阿尔派测试照','Alpine testing'))} · ${external('https://www.auto-motor-und-sport.de/formel-1/racing-bulls-vcarb03-rollout-imola-airbox/',t('小红牛进气口','Racing Bulls intake'))}</p>
  <h3>${t('开场动力单元音效','Opening power-unit sound')}</h3>
  <p>${t('11 支车队按 2026 实际动力单元供应商分为五组。当前音轨基于有授权的混动时期 F1 录音和模拟转速包络，五组音色属于示意设计，并非 2026 各厂商实测录音。','The eleven teams use the five actual 2026 power-unit supplier groups. The five sound designs use a licensed hybrid-era F1 recording and illustrative engine-speed envelopes; they are not measured 2026 manufacturer recordings.')} ${external('https://www.youtube.com/watch?v=Kv850vq4UcI',t('F1 官方五款实录对比','Official F1 five-engine sound comparison'))}</p>
  <h3>Box, box · ${t('历史电台','Radio archive')}</h3>
  <p>${t('完整录音由 F1 在线提供。电台与当前演示车辆及遥测圈无关。','Full recordings stream from F1. These calls are independent of the displayed car and lap.')}</p>
  <div class="part-actions"><button class="soft" data-radio="monaco">${icon('Play',14)} ${t('2021 摩纳哥 · 博塔斯','Monaco 2021 · Bottas')}</button>${external(recordings.monaco,'www.formula1.com')}</div>
  <div class="part-actions"><button class="soft" data-radio="abuDhabi">${icon('Play',14)} ${t('2020 阿布扎比 · 里卡多','Abu Dhabi 2020 · Ricciardo')}</button>${external(recordings.abuDhabi,'www.formula1.com')}</div>
  <h3>${t('资料与计算','Sources & methods')}</h3>
  <p>${external(teamSource,t('车队与涂装','Teams & liveries'))} · ${external(techSource,t('2026 技术规则导读','2026 rules guide'))} · ${external(seasonSource,t('FIA 赛季手册','FIA media kit'))} · ${external(fiaSource,t('FIA 赛事文件','FIA documents'))}</p>
  <p>${t('技术档案索引车队申报，不推断上车状态或圈速收益。云雾与速度图基于三维低雷诺数模拟，细烟和翼位对照基于二维势流。无法据此测量实车下压力。','The archive indexes filings, without inferring race use or gains. Clouds and speed use a low-Reynolds-number 3D simulation. Traces and wing comparisons use 2D potential flow. Neither measures real downforce.')}</p>
  <p>${external('https://openf1.org/docs/','OpenF1')} · ${external(qualifying(),circuit()+t('排位赛成绩',' qualifying results'))} · ${round.key} — ${t('每位车手取一个完整快圈。回放取最近采样，油门显示上限 100%，制动为开关信号。队友对比按速度积分估算里程，再用分段计时对齐。负值表示所选车手领先，分段内差距为估算。车号随车手更新，替换字形为近似绘制。','One complete quick lap per driver. The closest sample is shown, with throttle capped at 100% and binary brakes. Teammate distances are estimated from speed and aligned at sector times. Negative deltas favour the selected driver. In-sector gaps are estimates. Replacement race numbers use approximate lettering.')}</p>
  <details><summary>${t('逐队对照实车照片','Track photos by team')} ${icon('ChevronDown')}</summary>
  <p>${t('以 2026 年巴林测试为外形参考。赛季中翼面和涂装会随分站变化。','The Bahrain test is a visual reference. Wings and liveries vary by race.')}</p>
  <ul class="credit-list">${teams.map(team=>{
    const photo=trackPhotos[team.id]
    return `<li>${external(photo.url,team.car)} <small>${photo.note[en()?1:0]}</small></li>`
  }).join('')}</ul>${external(underSkin,t('拆罩实拍与技术分析','Under the bodywork'))}</details>
  <details><summary>${t('驾驶录音与许可','Driving audio & licences')} ${icon('ChevronDown')}</summary>
  <p>${t('以下录音经剪辑、变调、滤波和循环混音，随转速和轮胎状态变化。声音不对应特定赛季或车队。','These recordings were cut, pitch-corrected, filtered and looped for RPM and tyre response. The mix is independent of team and season.')}</p>
  <p>${external('https://freesound.org/people/monkeyman535/sounds/400130/','Formula F1 Racing.wav')} · monkeyman535<br>
  ${external('https://freesound.org/people/EvanBoyerman/sounds/755999/','Car Revving (Engine and Exhaust Mix)')} · EvanBoyerman<br>
  ${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}</p>
  <p>${external('https://freesound.org/people/craigsmith/sounds/481668/','R03-19-Old Auto Tire Skid.wav')} · craigsmith · ${external('https://creativecommons.org/publicdomain/zero/1.0/','CC0')}</p></details>
  <h3>${t('模型作者与许可','Models & licences')}</h3>
  <p>${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')} · ${t('原模型经坐标校正、分件、材质调整、贴图压缩和网格优化。品牌与商标归各自权利人。','Adaptations include alignment, splitting, material changes, texture compression and mesh optimisation. Brands belong to their owners.')}</p>
  <ul class="credit-list">${sourceRows}</ul>
  <p>${t('模型轴距仅按规则上限校正，侧箱与散热开口为外观示意。','Model wheelbases are capped at the rules limit. Sidepod shapes and cooling slots are illustrative.')} ${external('https://api.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_16_-_2026-02-27.pdf#page=12','FIA C2.3.3')} · ${external('https://www.planetf1.com/features/audi-f1-red-bull-rb22-f1-2026-sidepod-design',t('侧箱参考','Sidepod references'))}</p>
  <p>${external('https://polyhaven.com/a/studio_small_09','Studio Small 09')} · Sergej Majboroda / Poly Haven · CC0</p>
  <details><summary>${t('开源组件与字体许可','Software & font licences')} ${icon('ChevronDown')}</summary><pre></pre></details></div>`
  dialog.querySelector('pre')!.textContent=__LICENSES__
  dialog.showModal()
  dialog.scrollTop=0
}
