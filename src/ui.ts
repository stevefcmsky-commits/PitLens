import {Globe,ArrowUpRight,ArrowLeft,ArrowRight,ChevronRight,ChevronDown,ChevronLeft,Plus,Minus,X,
  Flag,Gauge,Boxes,Layers,Eye,EyeOff,Minimize,Maximize,Wind,Cloud,Fan,Mouse,Orbit,Pause,Play,RotateCcw,
  Timer,Camera,StepBack,StepForward,Aperture,Info,Radio,RefreshCw,ArrowLeftRight,Focus,View,Copy,Check} from 'lucide'
import {guide} from './parts'
import type {Part} from './car'
import type {Team} from './teams'

const symbols={Globe,ArrowUpRight,ArrowLeft,ArrowRight,ChevronRight,ChevronDown,ChevronLeft,Plus,Minus,X,
  Flag,Gauge,Boxes,Layers,Eye,EyeOff,Minimize,Maximize,Wind,Cloud,Fan,Mouse,Orbit,Pause,Play,RotateCcw,
  Timer,Camera,StepBack,StepForward,Aperture,Info,Radio,RefreshCw,ArrowLeftRight,Focus,View,Copy,Check}
// Compact silhouettes for the actions at the bottom of the showroom.
const racing={
  Wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM3 10q9-3 18 0M2.5 12l6 2.2 2 7.3M21.5 12l-6 2.2-2 7.3M10 12h4',
  PitTyre:'M9 2.5h6c3.6 0 6.5 4.25 6.5 9.5s-2.9 9.5-6.5 9.5H9c-3.6 0-6.5-4.25-6.5-9.5S5.4 2.5 9 2.5Zm6 0C11.4 2.5 8.5 6.75 8.5 12s2.9 9.5 6.5 9.5M17.8 12a2.8 5 0 1 1-5.6 0 2.8 5 0 0 1 5.6 0Z',
  Airflow:'M2 7h4c5 0 4-4 10-4h6M2 11h4c6 0 5-4 11-4h5M2 15h6c5 0 6 2 10 2h4M2 19h6c5 0 6 2 10 2h4M14 13l4-2h4',
  Markers:'M8 3H5L3 5v3m13-5h3l2 2v3M8 21H5l-2-2v-3m13 5h3l2-2v-3M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 12h.01',
  Turntable:'M6.5 7C3.8 7.9 2 9.5 2 11.6c0 3.2 4.5 5.9 10 5.9s10-2.7 10-5.9c0-2.1-1.8-3.7-4.5-4.6M9 14l3.5 3.5L9 21M12 3v7',
  ShareView:'M4 11v9h16v-9M12 15V3M7 8l5-5 5 5',
  AudioOn:'M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4',
  AudioOff:'M3 10v4M7 7v6M11 5v4m0 6v4m4-8v6M19 10v4M3 21 21 3'
}
export type SymbolName=keyof typeof symbols|keyof typeof racing
export function icon(key:SymbolName,size=18){
  if(key in racing)return `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.58" stroke-linecap="round" stroke-linejoin="round"><path d="${racing[key as keyof typeof racing]}"/></svg>`
  const items=symbols[key as keyof typeof symbols].map(([tag,attrs])=>{
    const props=Object.entries(attrs).map(([k,v])=>`${k}="${v}"`).join(' ')
    return `<${tag} ${props}/>`
  })
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${items.join('')}</svg>`
}
export const $=<E extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<E>(selector)!
export const en=()=>document.documentElement.lang==='en'
export const t=(chinese:string,english:string)=>en()?english:chinese
export const nameOf=(key:Part)=>guide[key][en()?1:0]
export const teamName=(team:Team)=>t(team.zh,team.name)
export const pad=(n:number)=>String(n).padStart(2,'0')
export const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const external=(url:string,title:string)=>`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(title)} ${icon('ArrowUpRight',14)}</a>`
export const keyButton=(action:string,label:string,svg:SymbolName,active=false)=>`<button class="square${active?' on':''}" data-do="${action}" aria-label="${label}" title="${label}">${icon(svg)}</button>`
export const logo=`<svg class="sign" width="72" height="27" viewBox="0 0 180 68" fill="currentColor" role="img" aria-label="APEXFORM"><path class="peak" d="M1 65C29 62 52 49 71 33C82 23 88 11 90 2C89 24 80 43 66 50C50 58 24 64 1 65Z M90 2C93 14 100 27 114 39C135 55 160 63 179 65C153 66 128 61 109 53C97 44 91 22 90 2Z"/><path class="compact" transform="translate(26 4)" d="M0 58C23 54 38 42 49 29C57 20 62 10 64 2C63 24 54 42 44 48C34 54 18 58 0 58Z M64 2C67 11 72 21 80 30C93 43 108 54 128 58C110 58 94 54 84 48C74 40 65 24 64 2Z"/></svg><svg class="wordmark" width="220" height="18" viewBox="0 0 900 74" role="img" aria-label="APEXFORM" fill="currentColor"><path class="glyphs" fill-rule="evenodd" d="M42 71 96 5H104L151 60H140L100 11Z M172 60V5H219C239 5 252 12 252 23C252 34 237 36 218 36H179V60Z M179 8V33H218C233 33 243 30 243 22S233 8 218 8Z M271 5H345V8H279V28H339V31H279V57H345V60H271Z M366 5H379L452 60H440Z M474 5H546V8H482V28H537V31H482V60H474Z M603 4H622C644 4 654 13 654 32S644 61 622 61H603C576 61 560 52 560 32S576 4 603 4Z M603 7H622C638 7 645 14 645 32S638 58 622 58H603C579 58 569 50 569 32S579 7 603 7Z M675 60V5H723C745 5 757 12 757 22C757 32 741 36 722 36H682V60Z M682 8V33H722C739 33 748 30 748 22S739 8 722 8Z M783 5H791L834 43 876 5H885V60H877V13L834 51 790 13V60H783Z"/><path class="glyphs" d="M446 5H452L370 60H363Z M717 33H728L763 60H752Z"/><path class="sweep" d="M19 68C87 59 103 35 147 25C180 18 217 24 266 34C229 29 185 25 151 31C108 42 85 63 19 68Z"/></svg>`
export const brand=()=>`<button class="brand" data-mode="studio" aria-label="APEXFORM">${logo}</button>`
let hide=0
export function toast(s:string){
  const el=$('#toast')
  el.textContent=s;el.hidden=false
  clearTimeout(hide);hide=window.setTimeout(()=>el.hidden=true,3400)
}
export function range(id:string,label:string,min:number,max:number,value:number,unit:string,step=1){
  return `<label class="range" for="${id}"><span>${label}</span><output for="${id}">${value}${unit}</output><input type="range" id="${id}" min="${min}" max="${max}" value="${value}" step="${step}" style="--level:${100*(value-min)/(max-min)}%"></label>`
}
export function level(el:HTMLInputElement,unit:string){
  const percent=100*(el.valueAsNumber-Number(el.min))/(Number(el.max)-Number(el.min))
  el.style.setProperty('--level',percent+'%')
  el.parentElement!.querySelector('output')!.value=el.value+unit
}
export function aeroControl(straight:number,action=''){
  return `<div class="label">${t('主动空气动力学','Active aerodynamics')}${action}</div><div class="switch aero">
  <button data-aero="0" aria-pressed="${!straight}">${t('弯道模式','Corner Mode')}</button>
  <button data-aero="1" aria-pressed="${!!straight}">${t('直道模式','Straight Mode')}</button></div>`
}
