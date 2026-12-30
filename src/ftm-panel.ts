import type {Part} from './car'
import {reports,sourceUrl,component} from './filings'
import {tailDates,type ExhaustWing} from './ftm'
import {t,external,icon} from './ui'

const f1='https://www.formula1.com/en/latest/article/ferraris-aerodynamic-advantage-that-mercedes-tried-to-emulate-in-madrid.1XU3fx0wRfhZq0MB7oSr8v'
const miami='https://www.giorgiopioladesign.com/news/3144/ferrari-sf-26-x-ray-secrets-miami-mega-package/'
const monza='https://www.giorgiopioladesign.com/news/4033/f1-spanish-gp-ferrari-works-rear-downforce-sf-26/'
export function tailLink(key:Part){
  const isTail=key==='ftm'
  return `<button class="tail-link" data-part="${isTail?'rear-wing':'ftm'}">${icon('Focus',15)}
    ${isTail?t('查看上方的 Macarena 尾翼','Inspect Macarena above'):t('查看排气口后的 FTM 小翼','Inspect FTM at the exhaust')}${icon('ChevronRight',15)}</button>`
}
export function tailPanel(tail:ExhaustWing){
  const variants=[
    [t('迈阿密','Miami'),t('中央小翼后缘呈勺形，两侧有较小的导流片。它们把排气引向上方，影响扩散器出口和尾翼下表面的气流。','A spoon-shaped central vane and smaller side vanes direct the exhaust upward, influencing flow at the diffuser exit and beneath the rear wing.')],
    [t('奥地利','Austria'),t('拿掉中央导流件，观察排气口露出的面积。车队申报这是自由练习赛的数据采集与相关性测试。','The centre vane is removed and the pipe is exposed. Ferrari filed this as a free-practice test to collect data and check correlation.')],
    [t('蒙扎','Monza'),t('中央小翼增加贯通缝，两侧小翼裁短。法拉利为低阻赛道调整气动配置，申报没有给出具体阻力收益。','A slot crosses the central vane and the side vanes are trimmed. This circuit-specific package targeted lower drag. The filing gives no measured gain.')]
  ]
  const i=tail.variant,date=tailDates[i],report=reports.find(r=>r.date===date)
  const row=report?.teams.fer.find(r=>component(r[2],'fer').part==='ftm')
  return `<section class="tail-panel">
    <small>FLICK TAIL MODE · SF-26</small>
    <p>${t('这片小翼固定在排气口后方。切换直道模式时，上方尾翼翻转，FTM 自身保持固定。','This fixed vane sits just behind the exhaust. In Straight Mode the rear wing rotates while FTM stays put.')}</p>
    <div class="switch">${variants.map(([name],n)=>`<button data-tail="${n}" aria-pressed="${i===n}">${name}</button>`).join('')}</div>
    <div class="tail-source"><small>${date}</small>${row&&report?external(sourceUrl(report,row[0]),'FIA · P.'+row[0]):''} ${external(f1,'F1')} ${external(i===2?monza:miami,'Piola')}</div>
    <p>${variants[i][1]}</p>
    <small>${t('几何为公开资料重建。三个版本用于对照，未模拟排气喷流。','Geometry reconstructed from reporting. Three examples for comparison. Exhaust jets are not simulated.')}</small>
  </section>`
}
