import {controls,laminate} from './steering.mjs'
import {haasNoseCheek,haasMainplane} from './vf26-livery.mjs'
// Hand-drawn projection atlas for three display liveries. Coordinates are in
// model space. Both flanks are drawn separately to keep wordmarks readable.
import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'

function draw(team) {
  const c=document.createElement('canvas'),s=730
  c.width=5.6*s;c.height=4.8*s
  const g=c.getContext('2d')
  const dark='#0d1018',white='#f8f8f7',red='#ed142b',blue='#0874c6',pink='#fc6fae',cobalt='#0c36c6'
  const bg={alp:blue,wil:cobalt,haa:white}[team]
  let sign=1,top=false,nested=false
  const rect=(fill,x,y,w,h)=>{g.fillStyle=fill;g.fillRect(x,y,w,h)}
  const poly=(fill,...p)=>{
    g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1])
    g.closePath();g.fillStyle=fill;g.fill()
  }
  function stamp(x,y,w,h,draw,angle=0){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(w*(nested?1:sign),top||nested?h:-h);g.translate(-.5,-.5)
    const prev=nested;nested=true;draw();nested=prev;g.restore()
  }
  function text(t,x,y,w,h,color=white,angle=0,style='bold'){
    stamp(x,y,w,h,()=>{
      g.fillStyle=color;g.font=style+' 100px Arial'
      const m=g.measureText(t)
      g.scale(1/m.width,1/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent))
      g.fillText(t,0,m.actualBoundingBoxAscent)
    },angle)
  }
  function gulf(x,y,size,angle){
    stamp(x,y,size,size,()=>{
      const ellipse=(r,fill)=>{g.beginPath();g.ellipse(.5,.5,r,r,0,0,2*Math.PI);g.fillStyle=fill;g.fill()}
      ellipse(.5,'#fff');ellipse(.471,'#102859');ellipse(.44,'#f87a24')
      rect(white,-.048,.307,1.096,.387)
      text('Gulf',.5,.515,.857,.316,'#122968',0,'900')
    },angle)
  }
  function komatsu(x,y,w,h,color){
    stamp(x,y,w,h,()=>{
      const letters=['M0 0H.4V.39L.631 0H1L.728 .446L1 1H.594L.398 .558V1H0Z',
        'M.5 0 A.5 .5 0 1 0 .5 1 A.5 .5 0 1 0 .5 0 M.5 .3 A.146 .2 0 1 0 .5 .7 A.146 .2 0 1 0 .5 .3',
        'M0 1V0H.37L.503 .298L.621 0H1V1H.651V.605L.501 .896L.344 .605V1Z',
        'M0 1L.309 0H.692L1 1H.611L.502 .545L.39 1Z',
        'M.298 1V.275H0V0H1V.275H.69V1Z',
        'M.912 .08L.832 .356Q.553 .227 .454 .295Q.351 .373 .668 .439C1.086 .529 1.036 .94 .632 .982Q.334 1.028 .061 .929L.151 .661Q.419 .756 .517 .704Q.64 .652 .363 .577C-.11 .477 .097 .018 .391 .01Q.681 -.027 .912 .08Z',
        'M.035 0H.42V.607C.42 .806 .59 .806 .59 .607V0H.974V.64C.974 1.133 .035 1.133 .035 .64Z']
      g.scale(1/7.31,1)
      g.fillStyle=color
      for(const [i,d] of letters.entries()){
        g.fill(new Path2D(d),'evenodd')
        if(i===4)rect(color,.296,-.239,.39,.158)
        g.translate(1.047,0)
      }
    })
  }
  function bwt(x,y,w,h,angle=0){
    stamp(x,y,w,h,()=>{
      g.font='100px Arial Black';g.lineWidth=7;g.lineJoin='round'
      g.scale(1/g.measureText('BWT').width,1/73)
      g.strokeStyle='#09123c';g.strokeText('BWT',0,73)
      g.fillStyle=pink;g.fillText('BWT',0,73)
    },angle)
  }
  function eni(x,y,w,h,color=white){
    stamp(x,y,w,h,()=>{
      g.fillStyle=color;g.font='bold 64px Arial'
      g.save();g.scale(.52/g.measureText('eni').width,.014);g.fillText('eni',0,51);g.restore()
      // Simplified six-legged emblem.
      poly(color,.64,.34,.6,.23,.55,.25,.58,.15,.69,.17,.77,.08,.75,.24,.82,.26,.87,.27,.92,.26,.93,.15,.9,.11,.88,.13,.91,.03,.97,.1,.96,.34,1,.52,.91,.46,.88,.61,.72,.56,.64,.59,.60,.5)
      for(let i=0;i<6;i++)poly(color,.62+i*.054,.48,.68+i*.054,.48,.624+i*.069,.81,.68+i*.062,.91,.61+i*.066,.9,.605+i*.056,.79)
      rect(color,.56,.948,.44,.032)
    })
  }
  function haas(x,y,w,h,angle=0,ink=dark,counter=white){
    stamp(x,y,w,h,()=>{
      g.transform(1,0,-.11,1,.053,0)
      poly(ink,0,.47,.13,.47,.16,.06,.229,.06,.198,.47,.258,.47,.29,.06,.36,.06,.286,.95,.216,.95,.246,.61,.186,.61,.158,.95,.085,.95,.121,.61,0,.61)
      for(let a of [.311,.526]){
        poly(ink,a,.95,a+.128,.06,a+.229,.06,a+.206,.95,a+.137,.95,a+.144,.74,a+.098,.74,a+.067,.95)
        poly(counter,a+.113,.57,a+.158,.247,a+.149,.57)
      }
      poly(ink,.765,.95,.779,.79,.9,.79,.911,.558,.81,.558,.788,.462,.82,.18,.85,.06,1,.06,.986,.222,.886,.222,.873,.409,.959,.409,.98,.5,.947,.848,.919,.95)
    },angle)
  }
  const nose=(color,marks)=>{
    rect(color,-3.05,-.14,2.09,.28)
    for(const [t,x,w,h,fill] of marks)text(t,x,0,w,h,fill,Math.PI/2,'900')
  }
  for(const side of [1,-1]){
    sign=side
    g.setTransform(side*s,0,0,-s,(side>0?3.05:2.55)*s,(side>0?1.34:2.68)*s)
    const pigment=g.createLinearGradient(0,.14,0,1.07)
    if(team==='alp'){
      pigment.addColorStop(0,'#031940');pigment.addColorStop(.42,'#0063ac');pigment.addColorStop(.69,'#0875ca');pigment.addColorStop(1,'#004590')
    }else if(team==='wil'){
      pigment.addColorStop(0,'#042059');pigment.addColorStop(.59,'#035cca');pigment.addColorStop(1,'#0c49ac')
    }else{
      pigment.addColorStop(0,'#acb0b8');pigment.addColorStop(.56,'#f6f6f5');pigment.addColorStop(1,'#ffffff')
    }
    rect(pigment,-3.05,0,5.6,1.34)
    if(team==='alp'){
      rect(dark,1.65,0,1,.98)
      rect(dark,-1.98,0,3.78,.203)
      rect(pink,-1.55,.834,1.57,.27)
      rect(pink,-3.05,.09,.99,.318)
      poly(dark,-2.312,.39,-2.09,.39,-2.169,.086,-2.219,.086)
      text('Microsoft',-2.42,.216,.151,.024,'#25242d',0,'600');text('mntn',-2.40,.129,.100,.027,'#25242d',0,'900')
      poly(pink,1.782,.706,2.34,.722,2.34,.895,2.14,.898,1.782,.855)
      rect(dark,-3.05,0,1.04,.104)
      rect(dark,-3.05,.61,.907,.12)
      poly(dark,-1.86,.442,-.72,.479,-.338,.437,.132,.197,-1.75,.17)
      poly('#093a70',-.436,.519,-.219,.571,.786,.371,.917,.346,.67,.429,-.339,.618)
      bwt(.378,.381,.812,.192,.002)
      text('MODO',-.157+side*.046,.535,.094,.024,white)
      text('✵',-.157-side*.096,.537,.058,.058)
      text('MODO',-.28,.713,.091,.019)
      text('CASINO',-.273,.692,.099,.014)
      // Lower nose flanks show the dark laminate, with narrow blue shoulders.
      poly('#11151c',-2.018,.45,-1.815,.484,-1.59,.536,-1.482,.49,-1.482,.34,-2.018,.29)
      text('FIA',-1.815,.465,.05,.022,white);text('INFINOX',-2.23,.275,.26,.046,white)
      text('BINANCE',-1.62,.515,.139,.024,white)
      text('MSC',-1.238,.484,.327,.083,white);text('MOSER.WATCH',-1.223,.615,.267,.027)
      text('Delphi',.118,.256,.112,.022)
      text('TRAKRACER     JAAQ',.351,.243,.256,.02)
      text('IndraMind',2.156,.642,.223,.028)
      text('BWT',-.927,.619,.091,.021,white)
      text('Businessolver',.695,.243,.171,.021)
      eni(2.091,.836,.331,.11,dark)
      // Separate projection strip for the airbox and spine.
      g.save()
      g.translate(-2.99,.26)
      const coat=g.createLinearGradient(0,.55,0,1.05)
      coat.addColorStop(0,'#013277');coat.addColorStop(.43,'#0868bb');coat.addColorStop(.81,'#0456a9');coat.addColorStop(1,'#052c74')
      rect(coat,0,.55,1.91,.523)
      poly(dark,.54,1.063,.734,.929,1.9,.735,1.9,1.073)
      poly(dark,.681,.956,1.256,.598,1.91,.548,1.91,1.004,1.399,.833)
      poly(dark,.598,.949,1.006,.584,1.428,.59,.884,.938)
      poly(pink,.669,.922,.96,.896,1.391,.617,1.034,.606)
      poly('#062353',.676,.956,1.133,.593,1.064,.591,.626,.966)
      stamp(1.026,.741,.311,.152,()=>{
        poly(white,0,.957,.46,.02,.56,.02,.85,.59,1,.59,.94,.742,.89,.742,1,.957,.797,.957,.68,.742,.377,.742,.437,.597,.605,.597,.491,.351,.196,.957)
      },-.064)
      rect(dark,1.275,.691,.176,.119)
      text('10',1.353,.761,.118,.079,white,-.085,'900')
      eni(.395,.884,.382,.112)
      text('A',.135,.943,.049,.036,white,0,'italic 900')
      text('▲ avature',.29,.73,.214,.036)
      g.restore()
      rect(pink,1.883,1.042,.626,.219)
      text('Businessolver',2.179,1.183,.176,.022,'#171634',0,'bold italic')
      text('BWT',2.329,1.182,.066,.019,'#171634',0,'900')
    }else if(team==='wil'){
      // Bahrain, no. 23. Keep the dark lower tub, overcut and rear white
      // panel on one continuous curve, across the source mesh boundaries.
      rect('#101116',-3.05,0,5.6,.635)
      poly('#10233e',-2.89,.218,-1.737,.577,-1.05,.623,-.46,.645,-.483,.728,-1.48,1.03,-2.976,.742)
      poly('#0371cc',-2.89,.218,-1.743,.587,-1.04,.632,-.65,.65,-.49,.752,-1.58,.87,-2.86,.53)
      poly('#e8e9ee',-2.827,.229,-1.718,.582,-1.05,.626,-.744,.636,-.743,.646,-1.064,.635,-1.728,.592)
      poly('#d62823',-2.83,.211,-1.72,.576,-1.05,.623,-.745,.631,-.744,.637,-1.05,.627,-1.72,.583)
      poly('#0453a8',-.69,.701,.156,.671,1.528,.726,1.584,.586,.411,.533,-.393,.61)
      const aqua=g.createLinearGradient(0,.24,0,.68)
      aqua.addColorStop(0,'#055a9b');aqua.addColorStop(.86,'#15ace5');aqua.addColorStop(1,'#087bcd')
      const area=(fill,path)=>{g.fillStyle=fill;g.fill(new Path2D(path))}
      area('#e8ebed','M-.247 .314 Q-.03 .18 .28 .202 L.872 .223 Q1.207 .245 1.447 .584 L.693 .567 L-.13 .385Z')
      area('#0c1527','M-.78 .656 Q-.232 .661 .41 .57 L-.111 .304 L-.58 .422Z')
      area(aqua,'M-.786 .635 Q-.236 .652 .406 .561 L-.1 .325 L-.448 .429 Q-.652 .441 -.676 .478Z')
      area('#06142b','M-.111 .304 L.428 .56 L.452 .56 L-.091 .299Z')
      area('#043376','M.398 .558 Q.986 .632 1.66 .673 L1.66 .418 L1.287 .374 L1.058 .531Z')
      area('#0b121e','M.91 .51 L1.543 .642 L1.585 .333 L1.124 .245Z')
      rect('#05080d',-.067,.866,1.795,.415)
      poly('#0057ba',.311,1.086,.483,1.072,1.57,1.041,1.57,.584,.836,.618,.57,.807)
      poly('#003297',.42,1.075,1.6,1.013,1.6,.743,1,.811,.65,.894)
      poly('#0b0d15',-.15,.873,-.134,1.151,.397,1.14,.592,.895,.509,.873)
      const copper=g.createLinearGradient(0,.894,0,1.114)
      copper.addColorStop(0,'#8b4319');copper.addColorStop(.58,'#ff9b40');copper.addColorStop(1,'#a45516')
      rect(copper,-.06,.914,.197,.2)
      for(let i=0;i<12;i++)rect('#3f1b0e99',-.06+i*.016,.914,.005,.191)
      rect('#07080d',-.141,.887,.081,.263)
      rect('#181b22',.133,.904,.01,.205)
      text('DURACELL',.334,.986,.33,.049)
      text('ATLASSIAN',.768,.762,.79,.081,white,.033,'900')
      stamp(.777,.892,.218,.132,()=>{
        area(white,'M0 .89 L.211 .353 Q.257 .246 .31 .336 Q.46 .611 .465 .975 L.06 .975 Q0 .975 0 .89 M.329 .235 Q.41 .035 .461 .01 Q.506 -.02 .544 .073 L.997 .923 Q1 .978 .952 .978 L.557 .978 Q.49 .622 .329 .235')
      })
      text('WILKINSON',1.264,.927,.189,.033,white,0,'italic bold')
      text('SWORD',1.264,.891,.119,.021)
      text('Claude',-.248,.718,.195,.054,white,0,'500')
      text('✳',-.389,.72,.064,.067,'#f46e3a')
      text('kraken',.15,.731,.218,.044)
      stamp(.003,.736,.055,.043,()=>area(white,'M.018 1 L.018 .55 A.484 .5 0 1 1 .982 .55 V1 H.82 V.622 H.75 V1 H.55 V.622 H.46 V1 H.27 V.622 H.20 V1Z'))
      komatsu(.564,.352,.731,.116,'#03156f')
      text('BARCLAYS',-.017,.51,.469,.084,white,0,'600')
      stamp(-.334,.512,.11,.102,()=>{
        area(white,'M.45 .053 L.65 .035 L.628 .131 L.564 .204 L.659 .215 L.766 .104 L.92 .134 Q1 .187 .963 .48 L.903 .709 L.746 .851 L.744 .705 L.66 .611 L.68 .84 L.493 .997 L.309 .838 L.334 .608 L.259 .708 L.245 .844 L.106 .716 Q-.02 .43 .027 .19 L.111 .115 L.231 .095 L.344 .206 L.431 .226 L.457 .162 L.293 .104Z')
      })
      gulf(1.194,.474,.134,0)
      rect('#122768',1.715,.404,.77,.589)
      poly('#eff1f5',1.718,.692,2.474,.824,2.489,.523,1.754,.409)
      komatsu(2.062,.844,.43,.074,white)
      stamp(2.096,.659,.209,.148,()=>{
        g.fillStyle='#101219';g.beginPath();g.ellipse(.5,.5,.49,.485,0,0,Math.PI*2);g.fill()
        text('Estrella',.5,.41,.743,.231)
        text('Galicia',.5,.663,.669,.218)
      })
      text('brillio',-1.16,.663,.191,.051)
      text('Stephens',-1.151,.56,.323,.067,white,0,'400')
      // Panel split and flush hardware visible just ahead of the coolers.
      g.lineWidth=.002
      g.strokeStyle='#092a4f9e'
      g.stroke(new Path2D('M-.522 .61 L-.493 .448 M.852 .205 L.93 .27 L.995 .404'))
      for(const h of [.492,.54,.588]){
        g.beginPath();g.arc(-.496-(h-.492)*.158,h,.003,0,2*Math.PI);g.fillStyle='#09142d';g.fill()
      }
      rect('#0b0e16',-1.07,.773,.855,.208)
      rect('#0057bb',-.648,.783,.543,.067)
    }else{
      rect(dark,-1.974,.023,3.595,.227)
      rect('#393a3e',-3.05,.014,1.049,.117)
      rect('#d6d8dc',-3.05,.13,1.032,.269)
      poly('#bdc1c4',-2.99,.126,-2.05,.126,-2.05,.19,-2.615,.176)
      text('TOYOTA',-2.454,.295,.31,.047,dark,0,'900')
      text('GAZOO Racing',-2.454,.245,.31,.03,dark)
      rect('#b3b6bb',1.743,.314,.762,.318)
      rect('#d7d8da',1.731,.628,.766,.138)
      poly(dark,-2.82,.276,-1.777,.384,-1.639,.63,-.743,.673,-.243,.586,.799,.63,1.44,.707,1.765,.741,1.786,.192,1.113,.206,1.021,.289,.027,.198,-1.379,.402)
      poly(white,-.791,.62,.161,.604,.966,.619,1.16,.458,.963,.267,.393,.222,-.449,.233,-.656,.371)
      poly(red,-2.5,.472,-1.774,.64,-.924,.695,-.277,.598,.721,.631,1.074,.589,1.069,.723,.561,.699,-.22,.691,-1.791,.669)
      rect(red,-.09,.833,.332,.231)
      g.fillStyle=white
      g.fill(new Path2D('M-.708 .615 Q-.187 .637 .419 .556 L1.22 .449 L1.19 .174 L-.478 .155Z'))
      g.fillStyle=dark
      g.fill(new Path2D('M-.671 .643 Q-.06 .623 .427 .58 L1.163 .525 L1.203 .511 L.431 .564 Q-.04 .611 -.671 .63Z'))
      g.fillStyle=red
      g.fill(new Path2D('M-.29 .615 Q.364 .566 1.155 .519 L1.136 .42 L.616 .518Z'))
      g.fillStyle=dark
      g.fill(new Path2D('M-.636 .415 Q-.061 .102 .811 .14 L1.312 .249 L1.35 .035 L-.665 .049Z'))
      haas(.401,.399,1.043,.218,-.161)
      rect(red,-.055,.852,.285,.192)
      text('FIX',-.374,.53,.122,.065,dark)
      text('NETWORK',-.371,.479,.13,.019,dark)
      // The shoulder is now projected from the flank, so carry the red
      // nose panel in that projection rather than sampling the roof's edge.
      poly(red,-2.735,.224,-2.64,.235,-2.29,.31,-1.928,.438,-1.705,.487,-1.291,.532,-1.13,.534,
        -1.13,.70,-1.291,.69,-1.705,.605,-1.928,.525,-2.29,.394,-2.64,.30,-2.735,.241)
      rect(white,-1.13,.492,.422,.113)
      text('ORION',-.925-side*.055,.565,.218,.043,dark,0,'italic 900')
      text('180',-.925+side*.111,.565,.115,.043,red,0,'italic 900')
      text('I N S U R A N C E',-.92,.513,.299,.022,dark)
      g.save()
      g.translate(-2.99,.26)
      rect(white,0,.55,1.91,.521)
      poly(dark,0,.85,.283,.83,.352,1.07,0,1.07)
      poly(red,0,.866,.255,.854,.336,1.07,0,1.07)
      text('RUCKUS',.171,.956,.179,.036,white,0,'900')
      text('®',.259,.979,.017,.017,white)
      poly(dark,.09,.69,1.63,.633,1.9,.548,.93,.567,.628,.633)
      poly(red,.118,.672,1.089,.632,1.348,.604,.734,.574)
      stamp(.794,.833,.943,.211,()=>{
        poly(dark,0,.8,.182,.032,.5,.032,.43,.238,.262,.238,.148,.765,.317,.765,.362,.569,.247,.569,.287,.376,.507,.376,.378,1,.042,1)
        poly(red,.388,1,.576,.032,.937,.032,1,.243,.87,.594,.766,.61,.971,1,.777,1,.555,.434,.775,.425,.835,.237,.659,.237,.534,1)
      },-.147)
      text('87',1.378,.756,.115,.046,dark,0,'900')
      text('H A A S    A U T O M A T I O N',.407,.694,.442,.018,dark)
      g.restore()
      rect(white,-1.199,.701,.315,.103)
      // Separate inner and outer endplate surfaces.
      rect(white,-2.82,.03,.668,.354)
      poly(red,-2.302,.334,-2.22,.169,-2.225,.079,-2.384,.079)
      haas(-2.478,.195,.225,.047)
      rect('#e50514',-2.82,.408,.668,.37)
      text('Mphasis',-2.452,.65,.28,.056,white)
      text('The Next Applied',-2.452,.602,.22,.014,white)
      rect(white,1.863,.322,.561,.71)
      rect('#1767b1',2.116-.103-side*.063,.795,.205,.077)
      text("PLAY'N",2.116-side*.063,.835,.179,.049,white)
      text('GO',2.116+side*.102,.837,.145,.089,red,0,'900')
      text('SINGHA',2.16,.669,.216,.041,dark,0,'900')
      text('CORPORATION',2.16,.636,.181,.014,dark)
      rect(dark,-1.083,.827,.401,.122)
      text('ZOOMEX',-.882,.88,.255,.034,white,0,'italic 900')
      text('TOYOTA GAZOO Racing',-.481,.829,.294,.029,dark)
      rect(white,1.884,1.042,.627,.223)
      text('ORION',2.136-side*.027,1.184,.096,.023,dark,0,'italic 900')
      text('180',2.136+side*.047,1.184,.049,.023,red,0,'italic 900')
      rect('#1261ac',2.282-side*.02,1.171,.067,.025)
      text("PLAY'N",2.314-side*.02,1.184,.057,.018,white)
      text('GO',2.314+side*.034,1.184,.039,.027,red,0,'900')
    }
  }
  // Top projection for the nose, front wing and moving rear flap.
  sign=1;top=true;g.setTransform(s,0,0,s,3.05*s,3.74*s)
  rect(bg,-3.05,-1.06,5.6,2.12)
  if(team==='alp'){
    rect(pink,-3.05,-1.06,.885,2.12)
    rect('#16191e',-3.05,-1.06,.12,2.12)
    rect(pink,1.744,-1,.81,2)
    nose('#075eab',[])

    // Rounded pink crown with an exposed blue margin, not a rectangular stripe.
    g.fillStyle=pink
    g.fill(new Path2D('M-2.515 0 Q-2.515 -.070 -2.458 -.079 L-2.22 -.094 L-1.98 -.110 L-1.01 -.17 L-1.01 .17 L-1.98 .110 L-2.22 .094 L-2.458 .079 Q-2.515 .070 -2.515 0Z'))
    stamp(-2.633,0,.110,.066,()=>poly(white,0,.96,.46,.02,.56,.02,.85,.59,1,.59,.94,.742,.89,.742,1,.957,.797,.957,.68,.742,.377,.742,.437,.597,.605,.597,.491,.351,.196,.957),Math.PI/2)
    text('A526',-2.711,0,.034,.012,white,Math.PI/2,'900')
    for(const [label,x,w,h] of [['eni',-2.462,.097,.035],['MSC',-2.365,.107,.036],['eToro',-2.26,.117,.027],['MOBILIZE',-2.15,.115,.019],['PIRELLI',-2.045,.108,.021],['ARCTIC WOLF',-1.962,.128,.021],['CASTORE',-1.88,.101,.026],['BWT',-1.76,.136,.045],['10',-1.526,.15,.099]]){
      text(label,x,0,w,h,dark,Math.PI/2,'900')
    }
    rect(dark,-2.799,-.12,.08,.24)
    text('ALPINE',-1.255,0,.193,.025,dark,Math.PI/2,'600')
    text('M O S E R',-1.388,0,.112,.015,dark,Math.PI/2,'900')
    text('BWT',-1.094,0,.091,.026,dark,Math.PI/2,'900')
    const wingLogo=(x,y,w,h,a)=>{
      text('BWT',x,y,w*1.038,h*1.13,white,a,'900')
      text('BWT',x,y,w,h,'#10164b',a,'900')
    }
    rect('#0d1016',-.962,-1,.951,2)
    g.save()
    g.beginPath();g.rect(-.962,-1,.951,2);g.clip()
    g.strokeStyle='rgba(78,86,96,.11)';g.lineWidth=.0008
    for(let q=-3;q<3;q+=.009){g.beginPath();g.moveTo(-.962,q);g.lineTo(-.011,q+.951);g.stroke()}
    g.restore()
    rect(pink,.44,-1,1.11,2)
    for(const hand of [1,-1]){
      text('eni',-.618,hand*.83,.064,.025,white,Math.PI/2)
      rect('#151723',.576,hand*.36-.354,.025,.708)
      rect('#161b30',1.238,hand*.36-.354,.044,.708)
      wingLogo(1.195,hand*.386,.585,.255,Math.PI/2)
    }
    rect('#111923',1.56,-.57,.27,1.14)
    text('A L P I N E',1.68,0,.88,.088,white,-Math.PI/2,'700')
    wingLogo(2.236,0,.853,.148,-Math.PI/2)
  }else if(team==='wil'){
    rect('#11141a',-3.05,-1.06,5.6,2.12)
    // Dedicated foil island. The centre section below the nose is carbon.
    for(const hand of [-1,1]){
      text('ATLASSIAN',.421,hand*.413,.402,.073,white,Math.PI/2,'900')
      rect('#a4a8b1',.08,hand*.411-.28,.117,.56)
    }
    rect('#138cce',.90,-.963,.814,.326)
    text('BARCLAYS',1.282,-.80,.560,.108)
    rect('#15171c',-.937,-.87,.819,.581)
    rect('#101218',.91,.097,.718,.725)
    // Keep the blue confined to the nose, away from the wing mainplane.
    rect('#006cc8',-2.919,-.175,2.139,.35)
    for(const h of [-1,1]){
      rect('#d44b39',-2.89,h*.121-.005,1,.01)
      rect('#f5f6f7',-2.86,h*.113-.003,1,.006)
    }
    const noseMarks=[['W',-2.775,.079,.046],['PIRELLI',-2.646,.139,.029],['KEEPER',-2.533,.117,.028],['VAST',-2.443,.141,.028],['brillio',-2.338,.133,.036],['betway',-2.243,.13,.031],['KOMATSU',-2.136,.163,.032],['kraken',-1.709,.145,.037],['23',-1.457,.184,.119],['BARCLAYS',-1.284,.163,.032],['ATLASSIAN',-1.092,.196,.034]]
    for(const [label,x,w,h] of noseMarks)text(label,x,0,w,h,white,Math.PI/2,'900')
    gulf(-1.939,0,.163,Math.PI/2)
    text('ATLASSIAN',2.113,0,.888,.078,white,-Math.PI/2,'900')
    text('betway',1.294,.422,.209,.048)
    text('JACKPOT CITY',1.294,.484,.211,.026)
    text('KEEPER',-.589,-.58,.146,.023)
    text('airia',-.77,-.595,.087,.025)
    rect('#16181c',-1.31,.26,.96,.72)
    for(let i=-2;i<0;i+=.008){
      g.strokeStyle='#81859026';g.lineWidth=.003;g.beginPath();g.moveTo(i,.263);g.lineTo(i+.658,.926);g.stroke()
    }
    text('KEEPER',-.812,.656,.313,.049,white)
    stamp(-1.031,.656,.089,.089,()=>{
      g.strokeStyle='#ffb623';g.lineWidth=.068
      g.beginPath();g.arc(.5,.5,.447,0,Math.PI*2);g.stroke()
      poly('#ffb623',.29,.158,.349,.158,.349,.858,.29,.858)
      poly('#ffb623',.429,.123,.493,.123,.493,.425,.773,.218,.815,.29,.566,.481,.849,.727,.777,.774,.493,.551,.493,.893,.429,.893)
    })
  }else{
    rect('#272932',-3.05,-1.04,.823,2.08)
    rect('#dddfe2',-2.851,-1.04,.384,2.08)
    rect('#a6a9ad',-2.492,-1.04,.128,2.08)
    for(const side of [1,-1]){
      poly(red,-2.769,.222*side,-2.529,.38*side,-2.434,.759*side,-2.566,.715*side)
      poly(dark,-2.698,.289*side,-2.588,.37*side,-2.519,.73*side,-2.565,.67*side)
    }
    rect(red,-2.89,-.137,1.887,.274)
    poly(white,-2.799,-.082,-1.319,-.135,-1.066,-.12,-1.066,.12,-1.319,.135,-2.799,.082)
    poly(dark,-1.477,-.087,-1.211,-.111,-.951,-.04,-.951,.04,-1.211,.111,-1.477,.087)
    for(const [label,x,w,h,color] of [['RUCKUS',-2.64,.103,.027,dark],['TOYOTA',-2.387,.152,.036,dark],['GAZOO Racing',-2.335,.148,.022,dark],['87',-1.7,.171,.114,dark]]){
      text(label,x,0,w,h,color,Math.PI/2,'900')
    }
    haas(-2.541,0,.144,.044,Math.PI/2,red,white)
    text('ZOOMEX',-2.454,0,.12,.026,dark,Math.PI/2,'900')
    text('IC',-2.112,0,.121,.049,dark,Math.PI/2,'italic 900')
    text('H A A S',-1.138,0,.106,.022,white,Math.PI/2)
    rect('#11131a',-.937,-1,.932,2)
    rect(white,.422,-1,.537,2)
    rect('#11131a',1.001,-1,.424,2)
    rect(white,1.012,-1,.101,2)
    for(const hand of [-1,1]){
      text('IC',-.569,hand*.322,.162,.058,white,Math.PI/2,'italic 900')
      text('Your Trading Edge',-.556,hand*.498,.171,.019,white,Math.PI/2,'400')
      stamp(.632,hand*.367,.475,.149,()=>{
        poly(dark,0,.77,.185,.01,.441,.01,.37,.268,.235,.268,.115,.746,.25,.746,.296,.579,.233,.579,.28,.382,.486,.382,.354,1,.018,1)
        poly(red,.414,.998,.617,0,.935,0,1,.197,.85,.49,.945,.998,.777,.998,.678,.474,.803,.219,.717,.219,.559,.998)
      },Math.PI/2)
    }
    for(const hand of [1,-1])poly(red,-2.74,.037*hand,-2.649,.077*hand,-1.704,.115*hand,-1.078,.195*hand,-1.078,.141*hand,-1.704,.097*hand,-2.649,.063*hand)
    rect(red,-2.755,-.076,.044,.152)
    for(let k=0;k<7;k++)rect(red,-1.969+.008*k,-.063,.004,.126)
    rect('#102557',-1.969,-.063,.029,.064)
    text('TOYOTA',-1.557,0,.117,.02,dark,Math.PI/2,'900')
    text('TGR',-1.512,0,.091,.024,red,Math.PI/2,'900')
    rect(dark,1.9,-.59,.45,1.18)
    rect(red,1.943,-.586,.272,1.172)
    haas(2.075,0,.85,.149,-Math.PI/2,white,red)
  }
  return c.toDataURL().split(',')[1]
}

// Small orthographic projection for the upward facing fork. Keep the
// markings legible from above without repeating them on the underside.
function crown(team){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d'),ink=team==='haa'?'#10141b':'#50223f'
  g.fillStyle=team==='haa'?'#f8f8f7':'#fc6fae'
  g.fillRect(0,0,512,512)
  g.translate(256,256)
  const lettering=(text,x,y,w,h,color=ink,weight='bold')=>{
    g.save();g.font=weight+' 100px Arial';g.fillStyle=color
    const m=g.measureText(text)
    g.translate(x-w/2,y+h/2);g.scale(w/m.width,h/m.actualBoundingBoxAscent)
    g.fillText(text,0,0);g.restore()
  }
  const stroke=(d,k=2)=>{
    g.strokeStyle=ink;g.lineWidth=k;g.lineJoin='round'
    g.stroke(new Path2D(d))
  }
  if(team==='haa'){
    lettering('SINGHA',0,46,65,13,ink,'bold')
    g.scale(1,-1)
    // Crest and second mark follow the VF-26 launch overhead.
    stroke('M-17 -30 L-10 -27 -7 -16 -16 -11 -12 -1 -5 2 -5 6 -18 6 -16 -2 -22 -9 -17 -14 -21 -19 -12 -20 -15 -24 -22 -24 Z M-9 -28 L-6 -38 -2 -26 1 -29 -3 -16 7 -11 15 -13 12 -3 21 5 9 5 8 0 4 -1 1 -7 -6 -8 -8 -1 -2 4 -10 5 M12 -13 Q21 -18 14 -22 Q7 -27 12 -32 Q11 -25 18 -27 Q32 -27 20 -12 L17 -6 M-20 -21 L-26 -23 -29 -17 -34 -20 M-18 -10 L-27 -10 -28 -5 -32 -6 -28 -14 -15 -15',2.9)
    stroke('M-16 -27 L-11 -25 M-11 -20 L-6 -15 -10 -11 M-4 -12 L2 -10 M2 -6 L6 -5 M9 -8 L12 -8 M-4 -31 L-7 -27',1.7)
    g.scale(-1,1)
    g.fillStyle='#1978b6';g.fillRect(-39,63,48,17)
    lettering("PLAY'N",-15,71,44,11,'#ffffff','bold italic')
    lettering('GO',21,71,34,20,'#db1a25','bold italic')
  }else{
    // The A526 mark faces the cockpit.
    g.rotate(Math.PI)
    stroke('M-38 72 Q0 80 38 72',2.2)
    stroke('M-22 21 L-22 -11 -12 -3 0 -22 12 -3 22 -11 22 21 Z M-16 20 L0 -8 16 20 M-11 20 L0 0 11 20 M-23 -15 L-14 -12 -6 -23 -12 -28 0 -42 12 -28 6 -23 14 -12 23 -15 M-6 -28 H6 M0 -40 V-16',3.5)
    stroke('M-27 29 H27 M-21 34 H21',2)
  }
  return c.toDataURL().split(',')[1]
}
function rimPrint(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const g=canvas.getContext('2d')
  g.fillStyle='#0a0b10';g.fillRect(0,0,1024,1024)
  g.translate(512,512)
  for(let n=0;n<2;n++){
    g.rotate(Math.PI)
    const step=Math.PI/18
    for(let j=-5;j<5;j++){
      g.beginPath();g.arc(0,0,502,(j+.02)*step,(j+.99)*step)
      g.arc(0,0,390,(j+.99)*step,(j+.02)*step,true)
      g.fillStyle=j%2?'#ae30b1':'#ece9e3';g.fill()
      g.save();g.rotate((j+.5)*step+Math.PI/2)
      g.fillStyle=j%2?'#e9e1db':'#ab25a2';g.font='900 40px Arial';g.textAlign='center';g.fillText('J',0,-428)
      g.restore()
    }
    const text='JACKPOT CITY'
    for(let j=0;j<text.length;j++){
      g.save();g.rotate((j-(text.length-1)*.5)*.107)
      g.fillStyle='#eeeae2';g.font='bold 55px Arial';g.textAlign='center'
      g.fillText(text[j],0,-423);g.restore()
    }
  }
  return canvas.toDataURL().split(',')[1]
}
function instruments([id,item]){
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  canvas.width=1024;canvas.height=item==='dash'?560:1024
  if(item==='slick'){
    let seed=id==='haa'?26:526
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const pixels=g.createImageData(1024,1024)
    for(let y=0;y<1024;y++){
      const wear=Math.min(1,Math.min(y,1023-y)/126)
      const track=random()*3
      let grain=0
      for(let x=0;x<1024;x++){
        grain=.91*grain+3.2*(random()-.5)
        const wearBand=id==='alp'?.55*Math.sin(y*.092)+.42*Math.sin(y*.27)+.78*Math.sin(y*.027):2*Math.sin(y*.092)+1.4*Math.sin(y*.27)+2.8*Math.sin(y*.027)
          const shade=17+wear*(6+wearBand+track+grain+random()*5+Math.max(0,random()-.976)*970)
        pixels.data.set([shade,shade,shade+2,255],(1024*y+x)*4)
      }
    }
    g.putImageData(pixels,0,0)
  }else if(item==='dash'){
    const accent=id==='alp'?'#36bcff':'#f94940'
    g.fillStyle='#10141a';g.fillRect(0,0,1024,560)
    g.textAlign='center'
    for(let i=0;i<22;i++){
      g.fillStyle=i<5?'#3be579':'#344053';g.fillRect(22+i*45,16,38,19)
    }
    g.fillStyle=accent;g.fillRect(332,63,360,439)
    g.fillStyle='#08090a';g.fillRect(338,69,348,427)
    g.fillStyle='#f7f9fe';g.font='bold 360px Arial';g.fillText('N',512,410)
    for(const [x,lines] of [[166,['SPEED','000','RPM','0000']],[858,['MODE','PIT','SOC','100%']]]){
      for(const [i,t] of lines.entries()){
        g.fillStyle=i%2?'#f7f9fe':accent;g.font='bold '+(i%2?106:53)+'px Arial'
        g.fillText(t,x,[119,235,366,478][i])
      }
    }
  }else{
    g.translate(512,512)
    g.fillStyle='#202126';g.fillRect(-512,-512,1024,1024)
    for(let r=350;r<477;r+=3){
      g.strokeStyle=r%2?'#303033':'#252529'
      g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.stroke()
    }
    for(const radius of [362,368,455,463,475]){
      g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.strokeStyle='#16161c';g.lineWidth=2;g.stroke()
    }
    for(let i=0;i<72;i++){
      g.rotate(Math.PI/36);g.fillStyle='#34343a';g.fillRect(-1,-473,3,5)
    }
    g.save();g.rotate(-.65)
    g.fillStyle='#d3ceac';g.fillRect(-35,-432,72,16)
    for(let j=0;j<21;j++){g.fillStyle='#111';g.fillRect(-33+3*j,-430,1+j%2,12)}
    g.restore()
    const wallInk='#f1d354'
    if(id!=='alp'){g.strokeStyle=wallInk;g.lineWidth=5;g.beginPath();g.arc(0,0,358,0,Math.PI*2);g.stroke()}
    for(const k of id==='alp'?[0,2]:[0,1,2,3]){
      const title=id==='alp'?(k===0?'PIRELLI':'P ZERO'):(k%2?'P ZERO':'PIRELLI')
      const a=title==='P ZERO'?.155:.124
      for(let i=0;i<title.length;i++){
        g.save();g.rotate(Math.PI/2*k+(i-(title.length-1)/2)*a)
        g.fillStyle=wallInk;g.textAlign='center';g.font='900 italic 69px Arial Black,Arial'
        g.fillText(title[i],0,-387,a*418)
        if(!k||k===2)if(i<6)g.fillRect(-27,-450,54,9)
        g.restore()
      }
      g.save();g.rotate(Math.PI/2*k+.727)
      g.fillStyle='#9e9ea1';g.font='bold 14px Arial'
      g.fillText('P ZERO   •   18',-45,-372);g.restore()
    }
  }
  return canvas.toDataURL().split(',')[1]
}
function alpineFlank(){
  const c=document.createElement('canvas')
  c.width=2048;c.height=1024
  const g=c.getContext('2d'),sx=c.width/1.9,sy=c.height/1.48
  g.fillStyle='#10141b';g.fillRect(0,0,c.width,c.height)
  // Separate left and right strips. Draw the blue shoulder along the selected
  // geometry, carbon underneath, rather than borrowing the front-wing atlas.
  for(const hand of [1,-1]){
    g.setTransform(hand*sx,0,0,-sy,hand>0?2.8*sx:-.9*sx,(hand>0?.74:1.48)*sy)
    const poly=(fill,p)=>{g.fillStyle=fill;g.beginPath();g.moveTo(...p[0]);for(const v of p.slice(1))g.lineTo(...v);g.closePath();g.fill()}
    const top=[[-2.8,.207],[-2.74,.223],[-2.66,.263],[-2.47,.321],[-2.30,.375],[-2.11,.441],[-1.985,.482],[-1.673,.592],[-1.482,.628],[-1.268,.649],[-.9,.655]]
    const blue=top.map(([x,y])=>[x,y-.025-(x> -1.98?.024:0)])
    g.save();g.beginPath();g.rect(-2.8,0,1.9,.74);g.clip()
    g.strokeStyle='rgba(80,90,101,.18)';g.lineWidth=.0009
    for(let k=-3.5;k<-.1;k+=.005){g.beginPath();g.moveTo(k,0);g.lineTo(k+.74,.74);g.stroke()}
    poly('#0864b5',[...top.map(([x,y])=>[x,y+.016]),...blue.reverse()])
    const mark=(words,x,y,w,h,angle=0)=>{
      g.save();g.translate(x,y);g.rotate(angle);g.scale(hand,-1);g.fillStyle='#f4f4f5';g.font='900 100px Arial'
      const m=g.measureText(words);g.scale(w/m.width,h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent))
      g.fillText(words,-m.width*.5,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5);g.restore()
    }
    mark('eToro',-2.286,.302,.207,.046,.29)
    mark('FIA',-1.908,.405,.067,.033,.20)
    mark('MSC',-1.213,.509,.262,.083,.03)
    mark('BINANCE',-1.435,.583,.156,.023,.10)
    mark('MOSER.WATCH',-1.186,.619,.238,.019,.02)
    g.restore()
  }
  return c.toDataURL().split(',')[1]
}
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage()
  for(const id of ['alp','wil','haa']){
    if(process.argv.length>2&&!process.argv.slice(2).includes(id))continue
    if(controls[id])writeFileSync('cache/'+id+'-laminate.png',Buffer.from(await page.evaluate(laminate,[id,controls[id]]),'base64'))
    if(id!=='wil')writeFileSync('cache/'+id+'-crown.png',Buffer.from(await page.evaluate(crown,id),'base64')); if(id==='alp')writeFileSync('cache/alp-nose-flank.png',Buffer.from(await page.evaluate(alpineFlank),'base64'))
    if(id!=='wil')for(const item of ['sidewall','dash','slick'])writeFileSync('cache/'+id+'-'+item+'.png',Buffer.from(await page.evaluate(instruments,[id,item]),'base64'))
    if(id==='wil')writeFileSync('cache/wil-wheel.png',Buffer.from(await page.evaluate(rimPrint),'base64'))
    if(id==='haa'){
      writeFileSync('cache/haa-nose-cheek.png',Buffer.from(await page.evaluate(haasNoseCheek),'base64'))
      writeFileSync('cache/haa-mainplane.png',Buffer.from(await page.evaluate(haasMainplane),'base64'))
    }
    const image=await page.evaluate(draw,id)
    writeFileSync('cache/'+id+'-atlas.png',Buffer.from(image,'base64'))
  }
}finally{await browser.close()}
