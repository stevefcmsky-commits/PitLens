import {fairing} from './halo.mjs'
import {cowl,sidepod,floorEdge,footplate} from './panels.mjs'
import {cockpit} from './fabrication.mjs'
import {sourceAxle} from '../src/front-axle.ts'

// A526. Profiles digitised separately, with the outboard inlet ledge,
// low inboard pullrod and spine drawn in the front/rear axle frame.
export function a526(w){
  const {mesh,loft,box,plate,tube,shaft,rod,foil,wheel,material,side,paint,carbon,edge,metal,black,top,flank}=w
  const rose=material('bwt_paint',0xfc6fae),azure=material('alpine_paint',0x0075c6)
  const noseRose=material('a526_nose_rose_paint',0xfc6fae)
  const fw='front-wing',act='front-wing_F',rw='rear-wing',tub='chassis'
  const nosePaint=material('a526_nose_paint',0xffffff).setBaseColorTexture(paint.getBaseColorTexture())
  const noseFlank=material('a526_nose_flank',0xffffff,'alp-nose-flank')
  const wingPaint=material('a526_wing_paint',0xffffff).setBaseColorTexture(paint.getBaseColorTexture())
  const mainplanePaint=material('a526_mainplane_paint',0xffffff).setBaseColorTexture(paint.getBaseColorTexture())
  // The photo silhouette is a loaded, rounded wedge rather than a flat
  // plank on two posts. The lower laminate is part of its skin and closes
  // into the fixed central wing. Stations are independent visual estimates.
  const crownBand=b=>b>=7&&b<=18
  const shoulderBand=b=>b===6||b===19
  const flankBand=b=>b<=5||b>=20&&b<=31||b>=42
  const noseFinish=face=>{
    if(!face)return nosePaint
    const {band}=face
    if(crownBand(band))return nosePaint
    if(flankBand(band))return noseFlank
    if(shoulderBand(band))return azure
    return carbon
  }
  loft('nose',nosePaint,[
    [-2.756,.147,.180,.006,0,.82],
    [-2.742,.120,.210,.041,0,.71],
    [-2.711,.102,.231,.071,0,.56],
    [-2.661,.088,.249,.091,0,.50],
    [-2.584,.105,.282,.106,0,.47],
    [-2.47,.165,.322,.112,0,.46],
    [-2.30,.222,.375,.117,0,.47],
    [-2.11,.285,.441,.122,0,.49],
    [-1.985,.335,.482,.127,0,.52],
    [-1.673,.391,.592,.141,0,.58],
    [-1.482,.415,.628,.142],
    [-1.268,.418,.649,.159],[-1.018,.427,.653,.191]
  ],1,(x,y,z,up,wall,face)=>face&&flankBand(face.band)?[z>0?(x+2.8)/1.9:(-.9-x)/1.9,(z>0?0:.5)+(.74-y)/1.48]:top(up?x:-2.77,y,z),noseFinish)
  // Tiny camera reference stays and joint fasteners are real components, not
  // extra bits of colour floating at the front of a flat strip.
  // Keel carries the lower rocker and shields the steering links.
  loft(tub,paint,[[-1.85,.424,.472,.07],[-1.55,.268,.567,.118],[-1.266,.243,.591,.151],[-.988,.241,.58,.185],[-.802,.21,.591,.226]],1,(x,y,z)=>flank(x,y*.78,z))
  loft(tub,paint,[[-1.018,.427,.653,.191],[-.874,.385,.655,.221],[-.823,.353,.67,.242],[-.792,.302,.658,.256],
    [-.785,.22,.415,.256],[-.711,.128,.30,.257],[-.412,.074,.256,.266],[.08,.073,.293,.279],[.782,.089,.239,.23],[1.19,.139,.236,.179]],1,flank,
    face=>face&&face.x0<-.759&&face.band>=7&&face.band<=18?noseRose:paint)
  loft(tub,paint,[[-.199,.221,.722,.201],[-.124,.184,.768,.258],[.035,.159,.767,.295],[.19,.147,.698,.242],[.366,.143,.549,.207],
    [.877,.129,.442,.167],[1.277,.165,.407,.115],[1.817,.311,.431,.094]],1,(x,y,z)=>flank(x,Math.max(.675,y),z))
  // Rounded intake and splayed splitters seen between the camera and Halo.
  const port=[[.005,.847,-.094],[.004,.877,-.12],[.004,.945,-.12],[.004,.986,-.093],[.004,.997,0],
    [.004,.986,.093],[.004,.945,.12],[.004,.877,.12],[.005,.847,.094],[.005,.843,0]]
  tube(tub,material('intake_blue',0x0b2670),.012,port,true,64)
  mesh(tub,black,[[1,0],[.98,.025],[.84,.119],[.001,.121]].map(([a,b])=>
    [...port,port[0]].map(([,h,z])=>[.005+b,.921+(h-.921)*a,z*a])))
  for(const hand of [-1,1])shaft(tub,carbon,[.016,.84,.069*hand],[.015,.997,.036*hand],.006)
  loft(tub,paint,[[.009,.834,1.006,.13,0,.59],[.07,.786,1.011,.133,0,.63],[.143,.709,1.006,.135,0,.7],[.245,.669,.975,.123,0,.85]])
  box('cameras',carbon,[.097,1.025,0],[.084,.051,.052])
  box('cameras',black,[.073,1.076,0],[.093,.05,.196],.016)
  box('cameras',rose,[.073,1.103,0],[.036,.003,.078])
  cowl(w,[
    [.048,.556,.255,.751,.133,.873,.106,1.004,1.005],
    [.123,.53,.275,.762,.138,.872,.119,1.01,1.011],
    [.298,.472,.27,.746,.165,.858,.134,.985,.992],
    [.491,.436,.25,.729,.178,.829,.127,.937,.965],
    [.714,.367,.237,.696,.162,.772,.112,.868,.927],
    [.954,.314,.213,.633,.142,.703,.091,.782,.896],
    [1.183,.293,.184,.556,.117,.615,.077,.687,.856],
    [1.385,.294,.155,.501,.095,.56,.068,.623,.823],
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
  // Independent full-span fixed element and two separated left/right flap
  // profiles. No movable skin runs through the nose or across the central gap.
  foil(fw,mainplanePaint,span([[0,-2.810,.071,.325,.036,.008],
    [.13,-2.797,.075,.285,.040,.009],[.35,-2.770,.091,.278,.041,.009],
    [.57,-2.724,.102,.261,.044,.008],[.74,-2.672,.110,.246,.047,.008],
    [.851,-2.631,.132,.235,.038,.008],[.899,-2.598,.171,.214,.027,.007]]),
    (x,y,z)=>top(-.53+x+2.661-.19*z*z,y,z),
    face=>face&&(face.band<=4||face.band>=37||face.band>=18&&face.band<=24)?carbon:mainplanePaint)
  const flapMap=(x,y,z)=>top(1.12+(x+2.49)*1.28-.21*z*z,y,z*.87)
  const flapFinish=face=>face&&(face.band<=3||face.band>=38||face.band>=18&&face.band<=23)?carbon:wingPaint
  const pair=rows=>{
    foil(act,wingPaint,rows,flapMap,flapFinish)
    foil(act,wingPaint,rows.map(([z,...r])=>[-z,...r]).reverse(),flapMap,flapFinish)
  }
  pair([[.116,-2.605,.132,.174,.079,.009],[.26,-2.585,.126,.170,.100,.008],
    [.44,-2.555,.130,.169,.100,.008],[.625,-2.516,.143,.165,.089,.008],
    [.77,-2.473,.165,.154,.080,.007],[.857,-2.433,.189,.142,.069,.007]])
  pair([[.123,-2.411,.214,.160,.071,.007],[.26,-2.395,.219,.160,.079,.007],
    [.45,-2.369,.223,.153,.076,.007],[.63,-2.331,.233,.143,.072,.006],
    [.78,-2.295,.247,.129,.055,.006],[.857,-2.275,.274,.102,.034,.005]])
  shaft('nose',carbon,[-1.295,.65,0],[-1.295,.77,0],.008,16,.003)
  shaft('nose',metal,[-1.358,.772,0],[-1.293,.77,0],.003)
  foil(rw,carbon,[[-.537,1.858,.757,.277,.059,.019],[-.438,1.874,.701,.309,.091,.022],[0,1.939,.663,.286,.096,.025],[.438,1.874,.701,.309,.091,.022],[.537,1.858,.757,.277,.059,.019]])
  foil('rear-wing_F',paint,[[-.527,2.082,.810,.214,.078,.010],[-.389,2.09,.781,.231,.125,.012],[0,2.131,.758,.226,.15,.012],[.389,2.09,.781,.231,.125,.012],[.527,2.082,.810,.214,.078,.010]],(x,y,z,up,wall,face)=>face&&face.band>20?top(1.68+(.833-y)*.64,y,z):top(2.236+(.836-y)*1.32,y,-z))
  plate(rw,carbon,[[1.872,.309],[1.925,.504],[1.831,.701],[1.988,.718],[2.011,.674],[1.991,.341]],0,.046)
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
    // Mainplane and nose now share the centre through the continuous nose
    // lower skin; only small laminate fences remain under the fixed plane.
    for(const [z,x,y] of [[.32,-2.722,.096],[.62,-2.672,.105]])
      plate(fw,carbon,[[x+.04,y-.003],[x+.08,y-.024],[x+.19,y-.017],[x+.23,y+.012]],s*z,.004,.001)
    const fp=side(s,'front-plates')
    const ep=[[-2.635,.131],[-2.637,.211],[-2.612,.28],[-2.555,.316],[-2.478,.332],
      [-2.421,.326],[-2.354,.295],[-2.297,.246],[-2.218,.216],[-2.156,.177],
      [-2.131,.117],[-2.163,.096],[-2.316,.092],[-2.49,.105]]
    // Continuous black laminate edging with a shallow external painted layer.
    plate(fp,carbon,ep,.881*s,.010,.002)
    plate(fp,paint,ep.map(([x,y])=>[-2.40+(x+2.40)*.96,.19+(y-.19)*.96]),.887*s,.002,.0008)
    tube(fp,carbon,.004,ep.map(([x,y])=>[x,y,.881*s]),true,60)
    footplate(w,s,[[.823,-2.638,.102,.351,.012],[.86,-2.628,.106,.363,.012],
      [.899,-2.598,.124,.342,.010],[.931,-2.541,.149,.292,.008]])
    foil(fp,carbon,[[.886*s,-2.545,.228,.166,.014,.005],[.917*s,-2.509,.237,.137,.010,.004]])
    for(const [x,y] of [[-2.528,.184],[-2.392,.228],[-2.224,.213]])
      shaft(fp,metal,[x,y,.886*s],[x,y,.89*s],.003,9)
    // Slim gap stays follow the chordwise slope and the movable assembly.
    for(const [z,x,y] of [[.245,-2.543,.164],[.485,-2.503,.176],[.705,-2.461,.189],[.8,-2.422,.213]]){
      plate(act,carbon,[[x,y],[x+.009,y],[x+.137,y+.104],[x+.125,y+.109]],s*z,.003,.001)
      shaft(act,metal,[x+.115,y+.089,s*z],[x+.115,y+.089,s*(z+.008)],.004,12); tube(act,metal,.0025,[[x+.031,y+.024,s*z],[x+.063,y+.056,s*z],[x+.100,y+.086,s*z]])
    }
    // The launch-photo inner tyre deflector has a carbon blade with a
    // broad swept surface and a narrow pink rim around its outer edge.
    // Its upper tip curls out over the tyre shoulder; the lower root stays
    // inboard of the tyre and connects to the wheel-end assembly.
    const blade=Array.from({length:45},(_,i)=>{
      const t=i/44,a=-1.37+t*1.94
      const sn=Math.sin(a),cs=Math.cos(a)
      const r=.365+.035*Math.sin(t*Math.PI*.85)**2
      const d=.038+.099*Math.sin(Math.PI*t)**.7
      const z0=.567+.026*Math.max(0,cs)
      const z1=.596+.069*Math.max(0,cs)**6
      const rim=[-1.684+r*sn,.3525+r*cs,z1*s]
      const root=[-1.684+(r-d)*sn+.023,.3525+(r-d)*cs,z0*s]
      return {rim,root,row:[root,[rim[0]-.010,rim[1]-.006,rim[2]-.005*s],
        rim,[rim[0]+.006,rim[1]+.003,rim[2]-.006*s],[root[0]+.006,root[1],root[2]-.007*s],root]}
    })
    mesh(front,carbon,blade.map(p=>p.row),undefined,s<0)
    tube(front,rose,.0045,blade.map(p=>p.rim),false,58)
    // Compact machined wheel-end upright and its suspension mounting collars.
    loft(front,carbon,[[-1.747,.253,.502,.032,.651,.64],[-1.684,.203,.547,.055,.649,.62],[-1.624,.237,.512,.035,.651,.68]],s)
    for(const [x,y,z] of [[-1.709,.502,.647],[-1.652,.513,.647],[-1.744,.22,.647],[-1.653,.218,.647],[-1.771,.369,.643]]){
      shaft(front,metal,[x,y,s*z],[x,y,s*(z+.025)],.0115,16,.010)
      shaft(front,black,[x,y,s*(z+.025)],[x,y,s*(z+.031)],.005,12)
    }
    plate(side(s,'rear-plates'),paint,[[1.824,.892],[1.835,.811],[1.916,.421],[2.163,.419],[2.224,.559],[2.338,.743],[2.341,.867],[2.304,.906]],s*.544,.015,.004,
      (x,y,z)=>Math.abs(z)<.544?flank(2.317,y,z):flank(x,y,z))
    floorEdge(w,s,[[-1.203,.138,.435,.035],[-1.104,.113,.639,.041],[-1.017,.101,.844,.023],
      [-.379,.082,.84,.013],[.023,.077,.827,.031],[.757,.073,.862,.021],[1.077,.08,.821,.028],[1.331,.114,.463,.042]])
    for(const z of [.094,.317,.452])plate('floor',carbon,[[1.354,.062],[2.121,.114],[2.119,.276],[1.361,.098]],s*z,.008)
    plate(board,carbon,[[-1.094,.106],[-1.085,.254],[-1.048,.34],[-.93,.373],[-.815,.35],[-.744,.294],[-.695,.19],[-.661,.101]],.812*s,.009,.004)
    for(let j=0;j<3;j++){
      const y=.113+j*.061
      plate(board,carbon,[[-1.029,y],[-.983,y+.027],[-.89,y+.029],[-.62,y-.012],[-.561,y-.032],[-.78,y-.017]],(.8-.022*j)*s,.009,.003)
    }
    const vents=[[-.236,.837,.104,.593,.078,0,black]]
    for(let i=0;i<8;i++)vents.push([-.217+i*.063,-.156+i*.063,.155,.607,.045,.009,carbon])
    sidepod(w,s,[[-.666,.26,.704,.605,.433,.10,.008,.081],[-.525,.261,.733,.618,.416,.154,.014,.057],[-.438,.257,.741,.608,.401,.184,.019,.04],
      [-.242,.221,.774,.61,.336,.30,.052,.031],[-.022,.202,.79,.602,.255,.29,.087,.017],
      [.157,.191,.787,.59,.21,.254,.093,0],[.447,.175,.77,.565,.174,.207,.086,0],
      [.684,.169,.722,.527,.163,.115,.076,0],[.906,.155,.638,.467,.174,.108,.067,0],
      [1.045,.134,.525,.424,.218,.093,.043,0],[1.173,.128,.398,.359,.277,.087,.023,0],
      [1.328,.101,.237,.382,.321,.06,.009,0]],azure,vents)
    // Narrow mirror stays, a second lip and the fasteners above the duct.
    tube(pod,carbon,.002,[[-.737,.594,.294*s],[-.691,.603,.437*s],[-.626,.607,.577*s]])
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
  box('rain-light',carbon,[2.085,.244,0],[.058,.146,.077])
  for(let i=0;i<5;i++)box('rain-light',material('red_lens',0xea1523),[2.116,.195+i*.025,0],[.009,.017,.06])
}
