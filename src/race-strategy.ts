import type {Bench} from './bench'
import type {Practice} from './practice'
import type {Car} from './car'
import type {Chassis} from './chassis'
import {PitModel} from './pit-model'
import {Service,compoundNames,compounds,tyreOptions,type Compound} from './service'
import {raceWeather,suggestedTyre,wearPercent,canService,serviceBay,weatherModes,raceHour,daylight,raceTime,weatherIntensity,type RaceTime,type WeatherMode} from './race-weather'
import {t} from './ui'
import {sound} from './sound'
import {flatState,restoreFlat,type Flat} from './race-checkpoint'

const weatherNames=()=>({dry:t('晴天','Dry'),light:t('小雨','Light rain'),dynamic:t('动态天气','Dynamic'),rain:t('大雨','Heavy rain'),snow:t('降雪*','Snow*'),random:t('随机天气','Random')})
const compoundName=(id:Compound)=>t(compoundNames[id],({soft:'Soft',medium:'Medium',hard:'Hard',intermediate:'Intermediate',wet:'Full wet',snow:'Studded snow'})[id])
export class RaceStrategy{
  next:Compound='medium'
  requested=false
  stops=0
  elapsed=0
  private service?:Service
  private model?:PitModel
  private previousLimiter=false
  private root=document.createElement('section')
  private last=''
  private weatherStart=0
  private forecastStart=0
  private previousSnow=0
  private previousWater=0
  private changedWeather=false
  private startedDriving=false
  private timeSeed:number
  constructor(private b:Bench,private practice:Practice,private car:Car,private chassis:Chassis,
    public weather:WeatherMode,private seed:number,lockedWeather=false,public time:RaceTime=14,public rainStrength=1,public snowStrength=1,private invalidate=()=>{}){
    this.timeSeed=seed
    this.root.className='race-strategy'
    this.root.dataset.open='false'
    this.root.setAttribute('aria-label',t('轮胎策略与天气','Tyre strategy and weather'))
    this.root.innerHTML=`<header><span data-strategy-weather></span><b data-strategy-water></b><button type="button" class="strategy-expand" aria-label="${t('展开轮胎策略','Expand tyre strategy')}" aria-expanded="false">+</button></header>
      <div class="strategy-current"><i></i><b data-strategy-tyre></b><output data-strategy-wear></output></div>
      <div class="strategy-controls"><select aria-label="${t('下一套轮胎','Next tyre')}" data-strategy-next>${tyreOptions.map(c=>`<option value="${c}">${compoundName(c)}</option>`).join('')}</select>
      <button type="button" data-strategy-box>${t('请求进站','BOX')}</button></div>
      ${lockedWeather?'':`<div class="strategy-climate"><select aria-label="${t('天气','Weather')}" data-strategy-mode>${weatherModes.map(m=>`<option value="${m}">${weatherNames()[m]}</option>`).join('')}</select>
      <select aria-label="${t('时间','Time of day')}" data-strategy-time><option value="random">${t('随机时间','Random time')}</option>${Array.from({length:24},(_,i)=>`<option value="${i}">${String(i).padStart(2,'0')}:00</option>`).join('')}</select></div><div class="strategy-intensity"><label class="strategy-start"><span>${t("起步胎","Start tyre")}</span><select data-strategy-start aria-label="${t("起步胎","Starting tyre")}">${tyreOptions.map(c=>`<option value="${c}">${compoundName(c)}</option>`).join("")}</select></label>${this.intensityControl("rain",t("降雨","Rain"),rainStrength)}${this.intensityControl("snow",t("降雪","Snow"),snowStrength)}</div>`}
      <small data-strategy-status role="status"></small>`
    this.root.querySelector<HTMLSelectElement>('[data-strategy-next]')!.value=this.next
    const select=this.root.querySelector<HTMLSelectElement>('[data-strategy-mode]')
    if(select){select.value=weather;select.onchange=()=>{this.anchorWeather();this.forecastStart=this.elapsed;this.weather=select.value as WeatherMode;if(this.weather==='random')this.seed=Math.floor(Math.random()*100000);this.refreshClimate()}}
    for(const kind of ['rain','snow'] as const){const slider=this.root.querySelector<HTMLInputElement>('[data-strategy-'+kind+']');if(slider)slider.oninput=()=>{this.anchorWeather();this[kind==='rain'?'rainStrength':'snowStrength']=weatherIntensity(slider.value);this.refreshClimate()}}
    const start=this.root.querySelector<HTMLSelectElement>('[data-strategy-start]')
    if(start){start.value=this.car.compound??'soft';start.onchange=()=>{if(this.startedDriving)return;this.car.fit(start.value as Compound);this.b.dynamics.compound=start.value as Compound;for(const tyre of this.b.dynamics.tyres)tyre.reset(true,this.b.dynamics.compound);this.update();this.invalidate()}}
    const timeSelect=this.root.querySelector<HTMLSelectElement>('[data-strategy-time]')
    if(timeSelect){timeSelect.value=String(time);timeSelect.onchange=()=>{this.time=raceTime(timeSelect.value);if(this.time==='random')this.timeSeed=Math.floor(Math.random()*100000);this.refreshClimate()}}
    this.root.querySelector<HTMLSelectElement>('[data-strategy-next]')!.onchange=e=>{this.next=(e.target as HTMLSelectElement).value as Compound;this.update()}
    this.root.querySelector<HTMLButtonElement>('[data-strategy-box]')!.onclick=()=>this.toggle()
    const expand=this.root.querySelector<HTMLButtonElement>('.strategy-expand')!
    expand.onclick=()=>{const open=this.root.dataset.open!=='true';this.root.dataset.open=String(open);expand.setAttribute('aria-expanded',String(open));expand.textContent=open?'−':'+'}
    this.update()
  }
  private intensityControl(kind:'rain'|'snow',label:string,value:number){return `<label data-precipitation="${kind}"><span>${label}</span><input type="range" min="0" max="1" step=".01" aria-label="${label}" data-strategy-${kind} value="${value}"><output data-strength-${kind}>${Math.round(value*100)}%</output></label>`}
  private state(){return raceWeather(this.weather,this.elapsed-this.weatherStart,this.seed,this.rainStrength,this.snowStrength,this.changedWeather?{water:this.previousWater,snow:this.previousSnow}:undefined,this.elapsed-this.forecastStart)}
  get hasWeather(){const w=this.state();return this.weather!=='dry'||w.water>.001||w.snow>.001}
  private refreshClimate(){this.applyClimate(0);this.update();this.invalidate()}
  syncWeather(dt:number,elapsed:number){this.elapsed=elapsed;this.applyClimate(dt);this.update()}
  private applyClimate(dt:number){const weather=this.state();this.b.dynamics.water=weather.water;this.b.dynamics.snow=weather.snow;this.b.dynamics.snowfall=weather.snowfall;this.practice.weather(weather,dt,this.b.speed,daylight(raceHour(this.time,this.timeSeed)))}
  private anchorWeather(){const old=this.state();this.previousWater=old.water;this.previousSnow=old.snow;this.weatherStart=this.elapsed;this.changedWeather=true}
  attach(parent:HTMLElement){parent.append(this.root)}
  visible(value:boolean){this.root.classList.toggle('strategy-hidden',!value)}
  get active(){return !!this.service}
  toggle(){
    if(this.active||!this.practice.path.course?.lap)return
    this.requested=!this.requested
    if(this.requested){this.previousLimiter=this.b.pitLimiter;void sound.radio();this.root.querySelector<HTMLSelectElement>('[data-strategy-next]')!.value=this.next}
    else this.releaseLimiter()
    this.update()
  }
  private releaseLimiter(){if(this.b.pitLimiter&&!this.previousLimiter)this.b.pitLimiter=false}
  private location(){
    const path=this.practice.path,c=path.course
    if(!c?.lap)return
    const p=c.locate(path.x,path.z)
    const offset=(path.x-p.x)*Math.sin(p.heading)+(path.z-p.z)*Math.cos(p.heading)
    const error=Math.atan2(Math.sin(path.heading-p.heading),Math.cos(path.heading-p.heading))
    return {at:p.at,offset,error, ...serviceBay(p.at,offset)}
  }
  prepare(dt:number,elapsed?:number){
    this.elapsed=elapsed??this.elapsed+dt
    this.startedDriving||=this.b.speed>1||!!this.practice.duel?.started
    this.applyClimate(dt)
    const p=this.location()
    if(this.requested&&!this.active&&p?.approach){
      if(!this.b.pitLimiter)this.b.pitLimiter=true
      if(canService(p.at,p.offset,this.b.speed,p.error,true)){
        const service=this.service=new Service()
        service.compound=this.next
        service.phase='ready';service.start(true)
        this.model=new PitModel(this.car)
        sound.click('lock')
      }
    }else if(!this.active&&this.requested)this.releaseLimiter()
    // Artificial marker strip is a limited-speed service lane, not a full
    // authentic circuit pit lane: apply braking only above the limiter there.
    return !!this.service
  }
  brake(pedal:number){return this.requested&&this.location()?.approach&&this.b.speed>80?Math.max(pedal,Math.min(.75,(this.b.speed-78)/35)):pedal}
  tick(dt:number){
    const service=this.service
    if(service){
      const before=service.tyres.map(w=>w.stage)
      service.tick(dt,0)
      this.chassis.lift=this.model!.tick(service)
      if(service.tyres.some((w,i)=>w.stage!==before[i]))sound.wrench()
      if(service.phase==='done'){
        this.model?.dispose();this.model=undefined;this.service=undefined
        this.chassis.lift=0;this.car.fit(service.compound)
        this.b.dynamics.compound=service.compound
        for(const tyre of this.b.dynamics.tyres)tyre.reset(true,service.compound)
        this.stops++;this.requested=false;this.releaseLimiter()
      }
    }
    this.update()
  }
  private update(){
    const b=this.b,weather=this.state(),wear=wearPercent(b.dynamics.tyres.map(w=>w.wear))
    const actual=b.dynamics.compound,at=this.location(),stopped=this.service
    const suggested=weather.snowfall>.35?'snow':suggestedTyre(weather.water,weather.snow)
    const show=!!this.practice.path.course?.lap
    this.root.hidden=!show
    this.root.dataset.weather=this.weather
    const hour=raceHour(this.time,this.timeSeed)
    const key=[this.weather,hour,Math.round(weather.rain*100),Math.round(weather.water*100),Math.round(weather.snow*100),Math.round(weather.snowfall*100),this.rainStrength,this.snowStrength,this.startedDriving,wear,actual,suggested,this.requested,at?.approach,at?.box,Math.round(at?.at??0),Math.round((at?.offset??0)*10),Math.round((at?.error??0)*100),Math.round(b.speed),stopped?.phase,stopped&&stopped.seconds.toFixed(1),this.next,this.stops].join('/')
    if(this.last===key)return;this.last=key
    const set=(name:string,content:string)=>{this.root.querySelector('[data-strategy-'+name+']')!.textContent=content}
    set('weather',(weather.snowfall>.01?t('降雪','SNOW'):weather.snow>.05?t('积雪','SNOW COVER'):weather.rain>.10?t('降雨','RAIN'):weather.water>.10?t('潮湿赛道','DAMP'):t('干燥赛道','DRY'))+' · '+String(hour).padStart(2,'0')+':00')
    set('water',weather.snowfall>.01||weather.snow>.01?Math.round(weather.snow*100)+'% '+t('积雪','SNOW'):Math.round(weather.water*100)+'% '+t('湿度','WET'))
    for(const kind of ['rain','snow'] as const){const val=this[kind==='rain'?'rainStrength':'snowStrength'];const out=this.root.querySelector('[data-strength-'+kind+']');if(out)out.textContent=Math.round(val*100)+'%'}
    const start=this.root.querySelector<HTMLSelectElement>('[data-strategy-start]');if(start){start.parentElement!.hidden=this.startedDriving;start.value=actual}
    set('tyre',compoundName(actual));set('wear',wear+'% '+t('磨损','WEAR'))
    this.root.style.setProperty('--compound',compounds[actual])
    const next=this.root.querySelector<HTMLSelectElement>('[data-strategy-next]')!,button=this.root.querySelector<HTMLButtonElement>('[data-strategy-box]')!
    next.disabled=!!stopped;button.disabled=!!stopped;button.setAttribute('aria-pressed',String(this.requested))
    button.textContent=stopped?t('换胎中','SERVICE'):this.requested?t('取消进站','CANCEL BOX'):t('请求进站','BOX')
    set('status',stopped?`${stopped.seconds.toFixed(1)} s · ${stopped.tyres.filter(w=>w.stage===3).length}/4`:
      this.requested?at?.box?t('在蓝绿色标线区停车','STOP IN MARKED BOX'):at?.approach?t('限速 80 km/h · 右侧换胎区','LIMIT 80 · RIGHT SERVICE STRIP'):t('驶入起终点直道右侧标线','ENTER RIGHT STRIP AFTER START'):
      wear>=70?t('磨损较高 · 建议进站','HIGH WEAR · BOX RECOMMENDED'):t('建议 ','SUGGESTED ')+compoundName(suggested)+(weather.snowfall>.01?' · '+t('扩展雪地','EXTENDED SNOW'):'')+(this.stops?' · '+this.stops+' '+t('次进站','STOPS'):''))
    this.root.dataset.distance=String(Math.round(at?.at??0));this.root.dataset.lateral=String((at?.offset??0).toFixed(2));this.root.dataset.heading=String((at?.error??0).toFixed(3));this.root.dataset.hour=String(hour);
    this.root.dataset.wear=String(wear);this.root.dataset.water=String(Math.round(weather.water*100));this.root.dataset.snow=String(Math.round(weather.snow*100));this.root.dataset.snowfall=String(Math.round(weather.snowfall*100));this.root.dataset.rain=String(Math.round(weather.rain*100));this.root.dataset.phase=stopped?.phase??(this.requested?'requested':'idle')
  }
  checkpoint(){return {settings:flatState(this),service:this.service?{state:flatState(this.service),tyres:this.service.tyres.map(flatState)}:undefined}}
  restoreCheckpoint(saved:{settings:Flat,service?:{state:Flat,tyres:Flat[]}}){
    this.model?.dispose();this.model=undefined;this.service=undefined
    restoreFlat(this,saved.settings)
    this.car.fit(this.b.dynamics.compound)
    if(saved.service){
      const service=this.service=new Service();restoreFlat(service,saved.service.state)
      service.tyres.forEach((w,i)=>restoreFlat(w,saved.service!.tyres[i]))
      this.model=new PitModel(this.car);this.chassis.lift=this.model.tick(service)
    }else this.chassis.lift=0
    this.applyClimate(0)
    const next=this.root.querySelector<HTMLSelectElement>('[data-strategy-next]')!;next.value=this.next
    const mode=this.root.querySelector<HTMLSelectElement>('[data-strategy-mode]'),time=this.root.querySelector<HTMLSelectElement>('[data-strategy-time]')
    if(mode)mode.value=this.weather;if(time)time.value=String(this.time)
    for(const kind of ['rain','snow'] as const){const slider=this.root.querySelector<HTMLInputElement>('[data-strategy-'+kind+']');if(slider)slider.value=String(this[kind==='rain'?'rainStrength':'snowStrength'])}
    this.last='';this.update()
  }
  reset(){this.disposeService();this.elapsed=0;this.weatherStart=this.forecastStart=0;this.changedWeather=false;this.startedDriving=false;this.previousSnow=this.previousWater=0;this.stops=0;this.refreshClimate()}
  private disposeService(){
    this.model?.dispose();this.model=undefined;this.service=undefined;this.chassis.lift=0;this.requested=false;this.releaseLimiter()
  }
  dispose(){this.disposeService();this.root.remove()}
}
