import type {Part} from './car'
import {frontAxle} from './front-axle.ts'

export type Layer={
  id:string,shift:[number,number,number],name:[string,string],note:[string,string]
}
export type Inspection={layers:Layer[],size:number,spread:number}
function layer(id:string,shift:Layer['shift'],zh:string,en:string,note:string,detail:string):Layer{
  return {id,shift,name:[zh,en],note:[note,detail]}
}
// Offsets are illustrative disassembly paths in the local coordinate frame.
// The dynamics continue on child pivots even when these groups are apart.
const arms=[
  layer('upper',[0,.232,0],'前悬架上部杆件','Front upper links','前轮上部杆件连接生存舱与转向节上端，控制车轮运动和外倾变化，也参与承受转弯载荷。随杆件一同移动的整流罩保留原模型位置。','The upper front links connect the survival cell to the upright, guide wheel travel and camber change, and transmit cornering loads. Joined aerodynamic fairings remain with their original links.'),
  layer('lower',[0,-.215,0],'前悬架下部杆件','Front lower links','下部杆件从车身低位支点延伸至转向节下方，与上部杆件共同限制车轮路径、传递制动和侧向力。可从俯视及正面观察安装点。','The lower links run from the low chassis pickups to the lower upright. Together with the upper links they constrain wheel travel and transmit braking and lateral loads. Inspect the pickup geometry from above and ahead.')
]
const kits:Partial<Record<Part,Inspection>>={
  'rear-suspension':{size:1.02,spread:.34,layers:[
    layer('upper',[0,.232,0],'后悬架上部杆件','Rear upper links','后轮上部杆件连接变速箱壳体安装点与轮端，约束车轮上部横向位移及外倾变化。按原模型的空间分组，并非车队公差数据。','Upper rear links connect the gearbox-area pickup points to the upright and restrain lateral motion and camber change. This is the donor geometry grouped by position, not team tolerance data.'),
    layer('lower',[0,-.215,0],'后悬架下部杆件','Rear lower links','下部杆件承受后轮传递的驱动力与制动力，并与上部杆件共同控制车轮路径。不同车型的具体杆件布局可能不同。','The lower rear group carries loads between the driven upright and chassis and works with the upper group to control wheel travel. Exact layouts differ between cars.')
  ]},
  cockpit:{size:1.15,spread:.34,layers:[
    layer('wheel',[-.226,.38,.165],'方向盘','Steering wheel','从车手视角查看按键、拨片和握把。单独查看方向盘时，显示屏与指示灯跟随盘体。','See the grips, switches and paddles from the driver’s perspective. Solo view keeps the display with the wheel.'),
    layer('display',[.152,.563,.165],'屏幕与灯组','Display & lights','屏幕和转速提示灯是原模型中的显示表面。颜色和读数来自贴图。','These are the display surfaces and shift lights in the model. Readouts and colours come from the texture.'),
    layer('belts',[.264,.308,-.224],'安全带','Harness','看肩带和腰带怎样接到锁扣。转到侧面检查带子的弯折和锁扣位置。','Follow the shoulder and lap belts to the buckle. Rotate to inspect the webbing and buckle placement.'),
    layer('tub',[0,-.137,0],'座舱内衬','Cockpit lining','软垫沿头盔两侧向前收窄，肩带由靠背后方引出。衬垫和导向扣按模型空间估绘，实际座椅按车手定制。','The helmet bolsters and shoulder guides are fitted to the model. Actual seat inserts are driver-specific.')
  ]},
  chassis:{size:3.1,spread:.32,layers:[
    layer('shell',[-.52,.12,0],'复合材料生存舱','Composite tub','生存舱是座舱、悬架与动力单元的承载基体。此处展示现有车模外壳与安装面的关系。','The tub carries the cockpit, suspension and power-unit loads. The retained donor shell is shown with the illustrative mating interface.'),
    layer('bulkhead',[.18,.32,0],'后隔板与嵌件','Rear bulkhead','观察承力隔板上的开孔、加强筋、紧固件与安装孔。孔位、厚度均为教学近似。','Inspect the apertures, ribs, fasteners and mounting bosses. Positions and thicknesses are educational approximations.'),
    layer('locators',[.58,.04,0],'定位销与轴套','Locating pins & bushings','四根定位销与发动机前安装框的四个套孔同轴。沿车身纵向插合，未推断车队实际紧固程序。','The four locating pins align with the four sockets on the engine mounting frame. This is a longitudinal joint, not a claim about any team procedure.'),
    layer('services',[0,-.22,.31],'管路接头与线束','Service couplings','接头、密封口和管束分层拆出。真实线束、冷却和电气连接不可由外观验证。','Couplings, seals and service lines detach as one group. The exact cooling, electrical and wiring routes are not public.')
  ]},
  v6:{size:.82,spread:.82,layers:[
    layer('mount',[-.68,.15,.10],'动力单元安装框','Engine mounting frame','带定位套孔的安装框通过加强筋把载荷传给曲轴箱；与生存舱的四个定位销同轴。结构几何为教学示意。','The mounting frame carries aligned sockets and stiffened webs into the crankcase. Four axes match the survival-cell locating pins. Geometry is illustrative.'),
    layer('water',[.171,-.282,.391],'水套管路与卡箍','Water-jacket hoses','冷却软管带金属套口与固定夹，沿缸体外侧连接接口。路径仅表示安装关系。','Coolant hoses follow the bank and terminate in ferrules, with mounting tabs and clamps. Routing is illustrative.'),
    layer('intake',[0,.336,0],'进气室','Plenum','进气室把增压空气分给两列气缸。沿下方管道可以找到六个进气口。','The plenum feeds both banks. Trace the six runners down to the intake ports.'),
    layer('covers',[-.573,.211,0],'气门室盖','Cam covers','沿每侧线束找到三个点火位。抬起盖板可见凸轮轴。线束与插头按动力单元分组估绘，车队实际走线未公开。','Trace the loom to three coils per bank, then lift the cover to see the cams. Routing illustrates each engine family and is not measured.'),
    layer('injection',[.451,.399,.08],'高压直喷','Fuel injection','两条油轨各向三个喷油器供油，每缸一个。FIA 规定供油表压上限为 350 bar。这里的管路和喷油器位置为示意，未显示实测压力。','Two rails feed one injector per cylinder. FIA limits fuel supply pressure to 350 bar gauge. Routing is illustrative and no measured pressure is available.'),
    layer('cam',[0,.184,0],'凸轮轴','Camshafts','四冲程循环中，曲轴转两圈，凸轮轴转一圈。观察凸轮高点经过挺柱。','The cams turn once per two crank revolutions. Watch each lobe pass its follower.'),
    layer('valve',[0,.092,0],'气门','Valves','每缸两进两排，共 24 个气门。较大的是进气门，开闭相位为演示设定。','Two intake and two exhaust valves per cylinder give 24 in total. The larger pair is the intake. Timing is illustrative.'),
    layer('heads',[.538,.218,0],'缸盖','Cylinder heads','缸盖封住燃烧室上方，并支承凸轮轴和气门导向件。此处剖开了端口。','The heads close the combustion chambers and support the cams and valve guides. Ports are cut away.'),
    layer('piston',[0,0,0],'活塞','Pistons','80 mm 缸径。每个活塞有两道气环、一道油环，空心活塞销连接连杆小头。','80 mm bore. Each piston carries two compression rings and an oil ring, with a hollow wrist pin at the small end.'),
    layer('rod',[0,-.136,0],'连杆','Connecting rods','示意连杆中心距 120 mm。小头跟随活塞，大头绕曲柄销运动。','The example has 120 mm between centres. The small end follows the piston, the big end rides on a crankpin.'),
    layer('crank',[0,-.295,0],'曲轴','Crankshaft','连杆推动偏心的曲柄销。曲轴输出转矩，配重块随轴转动。','The rods push on offset pins to produce torque. Counterweights turn with the shaft.'),
    layer('case',[-.566,-.099,0],'曲轴箱','Crankcase','主轴承支承曲轴。近侧缸套做了剖切，方便观察活塞行程。','Main bearings support the crank. The near liners are sectioned to expose piston travel.'),
    layer('manifold',[.516,-.269,-.12],'排气歧管','Headers','两列气缸的排气管在下游汇合，把废气引向涡轮。','The individual exhaust runners collect downstream to feed the turbine.')
  ]},
  brakes:{size:.408,spread:.49,layers:[
    layer('disc',[-.064,0,0],'碳刹车盘','Carbon disc','参考 Brembo 迈阿密前盘实例，直径 330 mm，1,440 个直径 2.5 mm 的通风孔。孔道排布为示意。','Based on a Brembo Miami example with a 330 mm front disc and 1,440 vents of 2.5 mm diameter. Pattern illustrative.'),
    layer('hub',[-.064,0,.215],'轮毂与中央锁母','Hub & centre lock','盘帽连接制动盘与轮毂。轴端有一颗中央锁母，红色止退件示意防松结构。FIA C10.9.1 规定紧固件外径至多 105 mm、轴向长度至多 75 mm。','The bell links disc and hub. A single central nut secures the wheel. Red tabs illustrate retention. FIA C10.9.1 limits the fastener to 105 mm diameter and 75 mm axial length.'),
    layer('pad',[.081,0,0],'刹车片','Pads','两片弧形摩擦片夹住盘面，背板把活塞的推力分散到摩擦材料上。','Two curved pads straddle the disc. Backing plates distribute piston forces.'),
    layer('pistons',[.169,0,0],'制动活塞','Pistons','这里用三对对置活塞展示夹紧原理。慢放只演示旋转，未模拟液压行程。','Three opposed pairs illustrate clamping. Slow motion shows rotation only, without hydraulic travel.'),
    layer('caliper',[.283,0,0],'卡钳','Caliper','桥架连接盘面两侧的钳体。制动盘旋转时，卡钳固定在立柱上。','Bridges span the disc. The caliper stays on the upright as the disc turns.')
  ]},
  electric:{size:.33,spread:1.18,layers:[
    layer('cap',[-.365,0,0],'端盖','End plate','端盖及轴承支承转轴。辐条把载荷传回外壳。','The plate supports the shaft bearing. Ribs carry loads back into the casing.'),
    layer('rotor',[-.217,0,0],'转子','Rotor','转轴、转子铁芯和端部花键一起旋转。','Shaft, rotor core and drive splines spin as one.'),
    layer('coils',[0,0,0],'铜绕组','Windings','绕组端部绕回定子槽。发电时转子转动使线圈内的磁通发生变化。','The end turns loop back into the slots. In generation, the spinning rotor changes flux through the windings.'),
    layer('stator',[.198,0,0],'定子铁芯','Stator core','铁芯内圈的齿固定绕组。齿数和绕法仅用于说明结构。','The inner teeth hold the windings. Slot count and winding layout are illustrative.'),
    layer('case',[.402,0,0],'机壳','Housing','剖面展示了外壳、端部轴承、接线盒和高压线束的位置关系。','The cutaway locates the housing, end bearing, terminal box and high-voltage leads.')
  ]},
  turbo:{size:.341,spread:.81,layers:[
    layer('cold',[-.194,0,0],'压气机壳','Compressor','冷端叶轮把空气甩向外缘。蜗壳收集气流，送往增压空气冷却器。','The cold wheel pushes air outward. The scroll collects it for the charge-air cooler.'),
    layer('rotor',[0,0,0],'双叶轮轴','Rotating group','废气驱动热端涡轮，同一根轴带动冷端压气机。两端叶片形状不同。','Exhaust drives the turbine and the same shaft spins the compressor. Compare their different blade profiles.'),
    layer('bearings',[0,-.107,0],'轴承','Bearings','轴承支承高速转轴。轴承类型及润滑结构为示意。','Bearings support the high-speed shaft. Bearing type and lubrication layout are illustrative.'),
    layer('case',[0,.16,0],'中间体','Centre housing','中间体连接冷热两端并容纳轴承。顶部接头标出润滑油入口。','The centre housing holds the bearings between the wheels. The upper port indicates the oil feed.'),
    layer('hot',[.205,0,0],'涡轮壳','Turbine','热端蜗壳把排气引向涡轮叶片。沿轴向看，可见废气离开的出口。','The hot scroll directs gas onto turbine blades. Look along the shaft for the exhaust outlet.')
  ]},
  battery:{size:.87,spread:.58,layers:[
    layer('lid',[0,.36,0],'控制盒盖','Junction lid','控制盒盖独立拆出，可见下面的监控板、接触器及母排。','Lift this cover independently to expose the illustrative monitoring board, contactors and bus conductors.'),
    layer('control',[.33,.18,.085],'监控板与接触器','BMS & contactor junction','控制单元将电池监测和高压开关作为不同子件示意。端子、母排、绝缘路径可追踪，不代表实际电路或布置。','This junction distinguishes monitoring electronics and HV contactors. Trace terminals, conductors and insulation; actual circuit and packaging are not disclosed.'),
    layer('bus',[0,.167,0],'汇流排','Busbars','铜排连接各组端子，细线表示电压采样线，与主电流路径分开。','Copper bars connect terminals. Thin voltage-sense leads run separately from the main current path.'),
    layer('modules',[0,.035,0],'电芯模组','Cell stacks','示例采用两排叠片模组。数量、封装和串并联方式均不代表车队实装。','Two rows of stacked cells illustrate packaging. Counts, casing and circuit layout are examples.'),
    layer('cooling',[0,-.074,0],'冷却板','Cold plate','冷却板从电芯底部导出热量。这里把流道露出，便于观察往返路径。','Heat leaves through the base of the cells. Exposed channels show the return paths.'),
    layer('case',[0,-.241,0],'托盘与接口','Tray & leads','托盘定位模组，橙色线缆从侧面的绝缘接头引出。','The tray locates the modules. Orange leads exit through insulated connectors.')
  ]},
  gearbox:{size:.79,spread:.55,layers:[
    layer('finaldrive',[.25,.165,.18],'主减速齿轮','Final drive','纵向输出轴经示意的锥齿减速机构，将扭矩传给横向差速器冠齿轮。非车队实测齿比。','A longitudinal pinion meets the transverse crown wheel in this illustrative reduction. Tooth counts do not represent measured team ratios.'),
    layer('differential',[.47,.23,0],'差速器齿轮与摩擦片','Differential & clutch stack','开窗差速器壳内展示半轴齿轮、十字轴、行星齿轮与摩擦片叠层。没有模拟锁止率。','The windowed carrier exposes side gears, cross shaft, bevel gears and clutch plates. Locking behaviour is not simulated.'),
    layer('couplings',[.66,.045,0],'输出轴与轴套','Output couplings','横向两端的输出短轴、轴承与花键用于展示半轴连接关系。','Inspect transverse output stubs, bearings, splines and protective bellows. They illustrate the driveshaft connection.'),
    layer('tail',[.51,-.24,0],'后壳与轴承座','Rear casing & bearing seats','开窗截面保留承载边梁、轴承座和紧固件，展示差速器在后壳的安装位置。','The teaching cutaway retains bearing seats, fasteners and load paths along the casing. Actual internal casting is not disclosed.'),
    layer('selector',[0,.175,0],'拨叉','Shift forks','拨叉引导接合套沿轴向移动，选择传动比。这里未模拟换挡。','Forks guide sliding dogs along the shaft to select a ratio. Shifting is not simulated.'),
    layer('drive',[0,.075,.16],'输入轴','Input shaft','输入轴上的齿轮同步旋转，不同齿数决定各对齿轮的传动比。','The input gears rotate together. Tooth counts set each pair’s ratio.'),
    layer('driven',[0,.075,-.156],'输出轴组','Output cluster','八个从动轮分别按齿数比转动。齿数为教学设定，仅示意一挡与轴接合。','Eight driven gears turn at individual ratios. Example tooth counts are shown with first gear coupled to the shaft.'),
    layer('case',[0,-.189,0],'箱体与轴承','Casing','两端的轴承座确定轴距。上半箱已移除，便于看清两列齿轮。','Bearing supports set the shaft spacing. The upper casing is removed to expose the gear pairs.')
  ]},
  'rain-light':{size:.31,spread:.58,layers:[
    layer('shell',[-.12,0,0],'尾灯外罩与固定座','Rear light enclosure','中央雨灯安装于赛车尾部，外罩与固定座保护发光组件并为灯体提供安装位置。外观沿用原模型。','The rear warning light sits centrally at the tail. Its enclosure and mounting support protect and locate the lamp. The exterior comes from the donor model.'),
    layer('case',[.16,0,0],'LED 灯阵与底板','LED array & backing plate','排列的红色发光单元位于绝缘底板，雨天或能量回收相关的信号提示后车。单元数量及内部电路仅为教学展示。','Red LED elements sit on an insulating backing plate to provide a visible warning to following drivers in spray or relevant energy-recovery states. Element count and circuitry are illustrative.')
  ]},
  'engine-cover':{size:1.97,spread:.26,layers:[
    layer('shell',[.054,.48,0],'发动机罩外壳','Engine-cover shell','外壳覆盖动力单元及进气通道，同时引导外部气流向车辆后部。抬起罩壳可观察进气管从翻滚架延伸至压气机的空间关系。','The fairing encloses the power unit and intake path while guiding external flow toward the tail. Lift it to inspect how the inlet duct passes above the engine toward the compressor.'),
    layer('inlet',[-.12,-.22,0],'进气道','Air intake','从防滚架上方的入口追踪到压气机。外形参考展车，内部弯曲和分流方式未获车队确认。','Follow the roll-hoop inlet to the compressor. Internal bends and air distribution are estimates.')
  ]},
  sidepods:{size:1.88,spread:.307,layers:[
    layer('shell',[0,.625,0],'侧箱外壳','Sidepod shell','侧箱结构把进气导入散热器，并利用外表面将气流引向底板与车尾。抬起外壳可观察导流通道、散热芯与管路的相对位置。','The sidepod shell admits cooling air and shapes the outer flow toward the floor and tail. Lift it to see the duct, radiator core and coolant plumbing within the available volume.'),
    layer('duct',[-.28,.041,0],'导风道','Duct','导风道从入口向后扩大，把空气引向倾斜的散热芯。','An expanding duct guides inlet air over the inclined core.'),
    layer('core',[0,-.316,0],'散热芯','Radiator','放大可见横向扁管、翅片和两端集流室。气流穿过翅片带走热量。','Zoom in on the channels, fins and header tanks. Air passing through the fins carries heat away.'),
    layer('lines',[.511,-.314,.09],'管路','Hoses','两根软管连接集流室和车身内侧的回路。具体安装位置为推测。','Two hoses connect the tanks to an inboard circuit. Routing is an approximation.')
  ]}
}
const charge:Record<string,Layer>={
  rbr:layer('cooler',[-.397,.461,.14],'顶置中冷器','Charge cooler','RB22 采用一块顶置风冷中冷器。注意增压空气在前端折返，进入短进气管。','A single air-to-air cooler sits over the RB22 engine. Follow the return bend to the short plenum inlets.'),
  amr:layer('cooler',[-.397,.461,.14],'顶置中冷器','Charge cooler','AMR26 的本田动力单元上方布置风冷中冷器。集流端和管路按可用空间示意。','The AMR26 uses an overhead air-to-air cooler above the Honda engine. Collector and pipe shapes are illustrative.'),
  mer:layer('cooler',[-.413,.451,.14],'水冷中冷器','Charge cooler','公开照片中的管道向下弯曲，技术分析推测水冷中冷器位于两列气缸之间。','The downward bend seen in photographs suggests a water-to-air cooler inside the V. Its position is inferred.'),
  fer:layer('cooler',[-.488,.45,.14],'水冷中冷器','Charge cooler','公开分析指出法拉利采用水冷中冷器。外形和安装位置为推测。','Published analysis identifies a water-to-air cooler. Its exact shape and position are inferred.'),
  cad:layer('cooler',[-.488,.45,.14],'水冷中冷器','Charge cooler','MAC-26 的压气机向水冷中冷器供气。上方出口通往进气室，另一组管道连接散热回路。','The MAC-26 compressor feeds a water-to-air cooler. The upper outlet feeds the plenum. A separate circuit carries coolant.')
}
const port:Record<string,[string,string]>={
  rbr:['沿顶置中冷器前端的两条回弯向下看。两条短管分别接到左右进气室。','Follow the two forward return bends from the overhead cooler to the separate inlet chambers.'],
  amr:['对照本田发布的 RA626H 照片观察双入口。连接中冷器的分流管形状为推测。','Compare the paired inlets with Honda’s RA626H photo. The cooler connection is inferred.'],
  mer:['沿两列气缸中间的水冷芯向前看，回弯管从上方接入进气室。水冷芯的位置为推测。','Follow the illustrated cooler inside the V to the rising pipe and top entry. The core position is inferred.'],
  fer:['这条短管从后方绕到进气室上方。法拉利的管路布置为示意，未公开精确安装位置。','A short return runs from the rear to the plenum roof. The Ferrari routing and port position are illustrative.'],
  cad:['沿压气机出口找到中冷器，再沿上方的弯管找到进气室。旁边两条较细的管道输送冷却液。','Follow the compressor outlet to the cooler, then the upper elbow to the plenum. The two narrower pipes carry coolant.']
}
export function inspection(part:Part|undefined,team:string){
  if(!part||!team)return
  if(part==='engine-cover'&&(team==='alp'||team==='haa')){
    const kit=kits[part]!
    const divider=team==='alp'?
      layer('divider',[-.433,-.18,.05],'进气隔板','Intake dividers','两片斜隔板将入口分成中央和两侧三个区域。倾角参考季前测试照，隔板延伸深度为示意。','Two sloping dividers frame a central opening and two side passages. The visible lean follows test photos. Depth is estimated.'):
      layer('divider',[-.433,-.18,.05],'进气隔板','Intake dividers','从前方看，两片隔板向上收拢。下方横撑和隔板深度采用展示模型的估计位置，内部管路未公开。','The two dividers converge towards the top. Brace position and depth are estimates. The internal routes are not public.')
    return {...kit,layers:[...kit.layers,divider]}
  }
  if(part==='cockpit'&&(team==='alp'||team==='haa')){
    const kit=kits[part]!
    const wheel=team==='alp'?
      layer('wheel',kit.layers[0].shift,'方向盘','Steering wheel','参考阿尔派公开展示车，注意下沿两大两小四个旋钮。按键和屏显为示意，参赛车配置可能不同。','The two large and two smaller rotary controls follow Alpine’s show car. Labels and display are illustrative. The race setup may differ.'):
      layer('wheel',kit.layers[0].shift,'方向盘','Steering wheel','上沿、N 和 P 键及金色滚轮参考奥康巴林测试照片。下方旋钮和拨片为示意，车手配置可能不同。','The top edge, N and P buttons and gold rollers follow Ocon’s Bahrain test photo. Lower rotary controls and paddles are illustrative.')
    return {...kit,layers:[wheel,layer('display',kit.layers[1].shift,'屏幕与灯组','Display & lights','上沿是换挡提示灯，两侧是状态灯。屏幕数值是静态示例。按键和旋钮留在盘体上。','Shift lights run along the top with status lights on each side. Readouts are static examples. Buttons and rotary controls stay with the wheel.'),...kit.layers.slice(2)]}
  }
  if(part==='sidepods'&&team==='alp'){
    const kit=kits[part]!
    return {...kit,layers:[...kit.layers,layer('reservoir',[.06,-.501,.117],'储氮瓶','Nitrogen bottle','A526 拆罩照片中，储氮瓶位于侧箱散热器下方。氮气为发动机的气门气动回位系统维持压力。','Visible below the A526 radiator, this nitrogen reservoir maintains pressure in the pneumatic valve return system.')]}
  }
  if(part==='engine-cover'&&team==='mcl'){
    const kit=kits[part]!
    return {...kit,layers:[...kit.layers,layer('auxiliary',[.213,-.385,0],'中央散热器','Centre cooler','MCL40 的侧箱散热器比上一年短。变速箱上方另有一块倾斜的中央散热器，可从侧面观察。','The MCL40 has shorter side radiators than its predecessor. Look above the gearbox for the separate inclined central cooler.')]}
  }
  if(part==='front-suspension'&&frontAxle[team]){
    const {pull}=frontAxle[team]
    const rod=pull?layer('links',[.28,0,.15],'拉杆与附件','Pullrod & fittings','轮端高，车内支点低。车轮上跳时，斜杆拉动低位摇臂。','Trace the rod down from the upright. A rising wheel pulls the low rocker.'):
      layer('links',[.28,0,.15],'推杆与附件','Pushrod & fittings','轮端低，车内支点高。车轮上跳时，斜杆推动高位摇臂。','Trace the rod up from the upright. A rising wheel pushes the high rocker.')
    const up=pull?-1:1
    return {size:1.07,spread:.43,layers:[...arms,rod,
      layer('rocker',[.085,.18*up,-.17],'摇臂与扭杆','Rocker & torsion bar','沿长轴找到摇臂支点。推拉杆带动摇臂转动，扭杆形变后提供回弹力。','Follow the shaft to the rocker pivot. Rod movement rotates the rocker and twists the bar, which provides spring force.'),
      layer('damper',[.115,-.116*up,-.19],'减振器','Damper','细杆连接摇臂，筒身一端固定在车身上。减振器消耗振动能量，抑制车身反复起伏。','The piston rod connects to the rocker and the cylinder mounts to the chassis. Damping dissipates energy and limits repeated bouncing.'),
      layer('rack',[-.22,.015,-.102],'转向齿条','Steering rack','左半侧示意。转向轴带动小齿轮，让齿条横向移动。波纹防尘套包住内侧接头。','Left half only. The steering shaft turns a pinion which moves the rack sideways. A bellows protects the inboard joint.')
    ]}
  }
  if(part==='v6'&&charge[team]){
    const layers=kits.v6!.layers.map(l=>l.id==='intake'?{...l,note:port[team]}:l)
    return {...kits.v6!,size:.786,layers:[charge[team],...layers]}
  }
  return kits[part]
}
export function layerId(name:string){
  const id=name.split('_')[1].replace(/\d+$/,'')
  return id==='gear'?'driven':id
}
