import type {Part} from './car'

// Each part first lines up with the locating faces, then travels along
// the fitting axis. Distances are display offsets in metres.
type Track=[number,number,number,number,number,number,number,number,number]
const travel:Record<Part,Track>={
  // delay, lift, fore/aft, lateral, pitch, yaw, final slide X/Y/Z
  chassis:[0,0,0,0,0,0,0,0,0],
  battery:[0,-.16,0,.9,0,-.06,0,-.16,0],
  electric:[.20,.26,.42,.51,.035,.14,.13,0,0],
  v6:[0,.87,.38,0,.085,0,.19,0,0],
  turbo:[0,.65,.37,0,-.07,0,0,.12,0],
  gearbox:[.13,.15,1,0,-.05,0,.21,0,0],
  exhaust:[.21,.36,.83,0,.07,0,.19,0,0],
  'rain-light':[.31,.10,1,0,0,0,.18,0,0],
  floor:[0,-.23,0,0,0,0,0,-.11,0],
  boards:[.23,-.13,-.15,.49,.03,.11,0,0,.09],
  'front-suspension':[0,.18,-.14,.59,-.085,.09,0,0,.16],
  'rear-suspension':[.075,.22,.16,.65,.065,-.09,0,0,.16],
  brakes:[.24,.14,0,.84,0,0,0,0,.13],
  cockpit:[0,.8,-.13,0,.10,0,0,.19,0],
  halo:[.19,1.21,-.21,0,.13,0,0,.15,0],
  mirrors:[.27,.31,-.28,.41,.035,.15,0,0,.07],
  cameras:[.24,.88,.16,0,-.04,0,0,.15,0],
  sidepods:[0,.21,.06,.89,-.04,-.12,0,0,.16],
  'engine-cover':[.19,1.01,.49,0,.135,0,0,.15,0],
  nose:[0,.42,-.58,0,-.12,0,-.19,0,0],
  'front-wing':[.19,.12,-.82,0,-.052,0,-.23,0,0],
  'front-plates':[.29,.14,-.82,.21,0,-.03,0,0,.09],
  'rear-wing':[0,.62,.43,0,.11,0,0,.13,0],
  'rear-plates':[.16,.56,.38,.35,0,.075,0,0,.11],
  ftm:[.11,.18,.6,0,.11,0,.11,0,0],
  'front-wheels':[.13,.024,0,.62,0,0,0,0,.19],
  'rear-wheels':[0,.024,0,.62,0,0,0,0,.19]
}
export const durations=[0,1.74,2.12,2.35,1.65,2.33,2.58,2.36,2.14,1.88,2.62]
export function smooth(x:number){
  const t=Math.max(0,Math.min(1,x))
  return t*t*t*(10+t*(-15+6*t))
}
export function fitting(key:Part,side:number,u:number){
  const [delay,y,x,z,pitch,yaw,fx,fy,fz]=travel[key]
  const t=(u-delay)/(1-delay)
  const approach=1-smooth(t/.59)
  const slide=1-smooth((t-.54)/.30)
  const align=1-smooth((t-.08)/.43)
  const wheel=key.endsWith('wheels')
  return {
    x:x*approach+fx*(slide-approach),
    y:y*approach+fy*(slide-approach),
    z:(z*approach+fz*(slide-approach))*side,
    yaw:yaw*side*align,pitch:wheel?.24*align:pitch*align,
    // Slotting into the hub should never change the wheel's centre height.
    remaining:slide
  }
}
