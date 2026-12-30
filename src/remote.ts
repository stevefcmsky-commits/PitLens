import {stations,stationCommand} from './crew-stations'
import {validStatus} from './crew-service'
import {Peer,type DataConnection} from 'peerjs'
import {validCode,normalizeCode,address,transmit,Pads,calls,compounds,type Telemetry,type Compound} from './crew-link'
import {clamp,textAt} from './lab-view'
import {$,logo,t} from './ui'

export function remote(){
 const typed=/^#join\/(driver|engineer)\/([a-z0-9]{10})$/.exec(location.hash)
 const args=typed&&validCode(typed[2])?['',typed[1],'pl-'+typed[2],'',document.documentElement.lang]:address(location.hash)
 document.body.className='remote'
 window.addEventListener('hashchange',()=>location.reload())
 if(!args){
   document.title='PitLens · '+t('输入配对码','Pair with a code')
   document.body.innerHTML=`<section id="remote"><header><a href="./" class="brand">${logo}</a><small>PITLENS  /  LINK</small></header>
   <form id="invite"><h1>${t('输入配对码','Enter pairing code')}</h1><p>${t('在电脑「实验工坊 → 手机方向盘」生成配对码。输入二维码下方的十位字符。','In Workshop → Controller on your computer create a code. Enter the ten characters under the QR code.')}</p>
   <input id="room-code" aria-label="${t('配对码','Pairing code')}" placeholder="XXXXX XXXXX" maxlength="15" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
   <div class="remote-row"><button name="role" value="driver">${t('车手','Driver')}</button><button name="role" value="engineer">${t('工程师','Engineer')}</button></div>
   <p role="status" id="pair-state"></p></form></section>`
   $<HTMLFormElement>('#invite').onsubmit=e=>{
     e.preventDefault()
     const code=normalizeCode($<HTMLInputElement>('#room-code').value)
     if(!validCode(code)){textAt($('#pair-state'),t('请核对全部十位字符','Check all ten characters'));return}
     const role=(e.submitter as HTMLButtonElement)?.value==='engineer'?'engineer':'driver'
     location.hash='join/'+role+'/'+code
   }
   return
 }
 const [,role,room,key,language]=args
 document.documentElement.lang=language==='en'?'en':'zh-CN'
 const driver=role==='driver'
 const title=driver?t('手机方向盘','Controller'):t('工程师席','Pit wall')
 document.title='PitLens · '+title
 document.body.innerHTML=`<section id="remote">
   <header><a href="./" class="brand">${logo}</a><small>${driver?'07 / DRIVE':'08 / PIT WALL'}</small><button id="disconnect" hidden>${t('断开','Disconnect')}</button></header>
   <div id="invite"><small>PADDOCK  /  ${driver?'DRIVER':'ENGINEER'}</small><h1>${title}</h1>
    <p>${driver?t('控制主机上的赛车，按住油门加速，拖动滑杆或倾斜手机转向。','Hold the throttle to accelerate. Drag the slider or tilt your phone to steer.'):t('查看车手的实时仪表和踏板，选择轮胎并向车手发送策略指令。','Follow live driver inputs, select tyres and send strategy calls.')}</p>
    <button id="join">${t('连接主机','Connect')}</button>
    <p id="pair-state" role="status">${t('仅接受信任的邀请。点对点连接可能向对方显示网络地址。','Only join a trusted host. A direct connection may reveal your network address.')}</p>
    <a class="manual-entry" href="remote.html">${t('改用配对码','Enter a code instead')}</a>
   </div>
   <div id="controls" hidden>
    <section class="dash"><div><small id="rig">PITLENS</small><strong id="kmh">0</strong> KM/H</div><div><small>GEAR</small><strong id="gear">1</strong></div>
    <div><small>RPM</small><b id="rpm">3500</b><small id="tyre">SOFT</small></div></section>
    <div class="rev"><i></i></div><div id="signal"><b id="command" aria-live="polite">RADIO</b><small id="turn">0%</small></div>
    ${driver?`<div class="remote-drive">
      <button data-pad="brake">${t('刹车','Brake')}</button>
      <div class="steering"><div id="wheel" aria-hidden="true"><i></i></div>
      <input id="steering" type="range" min="-100" max="100" step="1" value="0" aria-label="${t('转向','Steering')}">
      <div class="remote-row"><button id="tilt">${t('启用倾斜','Enable tilt')}</button><button id="zero" disabled>${t('回正','Centre')}</button></div></div>
      <button data-pad="gas">${t('油门','Throttle')}</button></div>
      <div class="remote-row"><button data-send="wing">${t('直道模式','Straight')}</button><button data-send="ack">${t('收到','Copy')}</button><button data-send="pit">${t('进站','Pit')}</button></div>
      <p id="tilt-hint">${t('按住踏板给满，向下滑减小力度，松手归零。中间滑杆转向。','Hold a pedal and slide to steer. Hold your phone centred to enable tilt.')}</p>`:
      `<div id="trace"><svg viewBox="0 0 300 76" preserveAspectRatio="none"><polyline id="speed-line"/><polyline id="steer-line"/></svg>
      <div><small>${t('车速','Speed')}　<span>${t('转向','Steer')}</span></small><small id="throttle">THROTTLE</small><small id="braking">BRAKE</small></div></div>
      <div class="stations"></div><section id="pit-plan">
      <label><input type="checkbox" id="manual"> ${t('协作换胎','Manual service')}</label>
      <small>${t('下一套轮胎','Next compound')}</small><div class="remote-row" id="compounds">${compounds.map((c,i)=>`<button data-compound="${c}" aria-pressed="${i===1}">${t(['软胎','中性胎','硬胎'][i],c.toUpperCase())}</button>`).join('')}</div>
      <div class="remote-row calls">${calls.map((c,i)=>`<button data-call="${c}">${['BOX BOX','STAY OUT','PUSH','LIFT & COAST'][i]}</button>`).join('')}</div><p id="strategy">${t('选择轮胎，呼叫进站。等待车手确认。','Choose tyres, call a stop and watch for acknowledgement.')}</p></section>`}
   </div></section>`
 let peer:Peer|undefined,channel:DataConnection|undefined,deadline=0,joined=false
 let last=0,dial=0,tilting=false,base:number|undefined,lastAngle:number|undefined,orient=0
 let tyre:Compound='medium'
 const history:[number,number][]=[]
 const join=$<HTMLButtonElement>('#join'),exit=$('#disconnect'),control=$('#controls'),intro=$('#invite')
 const send=(data:unknown)=>transmit(channel,data)
 const signal=new AbortController()
 const pads=new Pads(control,signal.signal,sendDrive)
 function sendDrive(){
   if(!driver||!joined)return
   const values=pads.value()
   send(document.hidden?{gas:false,brake:false,steer:0}:{...values,steer:dial})
 }
 function close(){
   joined=false;window.clearTimeout(deadline)
   const old=peer;peer=channel=undefined
   old?.destroy()
   pads.clear();dial=0;tilting=false;base=lastAngle=undefined
   if(driver)resetTilt()
   history.length=0
   intro.hidden=join.disabled=false
   exit.hidden=control.hidden=true
   textAt($('#pair-state'),t('未连接。请检查主机是否在线、席位是否空闲，或重新扫码。','Offline. Check the host and seat availability, or scan a new code.'))
 }
 function dashboard(v:Telemetry){
   if(!v||![v.gear,v.speed,v.rpm,v.steer,v.service].every(Number.isFinite)||!compounds.includes(v.tyre)||!compounds.includes(v.next)||!calls.includes(v.call||'box')||typeof v.car!=='string')return
   last=performance.now()
   if(!joined){joined=true;clearTimeout(deadline);intro.hidden=true;exit.hidden=control.hidden=false}
   for(const [id,value] of Object.entries({rig:v.car.slice(0,24),kmh:v.speed,rpm:v.rpm,gear:v.gear,tyre:v.tyre.toUpperCase(),turn:'↔ '+v.steer+'%'}))textAt($('#'+id),String(value))
   $('.rev i').style.transform='scaleX('+clamp(v.rpm/12000,0,1)+')'
   textAt($('#command'),!v.service&&v.releaseGas?t('请松开油门再起步','Release throttle to start'):v.service?'BOX · '+v.next.toUpperCase()+' · '+v.service.toFixed(1)+' s':v.call?['BOX BOX','STAY OUT','PUSH','LIFT & COAST'][calls.indexOf(v.call)]+' · '+v.next.toUpperCase()+(v.ack?' ✓':' …'):t('无线电就绪','RADIO READY'))
   for(const key of ['gas','brake'] as const){
     const amount=key==='gas'?v.gasLevel:v.brakeLevel
     const level=Number.isFinite(amount)?clamp(amount!,0,1):+!!v[key]
     const meter=driver?$('[data-pad='+key+']'):$(key==='gas'?'#throttle':'#braking')
     meter.style.setProperty('--input',String(level))
     meter.dataset.level=Math.round(level*100)+'%'
   }
   if(driver){
     $('#wheel').style.transform='rotate('+v.steer+'deg)'
     $('[data-send=wing]').setAttribute('aria-pressed',String(v.straight))
     $<HTMLButtonElement>('[data-send=pit]').disabled=!!v.service
     $<HTMLButtonElement>('[data-send=ack]').disabled=!v.call||v.ack
   }else{
     history.push([v.speed,v.steer]);if(history.length>150)history.shift()
     for(const [i,id] of ['#speed-line','#steer-line'].entries())
       $(id).setAttribute('points',history.map((a,j)=>(300-2*(history.length-1-j))+','+Math.round(i?38-.34*a[i]:74-a[i]*.20)).join(' '))
     $('#throttle').classList.toggle('lit',!!v.gas)
     $('#braking').classList.toggle('lit',!!v.brake)
     const stop=validStatus(v.stop)?v.stop:undefined
     stations($('.stations'),stop)
     $('#pit-plan').hidden=!!stop
     for(const el of document.querySelectorAll<HTMLButtonElement>('[data-call]')){
       el.disabled=!!v.service
       el.setAttribute('aria-pressed',String(el.dataset.call===v.call))
     }
     textAt($('#strategy'),v.service?t('进站作业中','Service in progress'):v.call?(v.ack?t('车手已确认','Acknowledged'):t('等待车手确认','Awaiting driver')):t('选择下一套轮胎，再发送策略。','Choose tyres and send a call.'))
   }
 }
 if(typeof RTCPeerConnection==='undefined'){
   join.disabled=true
   textAt($('#pair-state'),t('此浏览器不支持联机，请用 Safari 或 Chrome 打开邀请。','WebRTC unavailable. Open the invitation in Safari or Chrome.'))
 }
 join.onclick=()=>{
   join.disabled=true
   textAt($('#pair-state'),t('正在连接…','Connecting…'))
   try{
     const p=peer=new Peer()
     const failed=()=>{if(peer===p)close()}
     deadline=window.setTimeout(failed,18000)
     p.on('error',failed)
     p.on('open',()=>{
       if(peer!==p)return
       const c=channel=p.connect(room,{metadata:{role,key,request:!!typed},reliable:true})
       c.on('close',failed);c.on('error',failed)
       c.on('data',m=>{
         if(peer!==p)return
         const pin=(m as {confirm?:unknown})?.confirm
         if(typed&&!joined&&typeof pin==='string'&&/^\d{4}$/.test(pin)){
           clearTimeout(deadline)
           deadline=window.setTimeout(failed,47000)
           textAt($('#pair-state'),t('请在电脑核对后允许加入 · ','Confirm on the host · ')+pin)
           return
         }
         dashboard(m as Telemetry)
       })
     })
   }catch{close()}
 }
 exit.onclick=close
 window.addEventListener('pagehide',close)
 window.setInterval(()=>{
   if(joined&&performance.now()-last>6000)close()
   if(joined&&driver&&!document.hidden)sendDrive()
 },50)
 control.onclick=e=>{
   const el=(e.target as Element).closest('button')
   if(!el)return
   if(el.dataset.compound){
     tyre=el.dataset.compound as Compound
     for(const b of document.querySelectorAll('[data-compound]'))b.setAttribute('aria-pressed',String(b===el))
   }
   if(el.dataset.act==='station')send({station:stationCommand(el.dataset.value!)})
   if(el.dataset.call)send({call:el.dataset.call,tyre,manual:$<HTMLInputElement>('#manual').checked})
   if(el.dataset.send)send({action:el.dataset.send})
 }
 function resetTilt(){
   $('#tilt').textContent=t('启用倾斜','Enable tilt')
   $<HTMLButtonElement>('#zero').disabled=true
   $<HTMLInputElement>('#steering').value='0'
   tilting=false;dial=0;sendDrive()
 }
 if(!driver)return
 document.addEventListener('visibilitychange',()=>{if(document.hidden)resetTilt()})
 const slider=$<HTMLInputElement>('#steering'),hint=$('#tilt-hint')
 slider.onpointerdown=()=>{if(tilting)resetTilt()}
 slider.oninput=()=>{dial=+slider.value/100;sendDrive()}
 slider.onchange=slider.onpointercancel=()=>{slider.value='0';dial=0;sendDrive()}
 $('#zero').onclick=()=>{base=lastAngle;dial=0;slider.value='0';sendDrive()}
 const fallback=()=>{resetTilt();textAt(hint,t('未读取到倾斜角度，可直接拖动滑杆。','Tilt unavailable. Drag the slider to steer.'))}
 $('#tilt').onclick=async()=>{
   if(tilting){resetTilt();return}
   try{
     const sensor=window.DeviceOrientationEvent as typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<string>}
     if(!sensor||!isSecureContext||sensor.requestPermission&&await sensor.requestPermission()!=='granted'){fallback();return}
     if(!joined)return
     base=lastAngle=undefined;tilting=true
     $('#tilt').textContent=t('停用倾斜','Tilt off')
     $<HTMLButtonElement>('#zero').disabled=false
     textAt(hint,t('向左右倾斜手机转向，按回正重新校准。','Tilt left or right. Press Centre to recalibrate.'))
     window.setTimeout(()=>{if(tilting&&base===undefined)fallback()},2200)
   }catch{fallback()}
 }
 window.addEventListener('deviceorientation',e=>{
   if(!tilting||document.hidden)return
   const angle=screen.orientation?.angle??Number(window.orientation??0)
   const a=angle===90?e.beta:angle===270||angle===-90?-(e.beta??NaN):angle===180?-(e.gamma??NaN):e.gamma
   if(a==null||!Number.isFinite(a))return
   if(base===undefined||orient!==angle){base=a;orient=angle}
   lastAngle=a
   const offset=((a-base+540)%360)-180
   dial=clamp(Math.sign(offset)*Math.max(0,Math.abs(offset)-2)/32,-1,1)
   slider.value=String(Math.round(100*dial))
 })
}
