import type {Dynamics} from './dynamics'
import assembly from '../assets/assembly.wav'
const mechanical={
  latch:[0,1.12,.64],pin:[1.12,.83,.62],rail:[1.95,.82,.60],clip:[2.77,.55,.57],
  engage:[3.32,2.26,.62],hoist:[5.58,2.05,.13]
} as const
type Mechanical=keyof typeof mechanical
// Play the full archival files at their source. Do not mix radio into the synthesized effects.
export const recordings={
  monaco:'https://livetiming.formula1.com/static/2021/2021-05-23_Monaco_Grand_Prix/2021-05-23_Race/TeamRadio/VALBOT01_77_20210523_144118.mp3',
  abuDhabi:'https://livetiming.formula1.com/static/2020/2020-12-13_Abu_Dhabi_Grand_Prix/2020-12-13_Race/TeamRadio/DANRIC01_3_20201213_142339.mp3'
}
export type Recording=keyof typeof recordings
class Sound {
  enabled=true
  private ctx?:AudioContext
  private master!:GainNode
  private noise!:AudioBuffer
  private stream?:ReturnType<Sound['bed']>
  private motor?:ReturnType<Sound['engineVoice']>
  private prepared:Partial<Record<Recording,HTMLAudioElement>>={}
  private radioChannel?:HTMLAudioElement
  private pending?:Recording
  private opening=false
  onRadio?:(clip?:Recording,error?:boolean)=>void
  private greeted=false
  onState?:()=>void
  get waiting(){return this.enabled&&(!!this.pending||this.ctx?.state==='suspended')}
  private lastSpeed=0
  private lastClick=-1
  constructor(){
    try{this.enabled=localStorage.getItem('pitlens-audio')!=='off'}catch{}
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){this.stopEngine();this.stopRadio();void this.ctx?.suspend()}
      else if(this.enabled){this.start();this.welcome()}
    })
  }
  prepareRadio(){
    if(!this.enabled||document.hidden)return
    for(const clip of ['monaco','abuDhabi'] as const){
      const audio=this.prepared[clip]=new Audio(recordings[clip])
      audio.preload='auto'
    }
  }
  welcome(){
    if(this.greeted||!this.enabled||document.hidden)return
    void this.radio('monaco',true)
  }
  toggle(){
    if(this.waiting){this.start();return}
    this.enabled=!this.enabled
    if(!this.enabled)this.stopRadio()
    this.start()
    try{localStorage.setItem('pitlens-audio',this.enabled?'on':'off')}catch{}
  }
  start(){
    if(!this.enabled){
      if(this.ctx)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.012)
      return
    }
    if(this.pending)void this.radio(this.pending,this.opening)
    // Native radio playback is available even on browsers without Web Audio.
    if(!window.AudioContext)return
    if(!this.ctx){
      const c=this.ctx=new AudioContext()
      c.onstatechange=()=>this.onState?.()
      this.master=c.createGain()
      this.master.gain.value=0
      this.master.connect(c.destination)
      this.noise=c.createBuffer(1,c.sampleRate*9,c.sampleRate)
      const data=this.noise.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    }
    const c=this.ctx
    if(c.state!=='running')void c.resume().catch(()=>{})
    this.master.gain.setTargetAtTime(.54,c.currentTime,.02)
  }
  // Four-stroke V6: the periodic wave spans two crank revolutions.
  // Staggered harmonics give the two banks different exhaust colours.
  private engineVoice(){
    const c=this.ctx!,level=c.createGain(),filter=c.createBiquadFilter()
    level.gain.value=0;level.connect(this.master)
    filter.type='lowpass';filter.Q.value=-5;filter.connect(level)
    const voices=[0,1].map(bank=>{
      const source=c.createOscillator(),pan=c.createStereoPanner()
      const re=new Float32Array(31),im=new Float32Array(31)
      for(let i=1;i<31;i++){
        const weight=(i===3?.64:i===6?.96:i%6===0?.46:i%3===0?.27:i===2?.32:.095)*Math.exp(-i/23)
        const phase=i*.14+bank*(i%6===0?.05:1.65)
        re[i]=Math.sin(phase)*weight;im[i]=Math.cos(phase)*weight
      }
      source.setPeriodicWave(c.createPeriodicWave(re,im))
      source.frequency.value=3500/120
      pan.pan.value=bank?.27:-.27
      source.connect(pan);pan.connect(filter);source.start()
      return source
    })
    const rumble=c.createBufferSource(),air=this.band(220,.6,filter)
    rumble.buffer=this.noise;rumble.loop=true;rumble.connect(air)
    const flutter=c.createGain()
    flutter.gain.value=21;air.connect(flutter)
    for(const voice of voices)flutter.connect(voice.detune)
    rumble.start()
    // Broad filtered tyre scrub follows contact-patch slip, not engine speed.
    const scrub=c.createGain(),rub=c.createBiquadFilter()
    scrub.gain.value=0;rub.type='bandpass';rub.Q.value=.78;rub.frequency.value=480
    rumble.connect(rub);rub.connect(scrub);scrub.connect(this.master)
    return {level,filter,rumble,air,voices,scrub,rub}
  }
  engine(rpm:number,gas:number,shift:boolean,cockpit:boolean,d:Pick<Dynamics,'frontSlip'|'rearSlip'|'spin'|'frontLock'|'rearLock'>){
    const c=this.ctx
    if(!c||!this.enabled||document.hidden||!rpm){this.stopEngine();return}
    const {level,filter,air,voices,scrub,rub}=this.motor??=this.engineVoice()
    const t=c.currentTime
    for(const [i,voice] of voices.entries())voice.frequency.setTargetAtTime(rpm/120*(1+i*.0014),t,.026)
    air.frequency.setTargetAtTime(110+rpm*.032,t,.04)
    filter.frequency.setTargetAtTime((cockpit?.72:1)*(590+gas*(90+rpm*.095)),t,.05)
    const duck=this.radioChannel?.26:1
    const volume=(.066+gas*.082)*duck
    const scrubAngle=Math.max(Math.abs(d.frontSlip),Math.abs(d.rearSlip))
    const slip=Math.min(1,Math.max(0,(scrubAngle-.074)*6,d.spin*2,d.frontLock*2,d.rearLock*2))
    rub.frequency.setTargetAtTime(360+slip*410,t,.06)
    scrub.gain.setTargetAtTime(slip*(cockpit?.093:.15)*duck,t,.055)
    if(shift){
      level.gain.cancelScheduledValues(t);level.gain.setTargetAtTime(.01,t,.009)
      level.gain.setTargetAtTime(volume,t+.072,.037)
    }else level.gain.setTargetAtTime(volume,t,.042)
  }
  stopEngine(){
    if(!this.motor||!this.ctx)return
    const {level,voices,rumble,scrub}=this.motor,t=this.ctx.currentTime
    scrub.gain.setTargetAtTime(0,t,.035)
    level.gain.cancelScheduledValues(t)
    level.gain.setTargetAtTime(0,t,.046)
    for(const node of [...voices,rumble])node.stop(t+.28)
    this.motor=undefined
  }
  private mechanics?:AudioBuffer
  private tools=new Set<AudioBufferSourceNode>()
  fitting(cue:Mechanical,rate=1,side=0){
    const c=this.ctx
    if(!c||!this.enabled||document.hidden||c.state!=='running')return
    if(!this.mechanics){
      // Mono PCM16 file with a conventional 44-byte WAV header.
      const pcm=new Int16Array(assembly.buffer,assembly.byteOffset+44,(assembly.byteLength-44)/2)
      this.mechanics=c.createBuffer(1,pcm.length,24000)
      this.mechanics.copyToChannel(Float32Array.from(pcm,x=>x/32768),0)
    }
    const source=c.createBufferSource(),volume=c.createGain(),pan=c.createStereoPanner()
    const [start,length,gain]=mechanical[cue]
    source.buffer=this.mechanics
    source.playbackRate.value=rate
    volume.gain.value=gain*(this.radioChannel?.3:1)
    pan.pan.value=Math.max(-.7,Math.min(.7,side))
    source.connect(pan);pan.connect(volume);volume.connect(this.master)
    this.tools.add(source)
    source.onended=()=>{source.disconnect();pan.disconnect();volume.disconnect();this.tools.delete(source)}
    source.start(c.currentTime,start,length)
  }
  stopFitting(){
    for(const source of this.tools)source.stop()
    this.tools.clear()
  }
  wrench(){
    const c=this.ctx
    if(!c||!this.enabled||this.radioChannel||document.hidden)return
    for(let i=0;i<5;i++){
      const t=c.currentTime+.031*i
      this.burst(this.master,t,720+i*70,.29,.046)
      this.tone(this.master,t,140+i*28,77,.088,.043)
    }
  }
  private band(hz:number,q:number,dest:AudioNode){
    const b=this.ctx!.createBiquadFilter()
    b.type='bandpass';b.frequency.value=hz;b.Q.value=q;b.connect(dest)
    return b
  }
  private bed(){
    const c=this.ctx!,gain=c.createGain()
    gain.gain.value=0;gain.connect(this.master)
    // Two wide, soft bands share a slow swell. The modulation oscillators
    // drive gain only, so there is no pitched motor whistle in the output.
    const source=c.createBufferSource()
    source.buffer=this.noise;source.loop=true
    const rolloff=c.createBiquadFilter(),wash=c.createGain(),surge=c.createGain()
    rolloff.type='lowpass';rolloff.Q.value=-5;rolloff.frequency.value=690
    wash.gain.value=.43
    const air=this.band(200,.54,wash),body=this.band(92,.64,rolloff)
    source.connect(air);source.connect(body)
    wash.connect(rolloff);rolloff.connect(surge);surge.connect(gain)
    const gust=(hz:number,depth:number,param:AudioParam)=>{
      const wave=c.createOscillator(),amount=c.createGain()
      wave.frequency.value=hz;amount.gain.value=depth
      wave.connect(amount);amount.connect(param);wave.start()
      return wave
    }
    const swell=gust(.134,.16,surge.gain),breeze=gust(.29,.112,wash.gain)
    // Two dark, unequal returns give the air a sense of space on headphones.
    // No feedback loop, so stop and mute also silence the returns.
    for(const side of [-1,1]){
      const delay=c.createDelay(.45),pan=c.createStereoPanner(),send=c.createGain()
      delay.delayTime.value=side<0?.173:.287
      pan.pan.value=.84*side;send.gain.value=.29
      surge.connect(delay);delay.connect(send);send.connect(pan);pan.connect(gain)
    }
    source.start(0,Math.random()*this.noise.duration)
    return {gain,air,body,rolloff,swell,breeze,source}
  }
  wind(kmh:number){
    const c=this.ctx
    if(!c)return
    const v=this.enabled?Math.min(1,kmh/450):0
    if(v===this.lastSpeed)return
    this.lastSpeed=v
    const now=c.currentTime
    if(!v){
      if(!this.stream)return
      const {source,swell,breeze,gain}=this.stream
      gain.gain.setTargetAtTime(0,now,.14)
      for(const node of [source,swell,breeze])node.stop(now+1)
      this.stream=undefined
      return
    }
    const {gain,air,body,rolloff}=this.stream??=this.bed()
    gain.gain.setTargetAtTime(.58*Math.pow(v,.68),now,.24)
    air.frequency.setTargetAtTime(195+210*v,now,.34)
    body.frequency.setTargetAtTime(84+72*v,now,.32)
    rolloff.frequency.setTargetAtTime(690+375*v,now,.37)
  }
  private tone(dest:AudioNode,t:number,hz:number,end:number,amp:number,decay:number){
    const c=this.ctx!,osc=c.createOscillator(),env=c.createGain()
    osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+decay)
    env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(amp,t+.003)
    env.gain.exponentialRampToValueAtTime(.0001,t+decay)
    osc.connect(env);env.connect(dest);osc.start(t);osc.stop(t+decay+.01)
  }
  private burst(dest:AudioNode,t:number,hz:number,amp:number,seconds:number){
    const c=this.ctx!,source=c.createBufferSource(),env=c.createGain()
    source.buffer=this.noise;source.connect(this.band(hz,.85,env));env.connect(dest)
    env.gain.setValueAtTime(amp,t);env.gain.exponentialRampToValueAtTime(.0001,t+seconds)
    source.start(t,Math.random());source.stop(t+seconds)
  }
  click(type:'switch'|'lock'|'gear'|'mode'){
    const c=this.ctx
    if(!c||!this.enabled||document.hidden||this.radioChannel)return
    const t=c.currentTime
    if(t-this.lastClick<.055)return
    this.lastClick=t
    const gear=type==='gear',lock=type==='lock'
    this.tone(this.master,t,gear?124:lock?237:520,gear?62:lock?82:290,gear?.12:.085,lock?.125:.065)
    this.burst(this.master,t,gear?840:2400,gear?.09:.145,.038)
    if(lock)this.burst(this.master,t+.051,1300,.21,.055)
    if(type==='mode')this.tone(this.master,t+.018,680,679,.039,.15)
  }
  stopRadio(keepOpening=false){
    if(keepOpening&&this.opening)return
    this.opening=false
    this.pending=undefined
    const audio=this.radioChannel
    this.radioChannel=undefined
    if(audio){
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      this.onRadio?.()
    }
  }
  async radio(clip:Recording='abuDhabi',opening=false){
    if(!this.enabled||document.hidden||this.radioChannel)return
    this.pending=undefined
    if(!this.greeted){
      this.greeted=true
      this.start()
    }
    this.opening=opening
    const ready=this.prepared[clip]
    delete this.prepared[clip]
    const audio=this.radioChannel=ready&&!ready.error?ready:new Audio(recordings[clip])
    audio.volume=.65
    const fail=()=>{
      if(this.radioChannel!==audio)return
      this.stopRadio()
      this.onRadio?.(clip,true)
    }
    const timeout=window.setTimeout(fail,12000)
    audio.onended=()=>{if(this.radioChannel===audio)this.stopRadio()}
    audio.onerror=fail
    try{
      await audio.play()
      if(this.radioChannel===audio){this.onRadio?.(clip);this.onState?.()}
    }catch(e){
      if(this.radioChannel!==audio)return
      if(e instanceof DOMException&&e.name==='NotAllowedError'){
        // Retain the buffered clip for the first allowed gesture.
        this.radioChannel=undefined
        this.prepared[clip]=audio
        this.pending=clip
        this.opening=opening
        this.onState?.()
      }else fail()
    }finally{clearTimeout(timeout)}
  }
}
export const sound=new Sound()
