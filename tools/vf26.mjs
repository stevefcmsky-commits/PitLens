import {fairing} from './halo.mjs'
import {cowl,sidepod,floorEdge} from './panels.mjs'
import {cockpit} from './fabrication.mjs'
import {sourceAxle} from '../src/front-axle.ts'

// VF-26 pre-season track specification (Barcelona shakedown, Bahrain test).
// Independent reconstruction using team track photographs rather than launch art.
// All section coordinates are estimates in the wheel-centred display frame;
// front wing/pylons and intake sections are not factory CAD.
export function vf26(w){
  const {mesh,loft,box,plate,tube,shaft,rod,foil,wheel,material,side,paint,carbon,edge,metal,black,top,flank}=w
  const pearl=material('white_paint',0xf8f8f7),red=material('gr_paint',0xd51021)
  const wing='front-wing',flap='front-wing_F',tail='rear-wing',shell='chassis'
  // The real car has a broad, blunt, rounded rectangular nose tip, with a
  // white crown, a thin red shoulder stripe and independently mapped black
  // cheeks. Front track/wheel envelope and the existing suspension datum stay.
  const cheek=material('haa_nose_cheek_paint',0xffffff,'haa-nose-cheek')
  const servicePanel=face=>face&&face.x0>=-1.47&&face.x0<-.84&&face.band>=8&&face.band<=17?carbon:paint
  const crownFace=b=>b>=7&&b<=18
  const cheekFace=b=>b<=6||b>=19&&b<=30||b>=43
  const noseFinish=face=>{
    if(!face)return paint
    if(servicePanel(face)===carbon)return carbon
    return crownFace(face.band)?paint:cheekFace(face.band)?cheek:carbon
  }
  const cheekUV=(x,y,z)=>[(Math.max(-2.80,Math.min(-1.065,x))+2.80)/1.735,(z>0?.015:.515)+.47*(1-(Math.max(.145,Math.min(.745,y))-.145)/.6)]
  loft('nose',paint,[
    [-2.758,.211,.233,.014,0,.71],[-2.748,.198,.246,.064,0,.67],
    [-2.721,.19,.257,.101,0,.64],[-2.66,.204,.281,.111,0,.64],
    [-2.44,.251,.353,.129,0,.64],[-2.23,.325,.428,.145,0,.65],
    [-1.928,.406,.52,.159,0,.66],[-1.705,.449,.602,.172,0,.66],
    [-1.291,.422,.69,.181,0,.66],[-1.078,.403,.704,.184,0,.66]
  ],1,(x,y,z,up,wall,face)=>{
    if(!face||crownFace(face.band)){
      const squeeze=x< -2.35?.80+(x+2.758)*.14:x< -1.078?.86+(x+2.35)*.11:1
      return top(x,y,z*squeeze)
    }
    return cheekUV(x,y,z)
  },noseFinish)
  loft(shell,paint,[[-1.078,.403,.704,.184],[-.969,.409,.702,.206],[-.89,.383,.7,.235],[-.845,.3,.699,.251],[-.814,.183,.66,.26],[-.801,.18,.33,.268],[-.51,.088,.305,.291],[.028,.058,.303,.298],[.65,.061,.269,.228],[1.31,.094,.213,.127]],1,flank,servicePanel)
  loft(shell,paint,[[-.155,.262,.65,.21],[-.101,.244,.731,.249],[.04,.236,.746,.266],[.209,.211,.64,.225],[.594,.194,.426,.18],[.925,.192,.387,.14],[1.676,.202,.375,.089]],1,(x,y,z)=>flank(x<.354?x:1.573,Math.max(.742,y),z))
  loft(shell,carbon,[[-1.893,.44,.48,.05],[-1.675,.367,.471,.122],[-1.335,.313,.501,.172],[-1.124,.277,.541,.185],[-.803,.19,.534,.215]])
  // Rounded rectangular roll hoop, recessed grille and split intake.
  loft(shell,paint,[[-.033,.84,1.012,.138,0,.59],[.029,.799,1.019,.147,0,.63],[.156,.733,1.004,.147,0,.7],[.264,.692,.959,.133,0,.8]])
  const mouth=Array.from({length:57},(_,i)=>{
    const a=i*Math.PI/28
    const curve=v=>Math.sign(v)*Math.abs(v)**.61
    return [-.04,.926+.083*curve(Math.sin(a)),.135*curve(Math.cos(a))]
  })
  tube(shell,carbon,.01,mouth.slice(0,-1),true,64)
  mesh(shell,black,[[0,1],[.008,.93],[.065,.866],[.124,.764],[.128,.002]].map(([x,k])=>
    mouth.map(([a,y,z])=>[a+x,.926+(y-.926)*k,z*k])),undefined,true)
  for(const s of [-1,1]){
    mesh(shell,carbon,[0,.084].map(d=>[[-.036+d,.844,.06*s],[-.036+d,.991,.014*s]]))
    tube(shell,carbon,.004,[[-.042,.844,.06*s],[-.042,.931,.033*s],[-.042,.991,.014*s]])
  }
  tube(shell,carbon,.004,[[-.042,.891,-.048],[-.042,.89,0],[-.042,.891,.048]])
  box('cameras',carbon,[.072,1.051,0],[.122,.021,.059])
  box(shell,carbon,[.062,1.029,0],[.073,.03,.049])
  box('cameras',material('tv_yellow',0xe4fc26),[.041,1.068,0],[.101,.031,.214],.011)
  box('cameras',black,[.024,1.084,0],[.082,.012,.124],.004)
  for(const t of [-1,1])shaft('cameras',black,[-.013,1.068,t*.082],[-.004,1.068,t*.082],.0105)
  cowl(w,[
    [.024,.55,.244,.74,.149,.85,.118,1.009,1.01],
    [.126,.507,.259,.748,.155,.839,.132,1.012,1.013],
    [.302,.473,.26,.746,.175,.822,.129,.981,.989],
    [.495,.426,.244,.721,.166,.786,.105,.91,.962],
    [.702,.39,.221,.676,.149,.727,.081,.822,.914],
    [.93,.343,.199,.604,.132,.658,.073,.746,.85],
    [1.148,.308,.158,.523,.109,.577,.06,.666,.78],
    [1.327,.288,.142,.474,.09,.521,.052,.61,.715],
    [1.441,.284,.128,.457,.081,.496,.05,.58,.658],
    [1.469,.285,.125,.451,.078,.489,.048,.574,.633],
    [1.512,.289,.122,.448,.075,.485,.048,.568,.601],
    [1.563,.295,.118,.44,.074,.477,.05,.559,.572],
    [1.857,.311,.107,.414,.072,.461,.057,.528,.529]
  ],(x,y,z)=>flank(x-2.99,Math.max(.55,y)+.26,z))
  cockpit(w,[-.47,.32],[-.71,.626],0x202125,0x25252a,0xec123f,'haa')
  // VF-26. Sweep the tip back from the service panel to the white
  // fork, with a carbon lower blade and long descending rear shoulders.
  fairing(w,pearl,[
    [-.694,.852,0,.107,.036,pearl,0,.034],
    [-.686,.852,.026,.101,.036,pearl,.04,.027],
    [-.669,.853,.056,.091,.035,pearl,.095,.019],
    [-.646,.854,.098,.076,.034,pearl,.19,.012],
    [-.608,.854,.162,.068,.034,pearl,.365,.003],
    [-.567,.852,.207,.057,.033,pearl,.59],
    [-.522,.848,.242,.045,.032,pearl,.86],
    [-.467,.842,.268,.036,.031,pearl,1.16],
    [-.399,.834,.282,.031,.03,pearl,1.425],
    [-.316,.822,.287,.029,.029],
    [-.235,.807,.286,.028,.029],
    [-.179,.796,.283,.028,.031],
    [-.132,.783,.278,.029,.034],
    [-.086,.768,.271,.03,.037],
    [-.051,.747,.263,.025,.033],
    [-.032,.725,.252,.017,.023]
  ],[
    [.82,-.818,-.602,.081,pearl,.009],[.809,-.841,-.647,.043,pearl,.01],
    [.797,-.865,-.704,.022,pearl,.01],[.781,-.893,-.749,.016,pearl,.01],
    [.761,-.921,-.783,.015,black,.003],[.738,-.962,-.819,.015,black,.004],
    [.72,-.988,-.841,.016,black],[.707,-1.007,-.846,.019,black],
    [.697,-1.018,-.848,.026,black],[.686,-1.021,-.856,.027,black]
  ],{team:'haa',patches:[[6,12]],u:x=>2.548+x,height:1.17})
  // Early track wing: low fixed main plane with a shallow swept leading
  // edge, separate thin cambered flaps and actual open slots. The flap
  // halves stop beside (not through) the nose, retaining the existing hinge.
  const span=rows=>[...rows.slice(1).reverse().map(([z,...a])=>[-z,...a]),...rows]
  const half=(rows,s)=>s>0?rows:[...rows].reverse().map(([z,...a])=>[-z,...a])
  const lowerWing=material('haa_mainplane_carbon',0xffffff,'haa-mainplane')
  const lowerDark=material('haa_wing_surface',0x10141b)
  const fixedFinish=f=>f&&f.band>=2&&f.band<=18?lowerWing:lowerDark
  const flapFinish=f=>f&&f.band>=2&&f.band<=20?paint:carbon
  const fixedStations=[[0,-2.808,.074,.275,.025,.010],[.12,-2.798,.075,.280,.026,.010],
    [.235,-2.774,.08,.278,.028,.010],[.42,-2.721,.091,.265,.030,.009],
    [.56,-2.66,.103,.253,.030,.009],[.66,-2.599,.126,.230,.024,.008],
    [.689,-2.59,.129,.218,.021,.008]]
  const fixedUV=(x,y,z)=>{
    const a=Math.abs(z),i=Math.max(1,fixedStations.findIndex(row=>row[0]>=a)),p=fixedStations[i-1],q=fixedStations[i];
    const t=Math.max(0,Math.min(1,(a-p[0])/(q[0]-p[0]))),lead=p[1]+t*(q[1]-p[1]),chord=p[3]+t*(q[3]-p[3]);
    return [Math.max(.001,Math.min(.999,(x-lead)/chord)),Math.max(.001,Math.min(.999,.5+z/1.4))]
  }
  foil(wing,lowerWing,span(fixedStations),fixedUV,fixedFinish)
  for(const s of [-1,1]){
    foil(flap,paint,half([[.129,-2.565,.123,.196,.036,.008],[.235,-2.541,.132,.197,.039,.008],
      [.405,-2.486,.144,.183,.040,.008],[.55,-2.427,.159,.166,.043,.008],
      [.625,-2.39,.169,.151,.040,.007],[.669,-2.367,.171,.142,.035,.007]],s),
      (x,y,z)=>top(.533+x+2.524-.397*z*z,y,z),flapFinish)
    foil(flap,paint,half([[.141,-2.426,.172,.126,.039,.007],[.253,-2.399,.178,.122,.041,.007],
      [.435,-2.339,.192,.115,.046,.007],[.563,-2.278,.21,.104,.042,.006],
      [.629,-2.242,.212,.097,.035,.006],[.665,-2.221,.213,.09,.026,.006]],s),
      (x,y,z)=>top(1.077+x+2.392-.405*z*z,y,z),flapFinish)
  }
  // Keep the black service panel continuous across the cockpit sill.
  // No separate skin on top of the service panel; the carbon region uses the same surface.
  for(const h of [-1,1]){
    tube(shell,pearl,.009,[[-.922,.649,.169*h],[-.842,.681,.205*h],[-.683,.67,.231*h],[-.392,.696,.252*h],[-.155,.744,.256*h]])
    for(const [x,y] of [[-.997,.699],[-.949,.697],[-.901,.696]])shaft(shell,metal,[x,y-.004,.083*h],[x,y+.001,.083*h],.0028,8)
  }
  // Three pressure pickups in front of the cockpit.
  shaft('nose',carbon,[-1.414,.64,0],[-1.414,.808,0],.009,16,.004)
  for(const y of [.72,.766,.808])shaft('nose',metal,[-1.469,y+.004,0],[-1.41,y,0],.0026,12)
  foil(tail,carbon,[[-.527,1.91,.748,.294,.082,.016],[-.42,1.918,.72,.292,.076,.016],[0,1.938,.694,.287,.078,.016],[.42,1.918,.72,.292,.076,.016],[.527,1.91,.748,.294,.082,.016]])
  foil('rear-wing_F',paint,[[-.521,2.117,.849,.186,.103,.009],[-.41,2.116,.835,.196,.112,.009],[0,2.109,.821,.207,.117,.010],[.41,2.116,.835,.196,.112,.009],[.521,2.117,.849,.186,.103,.009]],(x,y,z,up)=>top(2.08+.866-y,y,up?-z:z))
  plate('floor',carbon,[[-1.22,.124],[-.844,.065],[1.42,.055],[2.058,.307],[2.097,.335],[1.47,.133],[.69,.105],[-.816,.104]],0,.758)
  box('floor',edge,[.195,.046,0],[2.43,.015,.292])
  for(const s of [-1,1]){
    const pod=side(s,'sidepods'),front=side(s,'front-suspension'),rear=side(s,'rear-suspension'),board=side(s,'boards')
    wheel('front',s,-1.695,7,.178)
    wheel('rear',s,1.695,7,.178)
    loft(shell,paint,[[-.923,.36,.67,.028,.125],[-.765,.139,.673,.063,.222],[-.582,.098,.666,.074,.24],[-.293,.084,.707,.086,.255],[-.212,.079,.732,.083,.25],[-.153,.075,.775,.081,.247],[-.09,.076,.8,.077,.244],[-.025,.08,.792,.073,.237],[.045,.084,.765,.071,.219],[.141,.124,.724,.052,.172]],s)
    tube(side(s,'mirrors'),carbon,.014,[[-.352,.563,.461*s],[-.537,.711,.648*s],[-.644,.76,.662*s]])
    tube(side(s,'mirrors'),pearl,.012,[[-.679,.604,.224*s],[-.633,.68,.437*s],[-.652,.743,.611*s]])
    box(side(s,'mirrors'),carbon,[-.654,.759,.66*s],[.095,.058,.19],.022)
    box(side(s,'mirrors'),metal,[-.605,.757,.661*s],[.004,.041,.162])
    // High front inboard rocker with splayed wishbones and track rod.
    for(const [x,h,z,b,t] of [[-1.869,.506,.054,-1.726,.504],[-1.198,.611,.10,-1.683,.502],[-1.813,.437,.051,-1.711,.233],[-1.112,.414,.10,-1.66,.238],[...sourceAxle.haa.rack.map(v=>v/1000),-1.777,.379],[...sourceAxle.haa.rod.map(v=>v/1000),-1.674,.311]])
      rod(front,[x,h,s*z],[b,t,s*.701],.027,.0078,-.035,true)
    for(const [x,h,b,t] of [[1.292,.491,1.664,.502],[1.901,.533,1.724,.507],[1.218,.245,1.65,.225],[1.881,.276,1.721,.231],[1.54,.549,1.667,.258],[1.909,.35,1.805,.339]])
      rod(rear,[x,h,.091*s],[b,t,.64*s],.029,.012)
    shaft(rear,edge,[1.695,.327,.097*s],[1.695,.357,.674*s],.022)
    // Twin slim swept pylons fit against the underside of the wider tip.
    plate(wing,carbon,[[-2.683,.09],[-2.672,.165],[-2.639,.205],[-2.572,.218],
      [-2.551,.204],[-2.579,.155],[-2.593,.113],[-2.602,.093]],s*.087,.012,.002)
    for(const [x,y] of [[-2.637,.169],[-2.589,.15]])shaft(wing,metal,[x,y,.088*s],[x,y,.094*s],.004,10)
    const fp=side(s,'front-plates')
    // Thin curved endplate skin, sealed carbon edges. The real car's
    // outer foot rolls away from the 3-D wall instead of forming a slab.
    const outline=w.interpolate([
      [-2.65,.095,.113,.681,.673],[-2.61,.09,.172,.683,.672],
      [-2.55,.086,.242,.688,.668],[-2.46,.091,.285,.691,.662],
      [-2.34,.093,.311,.692,.659],[-2.27,.099,.294,.689,.662],
      [-2.205,.104,.229,.686,.667],[-2.16,.108,.144,.68,.675],
      [-2.148,.108,.113,.677,.677]],6)
    const sheet=offset=>outline.map(([x,lo,hi,z0,z1])=>Array.from({length:13},(_,i)=>{
      const u=i/12
      return [x+.009*Math.sin(Math.PI*u),lo+(hi-lo)*u,s*(z0+(z1-z0)*u-.013*Math.sin(Math.PI*u)+offset)]
    }))
    const out=sheet(.004),inside=sheet(-.004)
    mesh(fp,paint,out,(x,y,z)=>flank(x-.085,y,z),s<0)
    mesh(fp,paint,inside,(x,y,z)=>flank(x-.085,y+.4,-z),s>0)
    mesh(fp,carbon,[out[0],inside[0]],undefined,s<0)
    mesh(fp,carbon,[out.at(-1),inside.at(-1)],undefined,s>0)
    mesh(fp,carbon,out.map((row,i)=>[row[0],inside[i][0]]),undefined,s>0)
    mesh(fp,carbon,out.map((row,i)=>[row.at(-1),inside[i].at(-1)]),undefined,s<0)
    // Low sculpted outwash curl with painted crown, submerged in the plane.
    foil(fp,carbon,half([[.668,-2.607,.101,.382,.01,.006],[.704,-2.59,.086,.354,.025,.006],
      [.75,-2.55,.092,.31,.035,.005],[.797,-2.495,.117,.269,.017,.004],
      [.827,-2.46,.109,.213,.012,.005],[.867,-2.397,.097,.161,.007,.004]],s),undefined,
      f=>f&&f.band>=11&&f.band<=16?pearl:carbon)
    // Narrow horizontal winglet seen at midheight on the photographed car.
    foil(fp,carbon,half([[.669,-2.415,.233,.153,.015,.004],[.742,-2.402,.227,.121,.018,.004],
      [.812,-2.356,.222,.092,.012,.004],[.85,-2.345,.221,.075,.006,.003]],s))
    tube(fp,carbon,.0033,out.map(row=>row.at(-1)),false,42)
    for(const [x,y,z] of [[-2.535,.171,.677],[-2.428,.227,.669],[-2.291,.258,.664],[-2.221,.194,.673]]){
      shaft(fp,metal,[x,y,(z-.003)*s],[x,y,(z+.005)*s],.0036,10)
    }
    // Fine slot-gap supports and adjustable links, rather than broad plates.
    for(const [z,x,y] of [[.256,-2.523,.142],[.524,-2.434,.163]]){
      plate(flap,carbon,[[x,y],[x+.018,y],[x+.083,y+.064],[x+.067,y+.066]],s*z,.004,.001)
      shaft(flap,metal,[x+.061,y+.041,s*(z-.004)],[x+.061,y+.041,s*(z+.006)],.004,10)
      tube(flap,metal,.003,[[x+.024,y+.015,z*s],[x+.057,y+.043,z*s],[x+.099,y+.044,z*s]],false,12)
    }
    plate(side(s,'rear-plates'),paint,[[1.889,.985],[1.888,.809],[1.909,.73],[1.958,.65],[2.026,.57],[2.086,.454],[2.113,.36],[2.167,.331],[2.223,.335],[2.254,.375],[2.295,.598],[2.325,.732],[2.353,.815],[2.367,.942],[2.351,.99]],s*.534,.009,.003,
      (x,y,z)=>Math.abs(z)<.534?flank(2.31,.72,z):flank(x,y,z))
    plate(tail,carbon,[[1.836,.299],[1.949,.70],[2.018,.754],[2.039,.745],[1.969,.336]],s*.132,.023,.003)
    floorEdge(w,s,[[-1.174,.126,.438,.074],[-1.084,.105,.664,.045],[-.983,.094,.844,.017],
      [-.624,.084,.862,.029],[.068,.079,.845,.022],[.954,.082,.821,.018],[1.235,.103,.714,.042],[1.331,.123,.454,.047]])
    for(const z of [.111,.348,.473])plate('floor',carbon,[[1.313,.061],[2.067,.161],[2.062,.317],[1.404,.099]],s*z,.009)
    plate(board,carbon,[[-1.075,.102],[-1.064,.403],[-1.009,.433],[-.984,.432],[-.945,.417],[-.921,.112]],.816*s,.011,.003)
    plate(board,paint,[[-1.041,.423],[-.763,.416],[-.742,.363],[-.997,.365]],.815*s,.008,.002,(x,y,z)=>flank(x,y+.45,z))
    for(let j=0;j<3;j++){
      const y=.103+j*.073
      const pts=[[-1.019,y],[-1.016,y+.077],[-.735+j*.013,y+.096],[-.397-j*.083,y+.062],[-.747,y+.015]]
      plate(board,carbon,pts,.805*s,.011,.004)
      tube(board,edge,.0045,pts.slice(1,4).map(([a,b])=>[a,b,.816*s]))
    }
    // Track car's horizontal letterbox intake, continuous rounded lip,
    // narrower shoulder and strongly descending sidepod. The lower undercut
    // grows behind the mouth and closes into the coke bottle toward the axle.
    const vents=Array.from({length:6},(_,i)=>[-.20+.088*i,-.118+.088*i,.20,.72-.027*i,.016,.015-i*.0009,pearl])
    vents.push([.636,.803,.29,.80,.104,0,black])
    sidepod(w,s,[
      [-.692,.334,.647,.624,.487,.015,0,.010],
      [-.675,.314,.683,.633,.443,.025,0,.008],
      [-.593,.286,.703,.646,.427,.094,.008,.016],
      [-.422,.239,.721,.649,.346,.172,.018,.012],
      [-.213,.223,.740,.648,.272,.189,.025,.004],
      [.097,.207,.738,.623,.213,.168,.029,0],
      [.415,.190,.704,.577,.158,.131,.027,0],
      [.693,.163,.666,.531,.146,.116,.024,0],
      [.905,.141,.602,.487,.158,.096,.021,0],
      [1.045,.127,.496,.437,.228,.092,.019,0],
      [1.171,.111,.352,.401,.318,.076,.012,0],
      [1.288,.097,.213,.387,.355,.058,.008,0]
    ],pearl,vents)

    tube(pod,carbon,.0035,[[-.711,.624,s*.335],[-.699,.624,s*.445],[-.684,.624,s*.586],[-.671,.621,s*.644]])
    for(const [x,y,z] of [[-.471,.635,.71],[-.371,.631,.735],[-.272,.623,.739],[-.167,.614,.741],[-.052,.603,.739]]){
      shaft(pod,metal,[x,y,(z-.016)*s],[x,y,(z+.0007)*s],.003,12)
    }
    tube(side(s,'mirrors'),carbon,.008,[[-.668,.744,s*.718],[-.589,.68,s*.69],[-.462,.559,s*.675]])
    tube(tail,carbon,.009,[[1.929,.658,.13*s],[1.958,.724,s*.098],[2.02,.762,.013*s]])
  }
  loft(tail,carbon,[[1.936,.688,.724,.019],[2.017,.707,.757,.024],[2.138,.754,.805,.018],[2.244,.818,.838,.009]])
  for(const s of [-1,1]){
    const ep=side(s,'rear-plates')
    tube(ep,carbon,.0035,[[1.889,.984,s*.535],[1.928,.99,s*.535],[2.351,.99,s*.535]])
    for(const [a,b] of [[2.122,.805],[2.215,.844],[2.262,.915]])shaft(ep,metal,[a,b,s*.542],[a,b,s*.55],.005,10)
    shaft(ep,carbon,[2.119,.791,s*.519],[2.119,.791,s*.546],.015,22)
  }
  shaft('exhaust',metal,[1.338,.412,0],[2.062,.43,0],.073,44,.062,true)
  shaft('exhaust',black,[1.716,.419,0],[2.064,.43,0],.057,44,.058,true)
  box('rain-light',black,[2.062,.26,0],[.061,.137,.067])
  for(let j=0;j<6;j++)box('rain-light',red,[2.094,.211+j*.019,0],[.008,.011,.056])
}
