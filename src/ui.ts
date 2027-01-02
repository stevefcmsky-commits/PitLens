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
export const logo=`<svg class="sign" width="64" height="30" viewBox="0 0 128 60" fill="currentColor" role="img" aria-label="APEXFORM compact mark"><path class="compact" d="M2 7C29 2 47 6 64 25L105 55H94L60 31C44 11 25 9 2 7Z M2 55C29 51 45 42 60 29C78 13 97 4 126 7C101 11 84 18 67 34C45 53 25 58 2 55Z"/></svg><svg class="wordmark" width="220" height="25" viewBox="0 -14 900 102" role="img" aria-label="APEXFORM" fill="currentColor"><path class="letterform" d="M48.58 60.00L107.67 6.00L162.31 60.00M191.30 60.00V7.00H238.14C260.44 7.00 273.82 13.00 273.82 23.00S260.44 35.00 238.14 35.00H191.30M379.75 7.00H329.57C308.39 7.00 298.35 18.00 298.35 32.50S308.39 58.00 329.57 58.00H379.75M512.92 60.00V31.00C512.92 16.00 524.78 7.00 542.11 7.00H575.85M512.92 33.00H564.91M629.65 7.00H635.13C657.92 7.00 671.60 16.00 671.60 32.50S657.92 58.00 635.13 58.00H629.65C605.94 58.00 592.26 49.00 592.26 32.50S605.94 7.00 629.65 7.00Z M696.23 60.00V7.00H734.53C753.68 7.00 764.62 13.00 764.62 23.00S753.68 36.00 734.53 36.00H697.14M733.62 36.00L770.09 60.00M794.72 60.00V9.00L838.49 44.00L881.35 9.00V60.00" stroke="currentColor" stroke-width="5.2" stroke-linecap="butt" stroke-linejoin="round" fill="none"/><path class="sweep" d="M43.00 1.00C166.77 -14.00 301.70 -16.00 380.87 -8.00C412.09 -2.00 432.16 17.00 450.00 29.00C466.42 43.00 487.39 60.00 512.01 66.00C568.55 79.00 628.74 77.00 707.17 70.00C631.48 83.00 564.91 84.00 510.19 72.00C483.74 65.00 462.77 46.00 446.65 35.00C425.47 20.00 403.17 5.00 379.75 0.00C301.70 -10.00 166.77 -8.00 43.00 1.00Z M155.62 77.00C249.29 80.00 318.42 76.00 379.75 65.00C406.51 57.00 431.04 42.00 446.65 30.00C467.33 15.00 487.39 1.00 511.10 -5.00C588.62 -20.00 749.12 -15.00 877.70 -4.00C750.94 -9.00 590.44 -14.00 512.01 2.00C488.30 8.00 468.24 26.00 451.82 35.00C432.16 49.00 408.74 65.00 381.98 72.00C315.08 86.00 240.37 86.00 155.62 77.00Z"/></svg>`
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
