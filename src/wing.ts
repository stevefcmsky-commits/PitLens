// McLaren's own Monza briefing confirms a leading-edge-down 180° rotation
// with a centre actuator. Its geometry remains a fitted exhibition model.
export const mclarenWingSource='https://www.mclaren.com/racing/formula-1/2026/italian-grand-prix/the-briefing/'
export const mclarenWingVariants='https://www.mclaren.com/racing/formula-1/2026/azerbaijan-grand-prix/the-briefing/'
export const mclarenWingTimeline='https://www.formula1.com/en/latest/article/why-mclaren-have-named-their-rotating-wing-the-h-wing.DYMNboAlZ2j5EGSLkbrbU'
export const wingRegulation='https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_19_-_2026-06-25.pdf#page=41'

// Coordinates refer to these display meshes. The pivot is estimated, and
// neither the animation nor the drawings are an ECU position recording.
export const mechanism={
  fer:{x:2.335,y:.986,turn:-225,label:'Macarena',
    source:'https://www.the-race.com/formula-1/gary-andersons-verdict-on-ferraris-astonishing-upside-down-wing/'},
  mcl:{x:2.225,y:.958,turn:180,label:'H-wing',source:mclarenWingSource},
  rbr:{x:2.189,y:.973,turn:160,label:'RB22',
    source:'https://www.motorsport.com/f1/news/exclusive-the-story-behind-red-bull-and-verstappens-f1-turnaround-in-miami/10818411/'}
}
export const alpineSource='https://www.motorsport.com/f1/news/why-alpine-is-nervous-about-its-unique-2026-f1-rear-wing-setup/10797363/'
export const actuatorSource='https://es.motorsport.com/f1/news/comparativa-alas-ferrari-red-bull-2026/10820454/'
export const slotSource='https://www.formula1.com/en/latest/article/how-ferrari-and-red-bulls-innovative-upside-down-rear-wings-compare.1ZguF0OkLRJNIlWvt7C0HY.1ZguF0OkLRJNIlWvt7C0HY'
export const raceDebut='https://www.formula1.com/en/latest/article/tech-weekly-inside-ferrari-and-red-bulls-innovative-macarena-rear-wings-used-in-miami.Dyov5zQ7LegtifcVpjcIv'
export const testDebut='https://www.formula1.com/en/latest/article/from-a-six-wheeled-car-to-the-flip-flop-wing-8-of-the-wildest-tech.1GRhOeOV4saRcrbvxWYMtG'
export const alternateEstimate='https://www.motorsport.com/f1/news/exclusive-the-story-behind-red-bull-and-verstappens-f1-turnaround-in-miami/10818411/'
export function wing(id:string){
  return id==='fer'||id==='rbr'||id==='mcl'?mechanism[id]:undefined
}
export function flapAngle(id:string,progress:number,flip:boolean){
  return (flip?wing(id)?.turn??-21:-21)*Math.PI/180*progress
}
// The end pivot on the RB22 is above the lower flap. Its radius lifts
// the flap as it inverts. The central ram changes length with that radius.
export const ramBase={x:2.169,y:.971}
export function rodJoint(turn:number){
  const {x,y}=mechanism.rbr,dx=2.213-x,dy=.864-y
  return {x:x+dx*Math.cos(turn)-dy*Math.sin(turn),y:y+dx*Math.sin(turn)+dy*Math.cos(turn)}
}
// Fitted linkage attachment points, not actual MCL40 hydraulic dimensions.
export const mclRamBase={x:2.008,y:.986}
export function mclRodJoint(turn:number){
  const {x,y}=mechanism.mcl,dx=2.176-x,dy=.902-y
  return {x:x+dx*Math.cos(turn)-dy*Math.sin(turn),y:y+dx*Math.sin(turn)+dy*Math.cos(turn)}
}
export function transition(at:number){
  const x=Math.min(1,Math.max(0,at))
  return x*x*(3-2*x)
}
export function slowTravel(seconds:number){
  const cycle=seconds%5.2
  return transition(cycle<=2.6?cycle/2:(4.6-cycle)/2)
}
export function resumeTravel(progress:number,clock:number){
  // Keep direction and dwell time if playback was paused. When starting
  // from a manual position, invert smoothstep to avoid a visible jump.
  if(Math.abs(slowTravel(clock)-progress)<1e-7)return clock
  return 1-2*Math.sin(Math.asin(1-2*Math.min(1,Math.max(0,progress)))/3)
}
