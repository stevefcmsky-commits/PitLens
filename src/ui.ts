import {ArrowUpRight,ArrowLeft,ArrowRight,ChevronRight,ChevronDown,ChevronLeft,Plus,Minus,X,
  Disc3,Scan,Rotate3D,Flag,Gauge,Boxes,Layers,Eye,EyeOff,Minimize,Maximize,Wind,Cloud,Fan,Mouse,Orbit,Pause,Play,RotateCcw,
  Timer,Camera,StepBack,StepForward,Aperture,Info,Volume2,VolumeX,Radio,Globe,RefreshCw,ArrowLeftRight,Focus,View,Share2,Copy,Check} from 'lucide'
import {guide} from './parts'
import type {Part} from './car'
import type {Team} from './teams'

const symbols={ArrowUpRight,ArrowLeft,ArrowRight,ChevronRight,ChevronDown,ChevronLeft,Plus,Minus,X,
  Disc3,Scan,Rotate3D,Flag,Gauge,Boxes,Layers,Eye,EyeOff,Minimize,Maximize,Wind,Cloud,Fan,Mouse,Orbit,Pause,Play,RotateCcw,
  Timer,Camera,StepBack,StepForward,Aperture,Info,Volume2,VolumeX,Radio,Globe,RefreshCw,ArrowLeftRight,Focus,View,Share2,Copy,Check}
export type SymbolName=keyof typeof symbols
export function icon(key:SymbolName,size=18){
  const items=symbols[key].map(([tag,attrs])=>{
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
export const logo=`<svg class="sign" width="42" height="32" viewBox="0 0 64 48" fill="currentColor" aria-hidden="true"><path d="M13 2H52C68 2 60 34 43 34H27L33 22H44C49 22 51 14 46 14H7ZM13 21H27L14 47H0Z"/></svg><b>PIT<span>LENS</span></b>`
export const brand=()=>`<button class="brand" data-mode="studio" aria-label="PitLens">${logo}</button>`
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
