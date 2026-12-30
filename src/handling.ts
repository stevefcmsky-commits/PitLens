export type Setup={front:number,wing:number,ride:number,stiff:number}
export const neutral:Setup={front:0,wing:0,ride:0,stiff:100}
export type Fault='wing'|'tyre'|'floor'
// Illustrative coefficient-area curves, independent of the wind tunnel bake.
// All dimensions in SI except ride (mm) and speed (km/h).
export function load(speed:number,c:Setup,loss=0,fault?:Fault){
  const v=speed/3.6,q=.5*1.2*v*v
  const front=1.21+.044*c.front-.35*c.wing
  const rear=1.55-.72*c.wing
  const base=2.42-.0018*(c.ride-3)**2
  const f=front*(1-(fault==='wing'?.34*loss:0)),b=base*(1-(fault==='floor'?.57*loss:0))
  const drag=q*(.94+.014*c.front-.22*c.wing+(fault==='floor'?.15:fault==='wing'?.08:0)*loss)+(fault==='tyre'?loss*1600*Math.min(1,v/8):0)
  const down=q*(f+rear+b),balance=100*(f+.43*b)/(f+rear+b)
  const compression=down/(1060*c.stiff/100)
  return {down,drag,balance,compression}
}
export function stopDistance(speed:number,c:Setup){
  let d=0
  for(let v=speed/3.6;v>.01;){
    const {down,drag}=load(v*3.6,c)
    const a=(1.56*(800*9.81+down)+drag)/800
    const next=Math.max(0,v-a*.01)
    d+=(v+next)*.005;v=next
  }
  return d
}

export const faultTime=300
export const sampleMs=4
export const mass=800
const dt=sampleMs/1000
const ramp=(n:number)=>{n=Math.min(1,Math.max(0,n));return n*n*(3-2*n)}
const limit=(v:number,peak:number)=>Math.max(-peak,Math.min(v,peak))
export type PathSample=ReturnType<typeof load>&{
  v:number,x:number,z:number,yaw:number,loss:number,a:number,braking:number,
  decel:number,slip:number,steer:number,travel:number,flatTravel:number,vertical:number
}
export function incident(speed:number,fault:Fault,delay=.52,base=3.4,track=1.55){
  // Forward travel is -X in the viewer. A positive yaw rotates the nose to
  // the driver's left. Resolve front and rear forces in the body frame.
  let v=speed/3.6,x=0,z=0,w=0,yaw=0,lateral=0,steer=0
  let decel=0,travel=0,flatTravel=0,vertical=0,damping=0
  const front=.54*base,rear=base-front,weight=mass*9.81
  const frames:PathSample[]=[]
  for(let i=0;i<4000;i++){
    const a=Math.max(0,(i*sampleMs-faultTime)/1000)
    const loss=ramp(a/(fault==='tyre'?.215:fault==='wing'?.065:.14))
    const puncture=fault==='tyre'?loss:0
    const p=load(v*3.6,neutral,loss,fault)
    const braking=ramp((a-delay)/.215)
    const moving=ramp(v/5)
    // Load transfer and one friction circle per contact patch. The deflated
    // right-front loses lateral authority as its rolling resistance increases.
    const frontN=weight*rear/base+p.down*p.balance*.01+mass*decel*.276/base
    const rearN=Math.max(0,weight+p.down-frontN)
    const left=frontN*.5*1.61,right=left*(1-.76*puncture),aft=rearN*1.55
    const brakeDemand=braking*(weight+p.down)*1.5
    const bl=Math.min(.94*left,brakeDemand*.29),br=Math.min(.94*right,brakeDemand*.29)
    const ba=Math.min(.94*aft,brakeDemand*.42)
    const capacity=(muN:number,b:number)=>Math.sqrt(Math.max(0,muN**2-b*b))
    const speedRef=Math.max(6,v)
    const sideF=limit(137000*(1-.47*puncture)*(steer-(lateral+front*w)/speedRef),
      capacity(left,bl)+capacity(right,br))*moving
    const sideR=limit(-164000*(lateral-rear*w)/speedRef,capacity(aft,ba))*moving
    const dragMoment=-(puncture*1600*track*.5+(fault==='wing'?.058:fault==='floor'?.031:0)*p.down*loss)
    const torque=sideF*front-sideR*rear+(bl-br)*track*.5+dragMoment
    const slip=puncture*(.075+.53*braking)*moving
    const nextDecel=a>0?(p.drag+bl+br+ba)/mass:0
    // Impact response is integrated separately from the slower aero load.
    const bump=fault==='floor'?.027*Math.sin(Math.min(1,a/.082)*Math.PI):0
    damping+=dt*(3100*(bump-vertical)-41*damping)
    vertical+=dt*damping
    frames.push({...p,v,x,z,yaw,loss,a,braking,decel:nextDecel,slip,steer,travel,flatTravel,vertical})
    if(!v)break
    decel=nextDecel
    const next=Math.max(0,v-dt*decel)
    const advance=(next+v)*dt*.5
    const yawDelta=w*dt
    x+=advance*Math.cos(yaw)-dt*lateral*Math.sin(yaw)
    z+=advance*Math.sin(yaw)+dt*lateral*Math.cos(yaw)
    travel+=advance
    flatTravel+=(advance+track*.5*yawDelta)*(1-slip)/(1-.20*puncture)
    yaw+=yawDelta
    lateral=(lateral+dt*((sideF+sideR)/mass-v*w))*Math.min(1,next/4)
    w=(w+dt*torque/1110)*Math.min(1,next/4)
    // Corrective steering starts only once the driver reacts.
    const correction=limit(-yaw*.38-w*.13-.21*lateral/speedRef,.105)*braking*moving
    steer+=(correction-steer)*(1-Math.exp(-dt/.105))
    v=next
  }
  return frames
}
export function atTime(frames:PathSample[],ms:number){
  const t=Math.max(0,Math.min(ms/sampleMs,frames.length-1))
  const i=Math.floor(t),a=frames[i],b=frames[i+1]
  if(i===t||!b)return a
  const result={...a}
  for(const key of Object.keys(a) as (keyof PathSample)[])result[key]+=(b[key]-a[key])*(t-i)
  return result
}
