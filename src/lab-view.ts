import {icon,t,type SymbolName} from './ui'
import type {Part} from './car'
import type {Studio} from './studio'

export type LabParams=Record<string,string|number>
export type LabLaunch={name:string,values?:URLSearchParams}
export const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
export function numeric(p:URLSearchParams,key:string,fallback:number,min:number,max:number){
  const raw=p.get(key)
  return raw&&Number.isFinite(+raw)?clamp(+raw,min,max):fallback
}
export function choice<T extends string>(p:URLSearchParams,key:string,values:readonly T[],fallback:T){
  const raw=p.get(key) as T
  return values.includes(raw)?raw:fallback
}
export function params(values:LabParams){
  const result=new URLSearchParams()
  for(const [k,v] of Object.entries(values))result.set(k,String(v))
  return result
}
export function action(id:string,label:string,name?:SymbolName,selected?:boolean,value=''){
  const press=selected===undefined?'':` aria-pressed="${selected}"`
  return `<button type="button" data-act="${id}" data-value="${value}"${press}>${name?icon(name,16):''}${label}</button>`
}
export function buttons(id:string,items:[string,string][],current:string){
  return `<div class="lab-options">${items.map(([value,caption])=>action(id,caption,undefined,value===current,value)).join('')}</div>`
}
export function heading(code:string,title:string,explanation:string){
  return `<div class="lab-intro"><small>${code}</small><h2>${title}</h2><p>${explanation}</p></div>`
}
export const field=(title:string,html:string)=>`<div class="lab-field"><h3>${title}</h3>${html}</div>`
export function stat(key:string,caption:string,unit:string,value='–'){
  return `<span><small>${caption}</small><strong data-stat="${key}">${value}</strong><i>${unit}</i></span>`
}
export function textAt(node:Element|null,value:string){
  if(node&&node.textContent!==value)node.textContent=value
}
export function setPressed(root:HTMLElement,name:string,value:string){
  for(const b of root.querySelectorAll<HTMLButtonElement>('[data-act="'+name+'"]'))b.setAttribute('aria-pressed',String(b.dataset.value===value))
}
export function dial(id:string,caption:string,min:number,max:number,value:number,unit='',step=1){
  return `<label class="range"><span>${caption}</span><output>${value}${unit}</output><input type="range" data-dial="${id}" min="${min}" max="${max}" value="${value}" step="${step}" data-unit="${unit}" style="--level:${(value-min)/(max-min)*100}%"></label>`
}
export type LabShell={
  s:Studio,deck:HTMLElement,hud:HTMLElement,panel:HTMLElement,stage:HTMLElement,
  show:(next:LabLaunch)=>void
}
export interface Experiment{
  render():void
  act(id:string,value:string):void
  input?(id:string,value:string,commit:boolean):void
  key?(e:KeyboardEvent):boolean
  select?(part:Part,point?:import('three').Vector3,layer?:string):void
  tick?(dt:number):boolean
  draw?():void
  reset?():void
  settings():LabParams
  dispose():void
}
export const note=(zh:string,en:string)=>`<p class="lab-note">${t(zh,en)}</p>`
