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
export const logo=`<svg class="sign" width="42" height="32" viewBox="0 0 64 48" fill="currentColor" aria-hidden="true"><path d="M1 44 16 4H24L40 44H30L20 16 11 44ZM11 30H29L32 37H8ZM35 4H63L59 12H44V23H58L54 31H44V44H35Z"/></svg><svg class="wordmark" width="146" height="18" viewBox="0 0 188 22" role="img" aria-label="APEXFORM" fill="none" stroke="currentColor" stroke-width="2.65" stroke-linecap="square" stroke-linejoin="bevel"><path d="M2 20 10 2 18 20M5.5 13H14.5 M25 20V2H37L40 5V10L37 13H25 M47 2H63M47 2V20H63M47 11H59 M70 2 86 20M86 2 70 20 M93 20V2H109M93 11H105 M120 2H130L134 6V16L130 20H120L116 16V6Z M141 20V2H153L156 5V10L153 13H141M149 13 158 20 M165 20V2L175 12 185 2V20"/></svg>`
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
