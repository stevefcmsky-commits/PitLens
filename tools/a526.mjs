import {fairing} from './halo.mjs'
import {cowl,sidepod,floorEdge,footplate} from './panels.mjs'
import {cockpit} from './fabrication.mjs'
import {sourceAxle} from '../src/front-axle.ts'

// A526 - independent visual reconstruction, Melbourne March 2026 race-weekend specification.
// Photo-derived sections, not factory measurements. The bridged nose, split
// low-camber front elements and inlet lip are modeled separately.
export function a526(w){
  const {mesh,loft,box,plate,tube,shaft,rod,foil,wheel,material,side,paint,carbon,edge,metal,black,top,flank,interpolate}=w
  const rose=material('bwt_paint',0xfc6fae),azure=material('alpine_paint',0x0075c6)
  const noseRose=material('a526_nose_rose_paint',0xfc6fae)
  const fw='front-wing',act='front-wing_F',rw='rear-wing',tub='chassis'
  const nosePaint=material('a526_nose_paint',0xffffff).setBaseColorTexture(paint.getBaseColorTexture())
  const noseFlank=material('a526_nose_flank',0xffffff,'alp-nose-flank')
  const wingPaint=material('a526_wing_paint',0xffffff).setBaseColorTexture(paint.getBaseColorTexture())
  const mainplanePaint=material('a526_mainplane_paint',0xffffff).setBaseColorTexture(paint.getBaseColorTexture())
  // Melbourne front and oblique photographs show a distinct rounded blue
  // tip floating above the fixed mainplane on two short carbon stanchions.
  // Preserve the original inboard pickup frame further aft.
  const crownBand=b=>b>=7&&b<=18
  const shoulderBand=b=>b===6||b===19
  const flankBand=b=>b<=5||b>=20&&b<=31||b>=42
  const noseFinish=face=>{
    if(!face)return nosePaint
    const {band}=face
    if(crownBand(band))return (face.x0< -2.727?carbon:nosePaint)
    if(flankBand(band))return noseFlank
    if(shoulderBand(band))return azure
    return carbon
  }
  loft('nose',nosePaint,[
    [-2.750,.194,.207,.003,0,.84],
    [-2.738,.179,.223,.036,0,.78],
    [-2.716,.165,.242,.059,0,.66],
    [-2.686,.162,.255,.074,0,.57],
    [-2.625,.170,.273,.087,0,.51],
    [-2.565,.184,.290,.097,0,.49],
    [-2.47,.211,.321,.106,0,.49],
    [-2.30,.254,.375,.112,0,.49],
    [-2.11,.305,.441,.119,0,.51],
    [-1.985,.335,.482,.127,0,.52],
    [-1.673,.391,.592,.141,0,.58],
    [-1.482,.415,.628,.142],
    [-1.268,.418,.649,.159],[-1.018,.427,.653,.191]
  ],1,(x,y,z,up,wall,face)=>face&&flankBand(face.band)?[z>0?(x+2.8)/1.9:(-.9-x)/1.9,(z>0?0:.5)+(.74-y)/1.48]:top(up?x:-2.77,y,z),noseFinish)
  // Two narrow, swept support webs, integrated into the removable nose.
  // The central passage remains visible between the webs.
  for(const hand of [-1,1]){
    loft('nose',carbon,[[-2.675,.086,.193,.008,.044,.72],[-2.656,.084,.205,.015,.045,.61],
      [-2.62,.083,.212,.016,.048,.58],[-2.568,.091,.224,.015,.050,.61],
      [-2.545,.103,.230,.007,.049,.74]],hand)
    for(const [x,y] of [[-2.652,.190],[-2.577,.207]])shaft('nose',metal,[x,y,hand*.061],[x,y,hand*.065],.0042,12)
  }
  // Tiny camera reference stays and joint fasteners.
  // Keel carries the lower rocker and shields the steering links.
  loft(tub,paint,[[-1.85,.424,.472,.07],[-1.55,.268,.567,.118],[-1.266,.243,.591,.151],[-.988,.241,.58,.185],[-.802,.21,.591,.226]],1,(x,y,z)=>flank(x,y*.78,z))
  loft(tub,paint,[[-1.018,.427,.653,.191],[-.874,.385,.655,.221],[-.823,.353,.67,.242],[-.792,.302,.658,.256],
    [-.785,.22,.415,.256],[-.711,.128,.30,.257],[-.412,.074,.256,.266],[.08,.073,.293,.279],[.782,.089,.239,.23],[1.19,.139,.236,.179]],1,flank,
    face=>face&&face.x0<-.759&&face.band>=7&&face.band<=18?noseRose:paint)
  // Keep the forward seat surround and structural lower core within the
  // cowl; a second full-width upper barrel caused intersecting glossy panels.
  loft(tub,paint,[[-.199,.221,.722,.200],[-.124,.184,.748,.238],[.009,.176,.701,.222],
    [.12,.157,.510,.148],[.366,.143,.390,.109],[.877,.129,.325,.078],
    [1.277,.165,.290,.061],[1.817,.311,.350,.030]],1,(x,y,z)=>flank(x,Math.max(.675,y),z))
  // Rounded intake and splayed splitters seen between the camera and Halo.
  const port=Array.from({length:41},(_,i)=>{
    const t=Math.PI*2*i/40,sy=Math.sin(t),cz=Math.cos(t)
    return [.006,.922+.076*Math.sign(sy)*Math.abs(sy)**.82,.120*Math.sign(cz)*Math.abs(cz)**.84]
  })
  tube(tub,material('intake_blue',0x0c5ca5),.007,port.slice(0,-1),true,64)
  mesh(tub,black,[[1,0],[.98,.025],[.84,.119],[.001,.121]].map(([a,b])=>
    port.map(([,h,z])=>[.005+b,.921+(h-.921)*a,z*a])))
  for(const hand of [-1,1])shaft(tub,carbon,[.016,.84,.069*hand],[.015,.997,.036*hand],.006)
  loft(tub,paint,[[.009,.834,1.006,.13,0,.59],[.07,.786,1.011,.133,0,.63],[.143,.709,1.006,.135,0,.7],[.245,.669,.975,.123,0,.85]])
  box('cameras',carbon,[.097,1.025,0],[.084,.051,.052])
  box('cameras',black,[.073,1.076,0],[.093,.05,.196],.016)
  box('cameras',rose,[.073,1.103,0],[.036,.003,.078])
  cowl(w,[
    [.048,.500,.249,.746,.137,.871,.113,1.004,1.005],
    [.123,.476,.271,.755,.148,.873,.119,1.01,1.011],
    [.298,.429,.281,.744,.159,.856,.128,.981,.992],
    [.491,.392,.262,.715,.165,.811,.120,.934,.965],
    [.714,.342,.236,.670,.149,.757,.105,.865,.927],
    [.954,.295,.207,.607,.132,.688,.086,.778,.896],
    [1.183,.276,.174,.541,.106,.606,.072,.679,.856],
    [1.385,.278,.148,.492,.089,.552,.064,.616,.823],
    [1.461,.295,.145,.493,.092,.55,.063,.606,.808],
    [1.483,.295,.143,.485,.091,.54,.061,.602,.767],
    [1.501,.296,.142,.481,.09,.536,.061,.596,.622],
    [1.674,.302,.126,.459,.087,.505,.054,.564,.565],
    [1.872,.336,.097,.412,.071,.451,.048,.514,.515]
  ],(x,y,z)=>flank(x-2.99,Math.max(.55,y)+.26,z))
  cockpit(w,[-.497,.307],[-.684,.617],0x171b21,0x253551,0xf54035,'alp')
  // A526. Pink blade merging into a swept triangular crown. The blue
  // section meets the cockpit fillet partway down the rear arms.
  fairing(w,rose,[
    [-.694,.85,0,.104,.036,rose,0,.036],
    [-.688,.85,.024,.1,.036,rose,.035,.028],
    [-.671,.851,.056,.089,.035,rose,.092,.02],
    [-.646,.852,.094,.075,.034,rose,.18,.011],
    [-.614,.852,.155,.066,.034,rose,.328,.004],
    [-.578,.852,.199,.054,.033,rose,.56],
    [-.536,.849,.234,.043,.031,rose,.798],
    [-.488,.845,.26,.036,.03,rose,1.082],
    [-.421,.838,.279,.03,.029,rose,1.382],
    [-.347,.829,.285,.028,.028],
    [-.264,.816,.285,.027,.028],
    [-.194,.802,.283,.027,.029],
    [-.163,.795,.281,.028,.03,azure],
    [-.127,.786,.278,.029,.032,azure],
    [-.083,.769,.271,.028,.034,azure],
    [-.048,.747,.262,.025,.031,azure],
    [-.032,.723,.254,.017,.023,azure]
  ],[
    [.817,-.815,-.607,.078,rose,.011],[.802,-.838,-.66,.043,rose,.012],
    [.782,-.871,-.719,.022,rose,.01],[.752,-.908,-.776,.015,rose,.01],
    [.702,-.966,-.822,.015],[.688,-.999,-.828,.017],
    [.673,-1.016,-.831,.022],[.661,-1.024,-.835,.028],
    [.645,-1.025,-.844,.028]
  ],{team:'alp',patches:[[5,7],[8,12]],u:x=>x<-.465?Math.max(2.283,2.329+1.32*(x+.535)):Math.min(2.277,2.179+1.09*(x+.30)),height:1.18})
  // The pink Halo foot region is painted directly on the continuous tub.
  const span=rows=>[...rows.slice(1).reverse().map(([z,...a])=>[-z,...a]),...rows]
  // Melbourne low-camber wing: the continuous fixed element has a dipped
  // middle and raised shoulders, with closely nested, separated flap pairs.
  // Carbon leading edges are modeled as part of the foil, not pasted on.
  foil(fw,mainplanePaint,span([[0,-2.815,.080,.283,.020,.0065],
    [.13,-2.802,.075,.265,.023,.0065],[.32,-2.775,.067,.253,.026,.007],
    [.53,-2.730,.078,.245,.030,.007],[.69,-2.683,.112,.237,.026,.007],
    [.81,-2.642,.139,.224,.019,.006],[.89,-2.605,.151,.201,.013,.005]]),
    (x,y,z)=>top(-.53+x+2.661-.19*z*z,y,z),
    face=>face&&(face.band<=4||face.band>=18)?carbon:mainplanePaint)
  const flapMap=(x,y,z)=>top(1.12+(x+2.49)*1.28-.16*z*z,y,z*.87)
  const flapFinish=face=>face&&(face.band<=5||face.band>=17)?carbon:wingPaint
  const pair=rows=>{
    foil(act,wingPaint,rows,flapMap,flapFinish)
    foil(act,wingPaint,rows.map(([z,...r])=>[-z,...r]).reverse(),flapMap,flapFinish)
  }
  pair([[.112,-2.645,.117,.173,.040,.0065],[.26,-2.619,.103,.174,.041,.0065],
    [.44,-2.580,.105,.169,.043,.0065],[.625,-2.539,.133,.161,.038,.006],
    [.77,-2.499,.160,.151,.034,.0055],[.863,-2.457,.176,.139,.025,.005]])
  pair([[.114,-2.482,.176,.153,.035,.006],[.26,-2.454,.161,.155,.036,.006],
    [.45,-2.418,.163,.150,.037,.0055],[.63,-2.378,.186,.139,.035,.0055],
    [.78,-2.337,.207,.122,.031,.005],[.863,-2.314,.218,.110,.024,.0045]])
  shaft('nose',carbon,[-1.295,.65,0],[-1.295,.77,0],.008,16,.003)
  shaft('nose',metal,[-1.358,.772,0],[-1.293,.77,0],.003)
  foil(rw,carbon,[[-.537,1.858,.757,.277,.059,.019],[-.438,1.874,.701,.309,.091,.022],[0,1.939,.663,.286,.096,.025],[.438,1.874,.701,.309,.091,.022],[.537,1.858,.757,.277,.059,.019]])
  foil('rear-wing_F',paint,[[-.527,2.082,.810,.214,.078,.010],[-.389,2.09,.781,.231,.125,.012],[0,2.131,.758,.226,.15,.012],[.389,2.09,.781,.231,.125,.012],[.527,2.082,.810,.214,.078,.010]],(x,y,z,up,wall,face)=>face&&face.band>20?top(1.68+(.833-y)*.64,y,z):top(2.236+(.836-y)*1.32,y,-z))
  for(const sign of [-1,1])plate(rw,carbon,[[1.907,.413],[1.930,.510],[1.859,.693],[1.944,.715],[1.972,.686],[1.971,.435]],sign*.068,.012,.002)
  plate('floor',carbon,[[-1.217,.179],[-1.119,.085],[-.782,.066],[1.31,.05],[2.128,.251],[2.128,.323],[1.344,.12],[.828,.094],[-.742,.116]],0,.816)
  box('floor',edge,[.137,.046,0],[2.524,.014,.287])
  for(const s of [-1,1]){
    const pod=side(s,'sidepods'),front=side(s,'front-suspension'),rear=side(s,'rear-suspension'),board=side(s,'boards')
    wheel('front',s,-1.684,9,.139)
    wheel('rear',s,1.684,9,.139)
    loft(tub,paint,[[-.884,.37,.64,.028,.12],[-.761,.159,.67,.066,.216],[-.483,.099,.677,.083,.234],[-.271,.076,.709,.087,.251],[-.208,.084,.728,.084,.251],[-.157,.087,.777,.079,.247],[-.112,.09,.798,.078,.245],[-.041,.096,.792,.077,.236],[.064,.098,.76,.069,.221],[.177,.128,.725,.051,.187]],s)
    const mir=side(s,'mirrors')
    tube(mir,black,.011,[[-.636,.642,.237*s],[-.585,.68,.519*s],[-.582,.71,.651*s]])
    tube(mir,carbon,.008,[[-.332,.552,.581*s],[-.462,.614,.658*s],[-.586,.707,.71*s]])
    box(mir,carbon,[-.562,.719,.64*s],[.099,.052,.193],.021)
    tube(mir,black,.005,[[-.596,.698,.55*s],[-.572,.693,.655*s],[-.536,.699,.741*s]])
    for(const d of [-1,1])box(mir,metal,[-.613,.719,.64*s+d*.063],[.004,.014,.018])
    box(mir,metal,[-.512,.719,.64*s],[.004,.038,.151])
    tube(front,carbon,.006,[[-1.798,.483,s*.13],[-1.727,.499,s*.382],[-1.691,.488,s*.631]])
    for(const a of [-1.534,-1.399,-1.215])shaft('nose',metal,[a,.535,.072*s],[a,.537,s*(.119+.085*(a+1.534))],.003,8)
    // Front pullrod descends to the low rocker under the steering rack.
    for(const [x,h,z,b,t] of [[-1.779,.518,.053,-1.709,.502],[-1.084,.511,.112,-1.652,.513],[-1.866,.43,.047,-1.744,.22],[-1.183,.30,.10,-1.653,.218],[...sourceAxle.alp.rack.map(v=>v/1000),-1.771,.369],[...sourceAxle.alp.rod.map(v=>v/1000),-1.677,.529]])
      rod(front,[x,h,s*z],[b,t,s*.696],.027,.008,.04,true)
    for(const [x,h,b,t] of [[1.161,.527,1.632,.496],[1.772,.541,1.695,.501],[1.252,.195,1.651,.208],[1.808,.252,1.705,.225],[1.47,.592,1.629,.249],[1.899,.312,1.785,.276]])
      rod(rear,[x,h,.116*s],[b,t,.624*s],.032,.012)
    shaft(rear,metal,[1.684,.352,.088*s],[1.684,.356,.644*s],.021)
    // Two curved underwing outwash vanes are visible in 2026 shakedown
    // close-ups. They are thin below the mainplane, not false tall fins.
    for(const [z,x,y] of [[.34,-2.743,.073],[.63,-2.686,.101]]){
      mesh(fw,carbon,interpolate([[x+.052,y-.001,z],[x+.100,y-.014,z+.007],
        [x+.169,y-.037,z+.039],[x+.228,y-.005,z+.065]],6).map(([a,b,c])=>
          [[a,b+.008,s*c],[a,b,s*(c+.004)],[a,b-.007,s*c],[a,b,s*(c-.004)],[a,b+.008,s*c]]),undefined,s<0)
    }
    const fp=side(s,'front-plates')
    // Cambered endplate: loft individual cross-sections, preserving a
    // continuous thin laminate and the outward pink face. There is no
    // loose rectangular overlay or disconnected graphic.
    const ep=interpolate([[-2.648,.123,.126,.862],[-2.632,.089,.188,.870],
      [-2.600,.082,.239,.878],[-2.551,.077,.270,.883],[-2.495,.071,.278,.883],
      [-2.430,.070,.265,.881],[-2.355,.066,.237,.876],[-2.295,.067,.215,.872],
      [-2.229,.073,.166,.865],[-2.180,.092,.111,.859],[-2.168,.099,.103,.858]],7)
    const shell=ep.map(([x,low,high,z])=>Array.from({length:37},(_,i)=>{
      const a=i*Math.PI*2/36,u=(1-Math.cos(a))/2
      return [x,low+(high-low)*u,s*(z+.016*u*u+.0045*Math.sin(a))]
    }))
    mesh(fp,paint,shell,flank,s<0,face=>face&&face.band>=3&&face.band<=17?paint:carbon)
    const crown=ep.map(([x,low,high,z])=>[x,high,s*(z+.016)])
    tube(fp,carbon,.0032,crown)
    footplate(w,s,[[.813,-2.644,.105,.359,.008],[.851,-2.628,.111,.378,.009],
      [.89,-2.599,.123,.364,.010],[.937,-2.557,.142,.300,.008]])
    // Small top lip extending outward beside the wheel, with no vertical slab.
    foil(fp,carbon,[[.891*s,-2.551,.238,.130,.009,.004],[.935*s,-2.524,.244,.133,.009,.0035]])
    for(const [x,y] of [[-2.522,.211],[-2.387,.187],[-2.265,.137]])
      shaft(fp,metal,[x,y,.884*s],[x,y,.888*s],.0025,9)
    // Compact flap gap stays follow the actual close-set moving elements.
    for(const [z,x,y] of [[.245,-2.558,.126],[.485,-2.516,.139],[.705,-2.476,.168],[.8,-2.447,.186]]){
      plate(act,carbon,[[x,y],[x+.008,y],[x+.112,y+.043],[x+.102,y+.043]],s*z,.0025,.0008)
      shaft(act,metal,[x+.095,y+.036,s*z],[x+.095,y+.036,s*(z+.007)],.0035,12)
    }
    // No 2025-style over-tyre brow: on the 2026 Melbourne car the exposed
    // shoulder is uninterrupted. A compact upright duct remains inboard.
    loft(front,carbon,[[-1.770,.278,.407,.019,.603,.71],[-1.710,.250,.435,.032,.609,.65],
      [-1.645,.259,.414,.024,.608,.71]],s)
    // Compact machined wheel-end upright and its suspension mounting collars.
    loft(front,carbon,[[-1.747,.253,.502,.032,.651,.64],[-1.684,.203,.547,.055,.649,.62],[-1.624,.237,.512,.035,.651,.68]],s)
    for(const [x,y,z] of [[-1.709,.502,.647],[-1.652,.513,.647],[-1.744,.22,.647],[-1.653,.218,.647],[-1.771,.369,.643]]){
      shaft(front,metal,[x,y,s*z],[x,y,s*(z+.025)],.0115,16,.010)
      shaft(front,black,[x,y,s*(z+.025)],[x,y,s*(z+.031)],.005,12)
    }
    const rp=side(s,'rear-plates')
    // The rear endplate's painted upper face and curved lower spar leave
    // the suspension, exhaust and diffuser exposed in the same way as the
    // Melbourne rear photographs.
    plate(rp,paint,[[1.826,.893],[1.821,.811],[1.849,.747],[2.093,.728],
      [2.215,.750],[2.337,.785],[2.340,.867],[2.304,.906]],s*.544,.010,.002,
      (x,y,z)=>Math.abs(z)<.544?flank(2.317,y,z):flank(x,y,z))
    const spar=interpolate([[1.864,.765,.542,.048],[1.891,.681,.520,.046],
      [1.945,.584,.472,.041],[1.993,.482,.414,.038],[2.011,.399,.383,.030]],7)
    mesh(rp,carbon,spar.map(([x,y,z,half])=>Array.from({length:21},(_,i)=>{
      const a=i*Math.PI/10
      return [x+.008*Math.sin(a),y+.007*Math.sin(a),s*(z+half*.64*Math.cos(a))]
    })),undefined,s<0)
    floorEdge(w,s,[[-1.203,.138,.435,.035],[-1.104,.113,.639,.041],[-1.017,.101,.844,.023],
      [-.379,.082,.84,.013],[.023,.077,.827,.031],[.757,.073,.862,.021],[1.077,.08,.821,.028],[1.331,.114,.463,.042]])
    for(const z of [.094,.317,.452])plate('floor',carbon,[[1.354,.062],[2.121,.114],[2.119,.276],[1.361,.098]],s*z,.008)
    plate(board,carbon,[[-1.094,.106],[-1.085,.254],[-1.048,.34],[-.93,.373],[-.815,.35],[-.744,.294],[-.695,.19],[-.661,.101]],.812*s,.009,.004)
    for(let j=0;j<3;j++){
      const y=.113+j*.061
      plate(board,carbon,[[-1.029,y],[-.983,y+.027],[-.89,y+.029],[-.62,y-.012],[-.561,y-.032],[-.78,y-.017]],(.8-.022*j)*s,.009,.003)
    }
    const vents=[[-.22,.80,.17,.56,.068,0,black]]
    for(let i=0;i<6;i++)vents.push([-.14+i*.07,-.085+i*.07,.21,.60,.045,.008,carbon])
    // The inlet is a shallow forward slot above a growing lower belly:
    // no giant black oval, no open body gap. The downswept back tapers
    // smoothly to the rear suspension and retains the waterslide channel.
    sidepod(w,s,[[-.674,.245,.632,.611,.492,.055,.006,.061],[-.622,.244,.690,.624,.397,.085,.007,.049],
      [-.545,.233,.729,.626,.305,.130,.014,.045],[-.438,.222,.759,.622,.254,.189,.024,.035],
      [-.242,.210,.779,.609,.200,.215,.052,.018],[-.022,.191,.790,.594,.171,.195,.070,.010],
      [.157,.180,.787,.583,.153,.161,.083,0],[.447,.168,.766,.555,.144,.138,.078,0],
      [.684,.156,.708,.511,.137,.106,.066,0],[.906,.142,.609,.448,.134,.090,.052,0],
      [1.045,.133,.506,.397,.145,.074,.032,0],[1.173,.125,.397,.347,.192,.059,.015,0],
      [1.328,.101,.239,.296,.255,.038,.005,0]],azure,vents)
    // Narrow mirror stays, a second lip and the fasteners above the duct.
    tube(pod,carbon,.0028,[[-.711,.602,.276*s],[-.693,.610,.402*s],[-.657,.613,.538*s],[-.617,.614,.628*s]])
    for(const z of [.35,.42,.506,.59])shaft(pod,metal,[-.514,.604,z*s],[-.514,.610,z*s],.0025,10)
    tube(mir,black,.009,[[-.532,.697,s*.731],[-.502,.667,s*.724],[-.404,.542,s*.662]])
    tube(rw,carbon,.009,[[1.923,.619,0],[1.942,.699,.044*s],[2.012,.743,.065*s]])
  }
  loft(rw,black,[[1.914,.679,.718,.023],[1.982,.703,.748,.021],[2.066,.743,.786,.017],[2.145,.755,.782,.012]])
  for(const s of [-1,1]){
    const ep=side(s,'rear-plates')
    tube(ep,carbon,.005,[[1.826,.811,s*.547],[1.824,.873,s*.547],[1.842,.901,s*.547],[2.298,.91,s*.547],[2.341,.867,s*.547]])
    shaft(ep,metal,[2.13,.821,s*.526],[2.13,.821,s*.557],.009,18)
    for(const a of [2.19,2.25,2.31])shaft(ep,metal,[a,.879,s*.546],[a,.879,s*.557],.003,10)
    tube(tub,azure,.009,[[-.879,.632,s*.181],[-.81,.668,s*.203],[-.701,.667,s*.22],[-.448,.681,s*.23],[-.225,.726,s*.248],[-.081,.746,s*.245]])
  }
  shaft('exhaust',edge,[1.289,.407,0],[2.089,.451,0],.076,48,.061,true)
  shaft('exhaust',black,[1.923,.442,0],[2.09,.451,0],.06,48,.057,true)
  shaft('exhaust',black,[1.934,.442,0],[1.941,.442,0],.055,48)
  box('rain-light',carbon,[2.085,.244,0],[.058,.120,.096],.013)
  shaft('rain-light',black,[2.104,.244,0],[2.119,.244,0],.040,32)
  const rain=material('red_lens',0xea1523)
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,y=.244+.030*Math.sin(a),z=.030*Math.cos(a)
    shaft('rain-light',rain,[2.117,y,z],[2.124,y,z],.0046,10)
  }
}
