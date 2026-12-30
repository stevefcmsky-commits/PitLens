import type {Part} from './car'

// Short guided observations accompany the selected item in the viewer.
export const guide:Record<Part,[string,string,string,string]>={
  'front-wing':['前翼','Front wing','前翼把气流分向车底、车身和轮胎两侧，同时给前轴增加下压力。切换直道模式，观察上层襟翼如何转平，以减小阻力。','The first set of aerofoils splits air between the floor, body and front wheels while loading the front axle. Select Straight Mode and watch the flaps flatten to cut drag.'],
  'front-plates':['前翼端板','Front endplates','翼面上下的压差会使气流绕过翼尖。端板和脚板改变这股横向气流的方向，影响前轮周围的涡流。转到正面观察两侧的弧度。','Pressure differences drive air around the tips. Endplates and footplates steer this crossflow, affecting the vortices near the front wheels. Compare their curves from the front.'],
  nose:['鼻锥','Nose cone','鼻锥下方留出气流进入车底的通道。内部的前防撞结构在正面碰撞时逐步压溃吸能，外形还要为前翼提供安装位置。','The lower surface leaves space for air to reach the floor. Inside, a sacrificial impact structure absorbs frontal crash energy. The nose also carries the front wing.'],
  'front-suspension':['前悬架','Front suspension','上下叉臂约束车轮运动，转向拉杆负责改变车轮朝向。看一看这些杆件的截面，它们还会改变侧箱入口前方的气流。','Upper and lower wishbones guide the wheel, while the track rod steers it. Notice the narrow sections. The links also shape the flow upstream of the sidepod inlet.'],
  'front-wheels':['前轮总成','Front wheels','前轮在制动和转向时承担很大负荷。轮胎与路面接触的区域很小，胎温、外倾角和载荷都会影响这里能产生多少抓地力。','The front tyres carry substantial loads under braking and steering. Temperature, camber and vertical load affect the grip generated at two small contact patches.'],
  brakes:['制动系统','Brakes','卡钳把刹车片压向制动盘，动能转为热量。轮内进气道要冷却制动盘，也要控制传到轮辋和轮胎的热量。','Calipers squeeze pads onto discs, converting motion to heat. Ducts inside the wheels cool the discs and manage how much heat reaches the rim and tyre.'],
  chassis:['碳纤维生存舱','Survival cell','单体壳围住驾驶舱，并连接前悬架与动力单元。碳纤维铺层方向决定了结构如何承受弯曲、扭转和冲击载荷。','A composite monocoque surrounds the cockpit and connects the front suspension to the power unit. Fibre orientation helps the shell resist bending, torsion and impact.'],
  cockpit:['座舱与方向盘','Cockpit & wheel','车手用方向盘背面的拨片换挡，也能在方向盘上调整制动平衡与能量管理。切换俯视角度，可以看清方向盘和座椅的相对位置。','Paddles change gear. Controls on the wheel adjust brake balance and energy use. Try the overhead camera to see the relationship between the steering wheel and seat.'],
  halo:['Halo 防护架','Halo','钛合金防护架通过三个安装点把冲击载荷传到生存舱。外部整流罩还会影响头盔和上方进气口周围的空气流动。','The titanium structure transfers impact loads into the survival cell through three mounts. Its aerodynamic fairing also influences air around the helmet and intake.'],
  mirrors:['后视镜','Mirrors','镜片提供后方视野，镜壳和支架在侧箱前方形成尾流。放大后观察支架与进气口的位置关系。','The glass provides a rearward view. The housing and its stays leave a wake upstream of the sidepod. Zoom in to see how they sit relative to the inlet.'],
  sidepods:['侧箱','Sidepods','侧箱入口为散热器供气，入口下方的内切面把另一股气流引向车尾。放大观察，散热所需的空间会限制外表面能收紧多少。','The inlet feeds the radiators. The undercut beneath it guides a second stream towards the rear. Cooling hardware limits how tightly the outer skin can taper.'],
  floor:['底板与扩散器','Floor & diffuser','车底与地面之间的气流加速，局部静压降低。尾部扩散器让流道逐步扩大，帮助压力恢复。切换底视图找出扩散器的起点。','Air accelerates beneath the car, reducing local static pressure. The diffuser expands the passage towards the rear to recover pressure. Look underneath to find where it begins.'],
  boards:['底板导流板','Floor boards','前轮留下的低能量尾流会扰乱车底进气。底板前缘的导流结构帮助管理这股气流，让下游流场更稳定。','Slow, disturbed air behind the front tyres can contaminate the floor inlet. Leading-edge devices manage this wake to stabilise the flow downstream.'],
  'engine-cover':['引擎盖','Engine cover','车身向后收窄，让气流沿两侧抵达扩散器上方和尾翼下方。散热出口越大，排热越容易，外部气流也更容易受到扰动。','The body tapers to feed air above the diffuser and below the rear wing. Larger cooling outlets reject more heat but can disturb the external flow.'],
  cameras:['车载摄像机','T-camera','防滚架顶端的横向摄像机提供车载转播画面。它位于上方进气口附近，外壳也会影响通往尾翼的气流。','The camera pod on the roll structure provides the onboard view. Its housing sits near the airbox and affects air heading to the rear wing.'],
  v6:['V6 内燃机','V6 engine','1.6 升涡轮增压 V6 把燃料的化学能转换成曲轴扭矩。发动机还连接生存舱与变速箱壳体，承担部分车身结构载荷。','The 1.6-litre turbocharged V6 converts fuel energy into crankshaft torque. It also acts as a stressed member between the survival cell and gearbox casing.'],
  turbo:['涡轮增压器','Turbocharger','高温废气驱动涡轮，同轴的压气机把更多空气送进发动机。压缩会让空气升温，因此进气还需要经过冷却。','Exhaust drives a turbine connected by a shaft to a compressor. Packing more air into the cylinders heats it up, so the intake charge also needs cooling.'],
  electric:['动能电机 MGU-K','MGU-K','减速时，电机作为发电机回收能量。加速时，电能通过电机变回扭矩。沿一圈分配有限的电能是 2026 赛车的重要策略。','While slowing, the motor acts as a generator. Under acceleration it converts electrical energy back into torque. Allocating finite energy around a lap is a key strategy.'],
  battery:['储能系统','Energy store','高压电池暂存回收的能量。连续充放电会产生热量，控制系统根据荷电状态与温度限制能量的存入和释放。','The high-voltage battery buffers recovered energy. Rapid charging and discharging generates heat. State of charge and temperature constrain energy flow.'],
  gearbox:['变速箱','Gearbox','变速箱用不同的传动比把动力送到后轮。短挡位放大轮上扭矩，长挡位适合高速。变速箱壳体也为后悬架提供安装点。','Different ratios deliver torque to the rear axle. Lower gears multiply torque and taller gears allow higher speeds. The casing carries rear suspension pickups.'],
  'rear-suspension':['后悬架','Rear suspension','后悬架控制驱动轮在加速时的姿态。车尾高度变化也会改变车底流道，因此机械抓地力与空气动力表现需要一起调校。','The rear suspension controls the driven wheels under power. Changes in rear ride height affect the floor passage, coupling mechanical grip to aerodynamics.'],
  'rear-wheels':['后轮总成','Rear wheels','后轮把动力传到赛道，也要承担弯中的横向载荷。出弯过早全油门时，纵向与横向抓地需求叠加，轮胎容易打滑。','The driven wheels deliver power while supporting the car in a corner. Applying throttle too early can exhaust the grip available for combined acceleration and cornering.'],
  'rear-wing':['尾翼','Rear wing','弯道中，大迎角翼面增加后轴载荷。进入允许使用主动气动的直道后，襟翼转平，阻力与下压力一起降低。切换模式观察变化。','Steeper elements load the rear axle in corners. In designated straight sections the flaps flatten, reducing both drag and downforce. Toggle the mode to see the change.'],
  'rear-plates':['尾翼端板','Rear endplates','端板控制尾翼两端的横向泄流，也参与支撑翼面。端板顶部的轮廓会改变翼尖涡，影响阻力。','The endplates control spanwise leakage and help support the wing. The shape of the upper corners changes the tip vortices and affects drag.'],
  exhaust:['排气尾管','Tailpipe','废气在驱动涡轮后经尾管排出。尾管布置受排气温度、附近结构的耐热性及车尾气流共同制约。','After driving the turbine, exhaust exits through the tailpipe. Gas temperature, thermal protection and airflow at the rear constrain its route.'],
  ftm:['FTM 排气小翼','FTM exhaust wing','排气口后方的小翼把部分排气向上引导，影响扩散器出口与尾翼下方的气流。','A short vane aft of the exhaust turns the plume upward towards the flow under the rear wing.'],
  'rain-light':['中央警示灯','Rear warning light','雨雾中，中央红灯让后车更容易判断前车位置。警示灯也可用于提示后车注意能量回收时的速度变化。','The central red light helps following drivers locate the car in spray. Warning lights can also indicate speed changes during energy recovery.']
}
export const groups:[string,string,Part[]][]=[
  ['空气动力学','Aerodynamics',['front-wing','front-plates','nose','sidepods','boards','floor','engine-cover','rear-wing','rear-plates','ftm']],
  ['车轮与悬架','Wheels & suspension',['front-suspension','front-wheels','brakes','rear-suspension','rear-wheels']],
  ['座舱与安全','Cockpit & safety',['chassis','cockpit','halo','mirrors','cameras','rain-light']],
  ['动力与传动','Powertrain',['v6','turbo','electric','battery','gearbox','exhaust']]
]
