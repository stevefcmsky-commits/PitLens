import type {Studio} from './studio'
import {wing,flapAngle,raceDebut,testDebut,alternateEstimate,rodJoint,ramBase,alpineSource,actuatorSource,slotSource,mclRamBase,mclRodJoint,mclarenWingVariants,mclarenWingTimeline,wingRegulation} from './wing'
import {aeroControl,external,icon,range,t} from './ui'

// A side section sampled from the model. X goes aft, Y is up.
// The main plane is fixed. Both trailing sections share the pivot.
function section(team:string){
  if(team==='mcl')return {
    plane:'M1.821 .858 Q1.84 .91 1.908 .903 Q2.026 .86 2.104 .837 Q2.027 .832 1.944 .845 Q1.85 .847 1.821 .858Z',
    foils:'M2.106 .843 Q2.135 .837 2.176 .856 Q2.23 .909 2.24 .945 Q2.199 .895 2.106 .843Z M2.209 .910 Q2.224 .906 2.244 .937 Q2.261 .979 2.252 .975 Q2.228 .933 2.209 .910Z'
  }
  return team==='fer'?{
    plane:'M1.899 .892 Q1.9 .910 1.95 .895 Q2.094 .865 2.32 .88 Q2.18 .84 2.04 .829 Q1.92 .845 1.899 .892Z',
    foils:'M2.193 .887 Q2.18 .895 2.212 .901 Q2.30 .92 2.342 .956 Q2.258 .883 2.193 .887Z M2.30 .952 Q2.29 .96 2.329 .974 Q2.368 .985 2.384 1.025 Q2.369 .966 2.30 .952Z'
  }:{
    plane:'M1.868 .862 Q1.87 .886 1.966 .861 Q2.101 .825 2.181 .837 Q2.08 .799 1.935 .829 Q1.874 .839 1.868 .862Z',
    foils:'M2.167 .848 Q2.155 .856 2.19 .86 Q2.252 .874 2.293 .912 Q2.248 .854 2.167 .848Z M2.258 .915 Q2.25 .92 2.275 .935 Q2.302 .947 2.31 .975 Q2.3 .926 2.258 .915Z'
  }
}
export function wingPanel(s:Studio){
  const team=s.car.team.id,mount=wing(team)
  if(team==='alp')return `<section class="wing-panel">
    <p>${t('A526 在季前测试时使用前缘附近的转轴。切到直道模式，执行器将襟翼后缘向下压。转轴位置和转角为展示估算。','On the A526 seen at pre-season testing, the actuator presses the trailing edge down about a forward pivot. Hinge position and travel are illustrative.')}</p>
    <small>${external(alpineSource,'Motorsport · A526')}</small>
  </section>`
  if(!mount)return aeroControl(s.targetAero)
  const fer=team==='fer',mcl=team==='mcl',profile=section(team)
  const active=s.car.flip
  const explanation=mcl?t('匈牙利站 FP1 测试原型，蒙扎站使用低阻 H-wing。前缘向下翻转 180°，中央执行器驱动两片活动翼面整体翻转；不同于法拉利向上翻转。此处为蒙扎运动形式的示意。','The prototype ran in Hungary FP1; the low-drag H-wing was used at Monza. Its leading edge drops through a 180° inversion using a centre actuator, unlike Ferrari’s up-and-over motion. This illustrates the Monza mechanism.'):fer?t('巴林测试时亮相，中国站练习赛再次试用，迈阿密首次用于正赛。执行器藏在端板内。两片襟翼一起翻转，打开后仍低于端板上缘。','Shown in Bahrain testing, tried in China practice and raced in Miami. The endplate-mounted actuator flips the paired flaps below the upper edge of the endplates.'):
    t('迈阿密站配置。中央执行器带动双襟翼反向翻转，两端支臂托起翼面。直道模式下，翼面升到端板上方。','Miami specification. A central actuator rotates the flaps the opposite way to Ferrari’s. Side arms lift them above the endplates in Straight Mode.')
  const note=mcl?t('迈凯伦官方确认 180°、中央驱动；FIA C3.11.6 规定两固定位置、切换不超过 400 ms。巴库又提供更高下压力 H-wing；马德里使用常规翼。滑块和慢放为检视功能，并非比赛可选的连续翼角。转轴、连杆几何与翼型均为展车估计，尚无厂商 CAD 或实测气动数据。','McLaren confirms 180° and centre actuation. FIA C3.11.6 requires two fixed positions and a transition of at most 400 ms. A higher-load H-wing was available at Baku, while Madrid used a conventional wing. Scrubbing and slow motion are inspection aids, not race-selectable angles. The pivot, linkage and profiles are fitted display estimates, not manufacturer CAD or measured aero data.'):fer?t('Gary Anderson 按测试画面估计约 225°，另有报道给出最高 270°。这里采用前者。转轴和时间曲线为模拟值，各站配置可能不同。','Gary Anderson estimated 225° in testing. Other reports cite up to 270°. This model uses 225°. Pivot and timing are illustrative, configurations vary by event.'):
    t('Motorsport 报道转角上限约 160°。转轴位置、连杆长度和动作曲线按展示网格估算。','Reporting indicates up to about 160°. Pivot, timing and model angle are approximate.')
  return `<section class="wing-panel">
    <div class="switch">
      <button aria-pressed="${active}" data-do="wing-flip">${mcl?'MCL40 · H-wing':fer?'SF-26 · Macarena':t('RB22 · 中置抬升','RB22 · Central lift')}</button>
      <button aria-pressed="${!active}" data-do="wing-normal">${t('常规式对照','Standard demo')}</button>
    </div>
    <p>${active?explanation:t('常规式只改变迎角，两片襟翼不翻面。这里用同一副翼面比较运动轨迹。','A conventional opening reduces incidence without inverting the flaps. The same mesh is used to compare motion.')}</p>
    <div class="wing-section">
      <div>${t('侧视剖面 · 示意','Side section · Model')}<b>${active?(mcl?'↻ · 180°':fer?'↻ ≈ 225°':'↺ ≈ 160°'):t('小角度转动','Small rotation')}</b></div>
      <svg viewBox="0 0 312 108" role="img" aria-label="${t('固定主翼与活动双襟翼','Fixed main plane and paired movable flaps')}">
        <path stroke="#656c78" fill="none" d="M8 38H54l-5-4m5 4-5 4 M8 52h46l-5-4m5 4-5 4"/>
        <g transform="translate(-464 318) scale(282 -282)">
          <path d="${profile.plane}" fill="#a1abb9"/>
          <path d="${profile.foils}" fill="none" stroke="#787f8c" stroke-width=".002" stroke-dasharray=".009 .006"/>
          ${mcl&&active?`<path fill="#4c5159" d="M1.995 .976 L2.008 .997 2.085 .987 2.104 .963 2.084 .946Z"/>
          <line id="wing-ram" x1="${mclRamBase.x}" y1="${mclRamBase.y}" stroke="#e2e9f9" stroke-width=".011" stroke-linecap="round"/>`:''}
          ${!fer&&!mcl&&active?`<path fill="#455c83" d="M1.935 .864 L2.053 .988 Q2.1 1.025 2.177 .991 L2.19 .961 L2.125 .863 Z"/>
          <line id="wing-ram" x1="${ramBase.x}" y1="${ramBase.y}" stroke="#e2e9f9" stroke-width=".011" stroke-linecap="round"/>`:''}
          <path id="flaps" d="${profile.foils}" fill="${mcl?'#ff8627':fer?'#ff505d':'#7da3ff'}" stroke="${fer?'#ff969e':'#aac6ff'}" stroke-width=".0016"/>
          <circle cx="${mount.x}" cy="${mount.y}" r=".007" fill="white" stroke="#080a0d" stroke-width=".002"/>
        </g>
      </svg>
      ${range('wing-progress',t('翻转进度','Flap travel'),0,100,Math.round(100*s.aero),'%')}
    </div>
    <div class="wing-buttons">${aeroControl(s.targetAero)}<button data-do="wing-slow" class="soft"></button></div>
    <details class="wing-evidence"><summary>${t('角度与赛历依据','Angle & timeline sources')} ${icon('ChevronDown',14)}</summary>
    <p>${note}</p>
    <div>${mcl?`${external(mount.source,'McLaren · Monza')} ${external(mclarenWingTimeline,'Formula 1 · H-wing')} ${external(mclarenWingVariants,'McLaren · Baku')} ${external(wingRegulation,'FIA C3.11.6')}`:`${external(raceDebut,t('F1 迈阿密','F1 Miami'))} ${fer?external(testDebut,t('F1 测试','F1 test')):''}
    ${external(actuatorSource,t('执行器对照','Actuator layouts'))} ${external(slotSource,t('开口对照','Slot height'))}
    ${external(mount.source,fer?'The Race':'Motorsport')} ${fer?external(alternateEstimate,'Motorsport'):''}`}</div></details>
  </section>`
}
export function syncWing(s:Studio){
  const mount=wing(s.car.team.id)
  const slider=document.querySelector<HTMLInputElement>('#wing-progress')
  if(!mount||!slider)return
  const turn=flapAngle(s.car.team.id,s.aero,s.car.flip)
  document.getElementById('flaps')?.setAttribute('transform',`rotate(${turn*180/Math.PI} ${mount.x} ${mount.y})`)
  const ram=document.getElementById('wing-ram')
  if(ram){
    const joint=s.car.team.id==='mcl'?mclRodJoint(turn):rodJoint(turn)
    ram.setAttribute('x2',String(joint.x));ram.setAttribute('y2',String(joint.y))
  }
  slider.value=String(Math.round(100*s.aero))
  slider.style.setProperty('--level',slider.value+'%')
  slider.parentElement!.querySelector('output')!.value=slider.value+'%'
  const button=document.querySelector<HTMLButtonElement>('[data-do=wing-slow]')!
  if(button.getAttribute('aria-pressed')!==String(s.slowWing)){
    button.setAttribute('aria-pressed',String(s.slowWing))
    button.innerHTML=s.slowWing?icon('Pause',13)+t('暂停','Pause'):icon('Play',13)+t('慢放','Slow')
  }
  document.querySelectorAll<HTMLButtonElement>('[data-aero]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.aero)===s.targetAero)))
}
