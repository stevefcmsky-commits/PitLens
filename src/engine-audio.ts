import steadySample from '../assets/steady.wav'
import samples from '../assets/drive.wav'
import type {Dynamics} from './dynamics'
import {clamp} from './contact'

// Mono loops edited in tools/drive-samples.py. The measured references are
// playback anchors, not telemetry from a specific engine or a 2026 recording.
let bank:AudioBuffer[]|undefined
function buffers(c:AudioContext){
  if(bank)return bank
  const pcm=new Int16Array(samples.buffer,samples.byteOffset+44,(samples.byteLength-44)/2)
  let pos=0
  const steady=c.createBuffer(1,(steadySample.byteLength-44)/2,24000)
  steady.copyToChannel(Float32Array.from(new Int16Array(steadySample.buffer,steadySample.byteOffset+44,steady.length),n=>n/32768),0)
  return bank=[.84,1.135,1.49,.81,.55].map(duration=>{
    const end=pos+Math.round(24000*duration),clip=c.createBuffer(1,end-pos,24000)
    clip.copyToChannel(Float32Array.from(pcm.subarray(pos,end),n=>n/32768),0)
    pos=end
    return clip
  }).concat(steady)
}

export type Rolling=Pick<Dynamics,'longitudinal'> & Partial<Pick<Dynamics,'tyres'|'sideSpeed'|'kerb'|'runoff'>>

export class Motor {
  private level:GainNode
  private cut:GainNode
  private exhaust:BiquadFilterNode
  private tyre:BiquadFilterNode
  private sources:AudioBufferSourceNode[]=[]
  private layers:ReturnType<Motor['loop']>[]
  private lastGear=0
  private pedal=0
  private c:AudioContext
  constructor(c:AudioContext,dest:AudioNode,noise:AudioBuffer){
    this.c=c
    this.level=c.createGain();this.level.gain.value=0;this.level.connect(dest)
    this.cut=c.createGain();this.cut.connect(this.level)
    const filter=(dest:AudioNode,hz:number)=>{
      const f=c.createBiquadFilter()
      f.type='lowpass';f.frequency.value=hz;f.Q.value=-3;f.connect(dest)
      return f
    }
    const engine=this.exhaust=filter(this.cut,1600)
    const rubber=this.tyre=filter(this.level,2400)
    const [idle,load,lift,corner,lock,steady]=buffers(c)
    this.layers=[this.loop(idle,engine,-.06),this.loop(load,engine,.11),this.loop(lift,engine,-.16),
      this.loop(corner,rubber,-.18),this.loop(lock,rubber,.15),
      this.loop(noise,filter(this.level,610),.36),this.loop(noise,filter(this.level,345),-.36),this.loop(steady,engine,.06)]
  }
  private loop(buffer:AudioBuffer,dest:AudioNode,side:number){
    const c=this.c,source=c.createBufferSource(),volume=c.createGain(),pan=c.createStereoPanner()
    source.buffer=buffer;source.loop=true;volume.gain.value=0;pan.pan.value=side
    source.connect(volume);volume.connect(pan);pan.connect(dest)
    source.start(c.currentTime,Math.random()*buffer.duration)
    this.sources.push(source)
    return (rate:number,gain:number,time:number,position=side)=>{
      const t=c.currentTime
      source.playbackRate.setTargetAtTime(rate,t,.022)
      volume.gain.setTargetAtTime(gain,t,time)
      pan.pan.setTargetAtTime(position,t,.049)
    }
  }
  update(rpm:number,gas:number,gear:number,cockpit:boolean,d:Rolling,radio:boolean){
    const t=this.c.currentTime,vel=Math.hypot(d.longitudinal,d.sideSpeed??0)
    const speed=clamp(vel/88),high=clamp((rpm-4000)/4000),rev=clamp((rpm-3400)/8600)
    const [low,load,lift,corner,lock,air,road,steady]=this.layers
    this.level.gain.setTargetAtTime(radio?.23:1,t,.038)
    const blip=this.lastGear>gear,shift=this.lastGear&&this.lastGear!==gear
    const release=Math.max(0,this.pedal-gas)
    this.pedal=gas;this.lastGear=gear
    // Isolate the gear cut from the running volume updates and the contact
    // noise. Blip on a downshift, briefly interrupt torque on an upshift.
    if(shift){
      const env=this.cut.gain
      env.cancelScheduledValues(t)
      env.setTargetAtTime(blip?1.22:.18,t,.007)
      env.setTargetAtTime(1,t+(blip?.053:.046),.017)
    }
    const power=blip?.86:gas
    this.exhaust.frequency.setTargetAtTime((cockpit?.66:1)*(1700+rev*1550+power*4450),t,.035)
    // Independent raw recordings of the same combustion order create slow
    // beating/pumping even at a fixed RPM and throttle. Make the phase-stable
    // hybrid-era recording reconstruction the single continuous engine body
    // at every gear; allow the raw load/lift detail only as a quiet texture.
    // The throttle controls exhaust filtering and total power, not two
    // competing full-volume clocks. Actual shifts still use the torque cut.
    const lowGain=(1-high)*(.145+.22*power)
    const loadGain=(.09+.47*power)*(.31+.69*Math.sqrt(rev))
    const liftGain=(.083+.205*(1-power)+release*.2)*(.19+.81*high)
    const sustained=Math.hypot(lowGain*1.10,loadGain*(1.10-.18*clamp((gear-5)/3)),liftGain*(1.30-.95*power))
    const texture=.035
    low(rpm/4000,lowGain*texture,.045)
    load(rpm/10960,loadGain*texture*power,.043)
    lift(rpm/9280,liftGain*texture*(1-power),.035)
    steady(rpm/10960,sustained,.043)
    // Tyre layers follow the hottest patch, with direction weighted by
    // each tyre's contribution. A stationary wheel at rest makes no noise.
    let scrub=0,slide=0,balance=0,total=0,thump=0
    if(d.tyres)for(const tyre of d.tyres){
      scrub=Math.max(scrub,tyre.scrub);slide=Math.max(slide,tyre.skid)
      thump=Math.max(thump,tyre.vibration)
      balance-=tyre.side*(tyre.scrub+tyre.skid);total+=tyre.scrub+tyre.skid
    }
    const side=.55*balance/Math.max(.1,total),inside=cockpit?.74:1
    this.tyre.frequency.setTargetAtTime(inside*(1800+speed*1150),t,.068)
    corner(.64+speed*.19+scrub*.052,scrub*inside*(.34-slide*.18),.022,side-.09)
    lock(.69+speed*.17+slide*.05,slide*inside*.33,.016,side+.09)
    air(1,.25*speed**1.55*(cockpit?1.2:.72),.13)
    road(.8+speed*.48,Math.sqrt(speed)*(.105+.28*(d.kerb??0)+.36*(d.runoff??0)+.38*thump),.012)
  }
  stop(){
    const t=this.c.currentTime
    this.level.gain.setTargetAtTime(0,t,.036)
    for(const source of this.sources)source.stop(t+.22)
  }
}
