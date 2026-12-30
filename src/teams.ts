export const teams = [
  // Race number on the original model, independent of the selected session.
  {id:'fer', name:'Ferrari', full:'Scuderia Ferrari', zh:'法拉利', car:'SF-26', pu:'Ferrari', accent:'#ff333e', no:44},
  {id:'mcl', name:'McLaren', full:'McLaren', zh:'迈凯伦', car:'MCL40', pu:'Mercedes', accent:'#ff8627', no:1},
  {id:'mer', name:'Mercedes', full:'Mercedes-AMG', zh:'梅赛德斯', car:'W17', pu:'Mercedes', accent:'#16e5c7', no:63},
  {id:'rbr', name:'Red Bull', full:'Red Bull Racing', zh:'红牛', car:'RB22', pu:'Red Bull Ford', accent:'#658fff', no:3},
  {id:'amr', name:'Aston Martin', full:'Aston Martin', zh:'阿斯顿·马丁', car:'AMR26', pu:'Honda', accent:'#2cc6a4', no:14},
  {id:'wil', name:'Williams', full:'Williams Racing', zh:'威廉姆斯', car:'FW48', pu:'Mercedes', accent:'#4c9bff', no:23},
  {id:'alp', name:'Alpine', full:'Alpine', zh:'阿尔派', car:'A526', pu:'Mercedes', accent:'#fa91c1', no:10},
  {id:'haa', name:'Haas', full:'Haas F1 Team', zh:'哈斯', car:'VF-26', pu:'Ferrari', accent:'#ff565d', no:87},
  {id:'vca', name:'Racing Bulls', full:'Racing Bulls', zh:'小红牛', car:'VCARB 03', pu:'Red Bull Ford', accent:'#9cacff', no:41},
  {id:'aud', name:'Audi', full:'Audi', zh:'奥迪', car:'R26', pu:'Audi', accent:'#ff5339', no:27},
  {id:'cad', name:'Cadillac', full:'Cadillac', zh:'凯迪拉克', car:'MAC-26', pu:'Ferrari', accent:'#e0c389', no:11}
] as const
export type Team = typeof teams[number]
export type TeamID = Team['id']
// Regular 2026 pairings for the garage. Substitutes belong to a recorded
// qualifying session and must never replace a teammate in the showroom.
export const seasonNumbers:Record<TeamID,readonly [number,number]>={
  fer:[44,16],mcl:[1,81],mer:[63,12],rbr:[3,6],amr:[14,18],wil:[23,55],
  alp:[10,43],haa:[87,31],vca:[41,30],aud:[27,5],cad:[11,77]
}
export const teamById=(id:string)=>teams.find(t=>t.id===id) ?? teams[0]
export const seasonSource='https://www.fia.com/sites/default/files/media_kit_2026_gb_03.06_1.pdf#page=44'
export const techSource='https://www.formula1.com/en/latest/article/the-beginners-guide-to-the-2026-regulations.6j0tS0hrHG2T01tpmK6XYz'
export const teamSource='https://www.formula1.com/en/teams'
export const fiaSource='https://www.fia.com/documents/championships/fia-formula-one-world-championship-14/season/season-2026-2072'
