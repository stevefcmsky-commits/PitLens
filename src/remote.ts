import {stations,stationCommand} from './crew-stations'
import {validStatus} from './crew-service'
import {Peer,type DataConnection} from 'peerjs'
import {PhoneLink,isLAN,relayURL} from './pitlink'
import {validCode,normalizeCode,address,transmit,Pads,calls,compounds,type Telemetry,type Compound} from './crew-link'
import {clamp,textAt} from './lab-view'
import {$,logo,t} from './ui'

export function remote(){
 const typed=/^#join\/(driver|engineer)\/([a-z0-9]{10})$/.exec(location.hash)
 const args=typed&&validCode(typed[2])?['',typed[1],'pl-'+typed[2],'',document.documentElement.lang]:address(location.hash)
 document.body.className='remote'
 window.addEventListener('hashchange',()=>location.reload())
 if(!args){
   document.title='APEXFORM · '+t('输入配对码','Pair with a code')
   document.body.innerHTML=`<section id="remote"><header><a href="./" class="brand">${logo}</a><small>APEXFORM  /  LINK</small></header>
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
 document.title='APEXFORM · '+title
 document.body.innerHTML=`<section id="remote">
   <header><a href="./" class="brand">${logo}</a><small>${driver?'07 / DRIVE':'08 / PIT WALL'}</small><button id="disconnect" hidden>${t('断开','Disconnect')}</button></header>
   <div id="invite"><small>PADDOCK  /  ${driver?'DRIVER':'ENGINEER'}</small><h1>${title}</h1>
    <p>${driver?t('控制主机上的赛车，按住油门加速，拖动滑杆或倾斜手机转向。','Hold the throttle to accelerate. Drag the slider or tilt your phone to steer.'):t('查看车手的实时仪表和踏板，选择轮胎并向车手发送策略指令。','Follow live driver inputs, select tyres and send strategy calls.')}</p>
    <button id="join">${t('连接主机','Connect')}</button>
    <button id="backup" ${relayURL()?'':'hidden'}>${t('使用备用连接','Use site relay')}</button>
    <p id="pair-state" role="status">${t('只连接信任的电脑。直连可能向对方显示网络地址。直连失败时由本站转发操作和模拟数据。','Only join a trusted host. Direct links may reveal your IP. The site relays controls and simulation data if needed.')}</p>
    <a class="manual-entry" href="remote.html">${t('改用配对码','Enter a code instead')}</a>
   </div>
   <div id="controls" hidden>
    <section class="dash"><div><small id="rig">APEXFORM</small><strong id="kmh">0</strong> KM/H</div><div><small>GEAR</small><strong id="gear">1</strong></div>
    <div><small>RPM</small><b id="rpm">3500</b><small id="tyre">SOFT</small></div></section>
    <div class="rev"><i></i></div><div id="signal"><b id="command" aria-live="polite">RADIO</b><small id="turn">0%</small></div>
    ${driver?`<div class="remote-drive">
      <button data-pad="brake" title="${t('持续按住，停稳后倒车','Hold after stopping to reverse')}">${t('刹车 / 倒车','Brake / Reverse')}</button>
      <div class="steering"><div id="wheel" aria-hidden="true"><i></i></div>
      <input id="steering" type="range" min="-100" max="100" step="1" value="0" aria-label="${t('转向','Steering')}">
      <div class="remote-row"><button id="tilt">${t('启用倾斜','Enable tilt')}</button><button id="zero" disabled>${t('回正','Centre')}</button></div></div>
      <button data-pad="gas">${t('油门','Throttle')}</button></div>
      <div class="remote-row"><button data-send="wing">${t('直道模式','Straight')}</button><button data-send="ack">${t('收到','Copy')}</button><button data-send="pit">${t('进站','Pit')}</button></div>
      <p id="tilt-hint">${t('按住踏板给满，向下滑减小力度，松手归零。中间滑杆转向。','Hold a pedal and slide to steer. Hold your phone centred to enable tilt.')}</p>`:
      `<div id="trace"><svg viewBox="0 0 300 76" preserveAspectRatio="none"><polyline id="speed-line"/><polyline id="steer-line"/></svg>
      <div><small>${t('车速','Speed')}　<span>${t('转向','Steer')}</span></small><small id="throttle">THROTTLE</small><small id="braking">BRAKE</small></div>
      <section id="tyre-data" hidden>${t('左前 右前 左后 右后','FL FR RL RR').split(' ').map(label=>`<div>${label}<b></b><small></small></div>`).join('')}</section></div>
      <div class="stations"></div><section id="pit-plan">
      <label><input type="checkbox" id="manual"> ${t('协作换胎','Manual service')}</label>
      <small>${t('下一套轮胎','Next compound')}</small><div class="remote-row" id="compounds">${compounds.map((c,i)=>`<button data-compound="${c}" aria-pressed="${i===1}">${t(['软胎','中性胎','硬胎','半雨胎','全雨胎','带钉雪胎'][i],c.toUpperCase())}</button>`).join('')}</div>
      <div class="remote-row calls">${calls.map((c,i)=>`<button data-call="${c}">${['BOX BOX','STAY OUT','PUSH','LIFT & COAST'][i]}</button>`).join('')}</div><p id="strategy">${t('选择轮胎，呼叫进站。等待车手确认。','Choose tyres, call a stop and watch for acknowledgement.')}</p></section>`}
   </div></section>`
 let peer:Peer|undefined,channel:DataConnection|undefined,deadline=0,joined=false
 let last=0,dial=0,tilting=false,base:number|undefined,lastAngle:number|undefined,orient=0
 let tyre:Compound='medium'
 const history:[number,number][]=[]
 const join=$<HTMLButtonElement>('#join'),exit=$('#disconnect'),control=$('#controls'),intro=$('#invite')
 let link:PhoneLink|undefined,waiting=false
 const alternate=$<HTMLButtonElement>('#backup')
 if(isLAN()){
   alternate.hidden=true
   textAt($('#pair-state'),t('局域网模式 · 请与电脑连接同一可信网络。使用滑杆转向。','LAN · Use the same trusted network. Drag to steer.'))
 }
 const send=(data:unknown)=>link?link.send(data):transmit(channel,data)
 let seq=0,latestFrame=-1,lastEcho=-1,rtt=0,lastLabel=-Infinity
 let steeringFrame=0,lastInput=0
 const transport=()=>link?(isLAN()?'LAN':'HTTPS'):'P2P'
 const signal=new AbortController()
 const pads=new Pads(control,signal.signal,()=>sendDrive(true))
 function sendDrive(urgent=false){
   if(!driver||!joined)return
   if(steeringFrame)cancelAnimationFrame(steeringFrame)
   steeringFrame=0
   const values=document.hidden?{gas:false,brake:false,steer:0}:{...pads.value(),steer:dial}
   lastInput=performance.now()
   const data={...values,sent:lastInput,seq:++seq}
   if(link)link.send(data,urgent)
   else transmit(channel,data,!urgent)
 }
 function steer(){
   if(!steeringFrame)steeringFrame=requestAnimationFrame(()=>sendDrive())
 }
 function close(reason='closed'){
   link?.dispose();link=undefined;waiting=alternate.disabled=false
   latestFrame=lastEcho=-1;lastLabel=-Infinity;rtt=0
   joined=false;window.clearTimeout(deadline)
   const old=peer;peer=channel=undefined
   old?.destroy()
   pads.clear();dial=0;tilting=false;base=lastAngle=undefined
   if(driver)resetTilt()
   history.length=0
   intro.hidden=join.disabled=false
   exit.hidden=control.hidden=true
   note(Object.hasOwn(messages,reason)?messages[reason]:messages.unavailable)
 }
 function dashboard(v:Telemetry){
   if(!v||![v.gear,v.speed,v.rpm,v.steer,v.service].every(Number.isFinite)||!compounds.includes(v.tyre)||!compounds.includes(v.next)||!calls.includes(v.call||'box')||typeof v.car!=='string')return
   if(typeof v.frame==='number'&&Number.isSafeInteger(v.frame)){
     if(v.frame<=latestFrame)return
     latestFrame=v.frame
   }
   last=performance.now()
   if(!joined){
     joined=true;clearTimeout(deadline);intro.hidden=true;exit.hidden=control.hidden=false
     $('#remote header small').textContent='APEXFORM  /  '+transport()
     sendDrive(true)
   }
   // Echo is the phone's own clock, returned after the host applied input.
   if(driver&&typeof v.echo==='number'&&v.echo>lastEcho&&v.echo<=last){
     const delta=last-v.echo
     lastEcho=v.echo
     rtt=rtt?rtt*.75+delta*.25:delta
     if(last-lastLabel>=450){
       lastLabel=last
       textAt($('#remote header small'),transport()+'  /  '+Math.round(rtt)+' ms')
     }
   }
   for(const [id,value] of Object.entries({rig:v.car.slice(0,24),kmh:v.speed,rpm:v.rpm,gear:v.gear<0?'R':v.gear,tyre:v.tyre.toUpperCase(),turn:'↔ '+v.steer+'%'}))textAt($('#'+id),String(value))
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
     $('#wheel').style.transform='rotate('+(v.steer*1.8)+'deg)'
     $('[data-send=wing]').setAttribute('aria-pressed',String(v.straight))
     $<HTMLButtonElement>('[data-send=pit]').disabled=!!v.service
     $<HTMLButtonElement>('[data-send=ack]').disabled=!v.call||v.ack
   }else{
     const tyres=$('#tyre-data')
     const {temperatures,wear}=v
     if(Array.isArray(temperatures)&&Array.isArray(wear)&&temperatures.length===4&&wear.length===4&&temperatures.every(Number.isFinite)&&wear.every(Number.isFinite)){
       tyres.hidden=false
       for(const [i,cell] of Array.from(tyres.children).entries()){
         textAt(cell.querySelector('b')!,Math.round(temperatures[i])+' °C')
         textAt(cell.querySelector('small')!,t('磨损 ','Wear ')+Math.round(wear[i])+'%')
       }
     }else tyres.hidden=true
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
 const messages:Record<string,string>={
   slow:t('转发请求多次超时。保持电脑页面打开，检查两端网络后重试。','Relay timed out. Keep the host open, check both connections and retry.'),
   blocked:t('网站拒绝了转发请求。请在 Safari 中打开邀请，完成网站验证后重试。','The site declined the relay request. Open the link in Safari and complete any site check.'),
   network:t('手机无法访问转发服务。可让电脑运行便携版「启动局域网联机」，连接同一 Wi-Fi 后重扫。','Relay unreachable. Try another Wi-Fi or cellular network.'),
   missing:t('当前站点没有转发服务，请使用在线版主机生成新邀请。','Relay missing. Create a new invitation on the hosted site.'),
   server:t('转发服务暂时没有回应，请稍后重试。','Relay service error. Retry shortly.'),
   busy:t('席位已被使用。请先断开原手机，或在电脑重新配对。','Seat occupied. Disconnect the previous phone or start a new room.'),
   reject:t('电脑端已拒绝配对。请重新申请并核对四位数字。','The host declined. Request again and compare the four digits.'),
   expired:t('邀请已过期，请回电脑重新扫码。','Invitation expired. Scan a fresh code on the host.'),
   offline:t('找不到主机。请保持电脑的联机页打开，换车或刷新后要重新扫码。','Host not found. Keep the host open and rescan after reloading or changing cars.'),
   timeout:t('主机未回应。请让电脑保持在联机页，再试一次。','No response. Keep the host tab visible and try again.'),
   unavailable:t('通道不可用。可在电脑运行便携版「启动局域网联机」，连接同一 Wi-Fi 后重扫。','Relay unavailable. Check your connection and retry.'),
   closed:t('连接已断开。请确认电脑仍在联机，再点连接主机。','Disconnected. Check the host and tap Connect.'),
   left:t('已断开连接。','Disconnected.')
 }
 const note=(s:string)=>textAt($('#pair-state'),s)
 function confirm(pin:string){
   if(joined||!typed||!/^\d{4}$/.test(pin))return
   alternate.disabled=true
   if(!waiting){
     clearTimeout(deadline);waiting=true
     deadline=window.setTimeout(()=>close('timeout'),47000)
   }
   note(t('请在电脑核对后允许加入 · ','Confirm on the host · ')+pin)
 }
 function backup(){
   if(link)return
   const old=peer;peer=channel=undefined;old?.destroy()
   clearTimeout(deadline)
   if(!relayURL()){close('timeout');return}
   join.disabled=alternate.disabled=true
   waiting=false
   note(isLAN()?t('正在连接局域网主机…','Connecting on LAN…'):t('正在通过本站备用通道连接…','Connecting through the site relay…'))
   deadline=window.setTimeout(()=>close('timeout'),38000)
   const candidate=link=new PhoneLink(room.slice(3),driver?'driver':'engineer',typed?undefined:key,r=>{
     if(link!==candidate)return
     if(r.status==='retry'){if(!joined&&!waiting)note(t('正在重新连接，保留本次席位…','Retrying with the same seat…'))}
     else if(r.status==='confirm')confirm(r.pin??'')
     else if(r.status==='online'&&r.state)dashboard(r.state)
     else if(!['ready','online'].includes(r.status))close(r.status)
   })
 }
 alternate.onclick=backup
 join.onclick=()=>{
   if(isLAN()||typeof RTCPeerConnection==='undefined'){backup();return}
   join.disabled=true
   note(t('正在寻找主机…','Finding the host…'))
   try{
     const p=peer=new Peer()
     const failed=()=>{if(peer===p){if(joined||waiting)close();else backup()}}
     deadline=window.setTimeout(failed,6200)
     p.on('error',failed)
     p.on('open',()=>{
       if(peer!==p)return
       note(t('正在尝试直连，超时后自动切换备用通道…','Trying direct connection, with automatic relay fallback…'))
       const c=channel=p.connect(room,{metadata:{role,key,request:!!typed},reliable:!driver})
       c.on('close',failed);c.on('error',failed)
       c.on('data',m=>{
         if(peer!==p)return
         const data=m as {confirm?:unknown,denied?:unknown}
         if(typeof data?.denied==='string'){close(data.denied);return}
         if(typeof data?.confirm==='string'){confirm(data.confirm);return}
         dashboard(m as Telemetry)
       })
     })
   }catch{backup()}
 }
 exit.onclick=()=>close('left')
 window.addEventListener('pagehide',()=>close())
 window.setInterval(()=>{
   if(joined&&performance.now()-last>6000)close()
   if(joined&&driver&&!document.hidden&&performance.now()-lastInput>=75)sendDrive()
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
   tilting=false;dial=0;sendDrive(true)
 }
 if(!driver)return
 document.addEventListener('visibilitychange',()=>{if(document.hidden)resetTilt()})
 const slider=$<HTMLInputElement>('#steering'),hint=$('#tilt-hint')
 slider.onpointerdown=()=>{if(tilting)resetTilt()}
 slider.oninput=()=>{dial=+slider.value/100;steer()}
 slider.onchange=slider.onpointercancel=()=>{slider.value='0';dial=0;sendDrive(true)}
 $('#zero').onclick=()=>{base=lastAngle;dial=0;slider.value='0';sendDrive(true)}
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
   steer()
 })
}
