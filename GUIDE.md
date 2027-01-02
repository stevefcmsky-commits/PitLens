# APEXFORM 使用指南

[返回项目介绍](README.md) · [在线实验室](https://stevefcmsky-commits.github.io/PitLens/) · [开发指南](DEVELOPING.md)

**入场选车**　点击开场左下的「选车」可选 11 队的 22 位车手。浏览器会记住在开场或展厅手动选定的车队和车手。首次打开默认法拉利 44 号，指定车手的分享链接临时优先。清除站点数据会重置偏好。

**座舱驾驶**　[从杆位体验 22 车发车](https://stevefcmsky-commits.github.io/PitLens/#rbr/studio?driver=6&test=driver&duel=sport&against=fer&grid=1&slot=1&course=circuit&seed=93374)。点「启动发车灯」，灯灭后按 W，空格刹车。右摇杆或拖动座舱空白处可环顾，松开回正。两块后视镜实时渲染赛道和后车，「视角」里可关闭上方放大画面。

**手机方向盘**　[打开配对页](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/phone)，用相机扫本次邀请。手机顶部的毫秒数是输入发送到主机处理后回传的平滑往返时间。优先使用 P2P，HTTPS 备用通道可能更慢。浏览器模拟测试无法预测特定手机与网络的表现。

![APEXFORM 法拉利 SF-26 展厅](docs/showroom.jpg)

**APEXFORM** is a bilingual, independent Formula 1 engineering viewer built with TypeScript and Three.js. Explore 22 selectable driver cars across 11 team models, inspect moving assemblies, compare qualifying laps and follow the airflow around active wings. Select **EN** in the viewer to switch languages. The internal geometry and flow fields are educational approximations.

| V6 机构拆解 | 座舱驾驶 |
| --- | --- |
| ![展开气缸与曲轴](docs/exploded.jpg) | ![驾驶员视角](docs/track.jpg) |


## 新版驾驶、联机与手机控制

- [联机对决](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/online?lang=zh)：房主选择 1–10 圈、内置或自建赛道、天气、雨雪强度、起步胎、时间、性能规则，以及纯真人或真人 + 6/20 位 AI。两位真人可选同队不同车号或不同队，发送邀请链接，另一位玩家加入后双方准备，统一倒计时发车。自建赛道的完整定义在连接时同步，不要求对方提前保存。显示实时分类、计时、罚时、轮胎磨损和最终成绩；AI 由房主统一计算并同步。两位真人相互非接触，以避免延迟造成假碰撞。网络质量取决于连接环境。
- [驾驶模拟](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&lang=zh)：右上实时圈速、S1/S2/S3 与个人最佳；中下方速度、挡位、转速、ERS 电量、功率和主动翼状态。点击 MIN 精简计时显示；透明赛道小地图仍可点击选择路线。正常赛道驾驶默认由系统根据实际直道、速度、油门、转向及湿滑情况切换主动翼，X 手动覆盖，Shift+X 恢复自动。
- 正式比赛开始时自动进入全屏或网页沉浸布局；离线比赛按 Esc、手柄 Start 或触屏暂停图标可继续、重新发车、退出、切换全屏或回退约 5 秒。回退恢复车辆、对手、计时、轮胎与天气状态；联机不得暂停或回退。
- 手机自动适配触屏与横竖屏，也可手动选择输入模式。陀螺仪转向默认关闭；按需启用并按浏览器提示授权，平稳握持手机校准。关闭后恢复触屏转向；真实手机的传感器和浏览器兼容性仍因型号而异。
- [调校工作台](https://stevefcmsky-commits.github.io/PitLens/#alp/lab/setup?lang=zh) 支持 A/B 基准、三类赛段、速度/时间差/离地间隙曲线；[故障模拟](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/incident?lang=zh) 增加七种故障、脱落部件物理和慢速重放。
- 正式环道中可选晴天、小雨、大雨、降雪、动态或随机天气及自定义时间，雨雪强度可连续调整。积雪随降雪强度和比赛时间增长，并影响抓地力。雪地与带钉雪胎为扩展模拟，参考历史 F1 雪地表演，不属于正式大奖赛轮胎规则。先选择下一套轮胎（软、中、硬、半雨胎、全雨胎、扩展雪胎），点「请求进站」，驶入起终点直道右侧服务标记区，减速停车，等待四轮更换后继续原有圈数。实际地面湿度、轮胎温度和磨损影响抓地力；摄影棚提供连续雨雪强度调节、逐步积水积雪和车身沉积的独立视觉模拟。
- 展厅或拆解中直接点击方向盘实体，可操作各控制件，返回时保留原视角。

## 沉浸式技术导览

在开场按住空格或长按加速条，约 1.1 秒充满。松手会切断动力，车继续滑行，进度条从满格回落约需 1.65 秒。再次按住会从剩余刻度继续加速。进入试驾后，空格改为刹车。

在开场或展厅点「技术导览」，用滚轮、左右方向键或触屏滑动，沿车身依次查看前翼、座舱、动力单元、主动尾翼和整车分解。可以拖动底边的时间线停在任意角度，或选择自动演示。按 Esc 回展厅。分享会记住车型和章节，例如 [法拉利动力单元](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?tour=4)。模型内部和机构运动是教学示意。

## 实验工坊挑战

- [22 车发车](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1) 从 P1 到 P22 自选任一发车格，另选电脑对手难度、1–10 圈、等性能或排位参考性能及自建赛道。点「启动发车灯」，五盏红灯熄灭后踩油门。抢跑罚 3 秒，按 R 重新排位。玩家使用四轮模型，21 个电脑对手采用路径和速度规划，包含跟车和让线。起步与接触用于教学娱乐，未复现真实发车程序全部规则，场内低细节车模也采用各自车号及头盔配色。

- [一圈环道对决](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&duel=sport&against=rbr) 在实验工坊的「双车追逐」选择前车，点「环道对决」。发车前可切换三档难度。W 加速、A / D 转向、空格制动，按 R 重新发车。青色圆点是对手，正车距表示落后。离开赛道中心超过 7 米，每次罚 3 秒，越出 18 米或直接跨越赛段则未完赛。切换到无限路线可以恢复单车练习。分享链接保留车型、难度和路线编号。
- 双车追逐采用与驾驶者关联的轮胎、转向、传动和气动计算；多车 AI 使用路径、弯道前瞻、交通间距及轮胎状态的简化控制器。对手沿赛道前瞻目标转向，按弯道半径倒推减速区间。尾流影响和车身接触采用简化估算，转向失控的电脑车可以延迟回到赛道。没有结构破坏仿真或车队实测标定。

- [极限救车](https://stevefcmsky-commits.github.io/PitLens/#rbr/lab/incident) 选前翼、轮胎、底板或后制动回路，再搭配干地、湿地、右侧积水或阵风。可挑战稳住赛车、定点停车或防抱死。警报后按 S 或空格制动，A / D 修正。结束后可慢放自己的操作。成绩只保存在当前浏览器。
- [尾流超车](https://stevefcmsky-commits.github.io/PitLens/#rbr/lab/chase?lead=fer) 先按 W 跟车。提前变线，X 开关限时冲刺，800 米冲刺看首次完整超车，1,200 米反超战和 950 米守位看终点领先。900 米晚刹车需要在对手前方以不超过 145 km/h 过线。估算减阻来自单车流场采样，接触采用简化碰撞范围。
- [分段计时](https://stevefcmsky-commits.github.io/PitLens/#alp/lab/setup) 比较两段路线，保存一套参数作对照。试跑固定从 150 km/h 开始，系统控制转向，玩家用 W / S 控制踏板。可选择辅助制动。调校页车速滑条只影响静态估算。
- 键盘之外，三项都可以使用触屏或标准手柄。以上为教学模型，无法代替实车试验。驾驶过程中按 Esc 退出。

## 从源码运行

开发环境使用 Node.js 24 和 pnpm 11。仓库包含已处理的车模和流场，普通构建无需 CUDA、车队账号或 API 密钥。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

用支持 WebGL 2 的浏览器打开 [本地展厅](http://127.0.0.1:4173/)。也可以直接打开 `dist/index.html`。静态托管时请只发布 `dist/` 的内容，保留 `cars/`、`intro/` 和 `remote.html` 的相对路径。手机联机使用 HTTPS。

在试车台连接标准手柄并按任意键。左摇杆转向，右摇杆看周围，RT / R2 加速，LT / L2 制动，肩键换挡。点小地图切换综合、高速、多弯、长直道或练习场。长直道起步至少 960 米，之后接随机弯。前四种模式按路线编号向前和向后延伸，编号与模式相同就能复跑。分享试驾链接会附上路线编号和模式。每次保留前后至少 1200 米的道路，路面在 425 到 680 米之间逐渐淡出。小地图前瞻默认随车速从 300 米增至 540 米，也能固定为 300 米或 1 公里，白点间隔 100 米。弯前直道足够长时，外侧会出现 150、100、50 米距离牌。选择「救援回赛道」会把车停回附近的路线中心。「视角」可按车队保存机位前移、高度和视场角。

### 模拟驾驶与线性踏板

[进入车手视角](https://stevefcmsky-commits.github.io/PitLens/?v=45#fer/studio?driver=44&test=driver)。按住绿色或红色条的任意位置控制油门和制动力度，松手回零。手机方向盘上按住踏板为满量程，下滑减小力度。车手与工程师两端都能看到主机的实际模拟踏板值。按 W 加速，空格只制动；按住 S 或 ↓ 先刹车，停稳后再持续约 0.34 秒进入 R 倒挡（教学模拟限速 18 km/h）。触屏或手柄刹车同样可长按倒车，松开倒车踏板会自动停稳，按 W 先制动到静止再恢复前进。发车灯未熄灭、进站等状态不会挂倒挡。F 或秒表按钮进入时间冻结。方向盘回正后车身的旋转会逐渐衰减。驾驶时请留意转弯与刹车共同占用轮胎抓地力，离开柏油路面后更容易滑动。

圆点显示惯性方向，最外圈为 5 g。ERS 显示假设的 4 MJ 可用能量窗口。动力、轮胎和转向使用教学模型，直道翼和弯道翼采用不同的阻力与下压力。电机输出上限参考 [F1 公布的调整](https://www.formula1.com/en/latest/article/refinements-to-2026-f1-regulations-agreed-by-all-stakeholders.1xA0TRau0DvyId6R7oZjFv.1xA0TRau0DvyId6R7oZjFv.html)。练习场用翼位简化选择功率曲线，没有复现分站能量分区、车队控制程序、分站路面和车队胎温数据。

### 体验轮胎抓地力

- 从直道加速到 150 km/h，松油门后全力刹车。观察前轮抱死时轮速、烟迹和胎印的变化，再把刹车减到四成并轻轻打方向。轮速恢复时，转向也会恢复。
- 打开踏板条下的「制动分配」调整前轴基准。调到 65% 更容易锁前轮，调到 52% 更容易锁后轮。高速时制动力分配会向后移动，最多偏移 5 个百分点。
- 「左前、右前、左后、右后」显示模拟胎面温度，细条长度表示剩余寿命，磨损百分比显示磨损最大的轮胎。压到路肩、跑出赛道和单侧抱死会改变航向。工程师席可查看四条胎的温度和磨损。完整换胎会换上新胎，中途取消会保留原胎状态。
- [复现速度区间对照](DEVELOPING.md#驾驶模拟的校验)可查看训练场直线模拟与公开排位圈样本的差距。四轮动力学、热量与磨损使用教学参数，未获轮胎供应商或车队标定。

## 实验工坊

- [时间冻结](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/freeze) 连续行驶会交替制动、转弯和加速。暂停后出现可回看的时间轴。可在全车、V6、前制动、悬架、变速箱和底板之间切换。空格暂停，方向键步进 0.1 毫秒，按住 Shift 步进 10 毫秒。也可以从试车台点秒表，捕捉车速和车身姿态。向后播放的是从捕捉状态开始的模拟，非实测回放。分享链接在选定时刻暂停。

- [摄影棚](https://stevefcmsky-commits.github.io/PitLens/#mcl/lab/photo) 支持三种画幅、四种布光、焦距、曝光、光圈、雨幕、点选对焦和 PNG 导出。点距离读数恢复自动对焦。分享会保留当前机位。

- [双车追逐](https://stevefcmsky-commits.github.io/PitLens/#rbr/lab/chase?lead=fer) 选择前车、车距、横向错位和翼位。前车网格末段速度差按经验衰减，与后车网格单向组合。显示的是后车前方 147 个采样点的轴向动压比，无法推算实车下压力。
- [调校](https://stevefcmsky-commits.github.io/PitLens/#alp/lab/setup) 改前翼角、翼面开度、车高和刚度，再切回基准。[故障模拟](https://stevefcmsky-commits.github.io/PitLens/#mer/lab/incident) 提供自由试跑和循环演示。点「触发事故」可模拟右前翼段脱落、右前爆胎或底板触地。可调整反应时间，暂停拖动时间轴，从失效前看到完全停稳。模型包含简化的前后轴侧向力、轮胎抓地上限、制动载荷转移、方向修正与阻力。两个模式都以相同的假设质量和系数做相对比较。
- [整车装配](https://stevefcmsky-commits.github.io/PitLens/#wil/lab/build) 从生存舱开始，按依赖关系逐步装上其余十组部件，支持撤回、重演、分享装配进度。

### 联机试车

1. 电脑用在线版打开 [手机方向盘](https://stevefcmsky-commits.github.io/PitLens/#wil/lab/phone)，点「生成配对码」。手机扫码后点「连接主机」。无法扫码时，在同一站点的 [手机控制页](https://stevefcmsky-commits.github.io/PitLens/remote.html) 输入 10 位房间码。双方核对 4 位数字，在主机上确认。保持主机在前台。
2. 按住油门，拖动滑杆转向。也可让手机居中后点「启用倾斜」，允许传感器访问。变更握姿后点「回正」。电脑可以单独用 WASD 或方向键驾驶，点「座舱」进入第一视角。
3. 同一主机切到 [工程师席](https://stevefcmsky-commits.github.io/PitLens/#wil/lab/engineer) 即可显示另一个邀请，原车手保持连接。让朋友扫码或复制邀请。工程师能看模拟车速、转速、挡位、转向和踏板，选择下一套胎，发出 BOX BOX、STAY OUT、PUSH 或 LIFT & COAST。车手按「收到」确认，按「进站」自动刹停并模拟换胎。手动操作四个轮位请到展厅的进站模式。
4. 两个席位各限一台设备。普通分享链接不含控制权限。邀请仅发给信任的人，结束联机、刷新、换车或退出联机页会作废。传感器可用性受设备和浏览器权限影响。进入联机页不会自动请求麦克风。点击生成或连接才通过 PeerJS 公共服务协商，优先通过 WebRTC 传输。电脑和手机应保持网页在前台。二维码过期、换车或刷新后请重新生成。直连失败时，官方线上版会尝试通过 PitLens 站点的 HTTPS 服务转发，也可在手机点击「使用备用连接」。P2P / HTTPS 标记表示当前通道。转发延迟可能更高，网络必须能访问该站点。

转发服务按房间保留最近一次模拟状态、操作、配对状态与临时凭据摘要。结束联机会请求删除，主机 25 秒未更新则房间失效，后续创建房间时分批清理。请勿公开分享临时配对链接。独立部署说明见 [开发指南](DEVELOPING.md#手机联机)。部署在本机的 127.0.0.1 地址只适合同机测试。

## 进站换胎与座舱驾驶

- [威廉姆斯进站换胎](https://stevefcmsky-commits.github.io/PitLens/#wil/studio?test=pit) · [小红牛第一视角](https://stevefcmsky-commits.github.io/PitLens/#vca/studio?test=driver) · [阿尔派轮毂](https://stevefcmsky-commits.github.io/PitLens/#alp/parts/brakes?solo=1&layer=hub&only=1)
- 试车时按 P 自动刹停进站。选择软、中、硬胎，点「举升开始」，逐个点击各轮位，按卸轮、装轮、锁紧的顺序操作。数字键 1–4 分别控制左前、右前、左后、右后。四轮锁紧后点「落车放行」，再点「出站」。可以选择「自动演示」或在中途点「自动完成」。计时反映演示步骤和用户操作，不能用于比较真实进站成绩。中途取消将恢复旧胎。完成后当前车模在本次加载期间保留更换的轮胎。
- V 切换车手视角。赛道与 V6 的录音随模拟转速、负载、升降挡和座舱视角混音。轮胎声和烟迹由各轮的滑移、发热与耗散功率驱动。重度抱死后会留下局部磨损，重新滚动时产生周期性的路噪。录音和处理方式见[声音来源](CREDITS.md)。加速、制动、转向和翼位通过简化的弹簧阻尼模型影响俯仰、侧倾和下沉。试车台下方四角读数以毫米显示模拟压缩量，负数表示伸展。
- 前轮轴端以模型轮心、制动盘或车轮中面、制动鼓外缘定位。中央锁母和防松结构参考 [FIA C10.9](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=115)，锁止结构、销钉数量及千斤顶形状为原理示意。流程参考 [F1 进站分工](https://www.formula1.com/en/latest/article/anatomy-of-a-pit-stop-how-do-f1-teams-service-their-cars-in-less-than-two.5p9LNdd8XJdvP4mRsXoGsB)。进站电台原声的来源见 CREDITS.md。

## 试车台

在展厅点「试车台」，或从拆解页的方向盘、显示面点「试转方向盘」。[威廉姆斯整车](https://stevefcmsky-commits.github.io/PitLens/#wil/studio?test=car) · [小红牛方向盘](https://stevefcmsky-commits.github.io/PitLens/#vca/studio?test=wheel)

- 按住 W / S 加速或刹车，A / D 转向，也能用方向键或屏幕按钮。按 C 切换整车与方向盘。在方向盘近景直接拖动握把转向，松手回正。拖空白处可旋转视角。
- 用 Q / E 降挡或升挡，点「手动」恢复自动换挡。按 X 切换直道翼，Esc 退出。手机支持同时踩油门和转向。
- 点「起步挑战」或按 R 停车并回到一挡。等五盏红灯全部熄灭后踩油门。抢跑不计成绩，点成绩重试。计时从熄灯画面到油门输入，包含屏幕、浏览器与输入设备延迟。本次最佳成绩在换车或退出试车台时重置。

11 款基础车模按各队排位赛遥测中的转速与车速比估算各挡转速。加速、制动、阻力、转向和仪表画面为模拟设定，不能用于对比车队实测性能。车轮按 1/12 速度慢放。分享链接保留车型和观察模式，打开时赛车静止。

## 换车手、选站和声音

在展厅点车手姓名旁的队友缩写，或在车队对比中点车手按钮。三维车身上的车号和遥测一起切换。替代号码、字形和部分署名为近似重绘。车库缩略图仍是车队的固定预览图。

打开[上海站双车回放](https://pitlens-f1.netlify.app/#rbr/telemetry?round=china&driver=6&pair=1)，使用左上角选择器切换 20 场排位赛。切站后回到起点，保持双车对比。新分站没有当前车手时显示该队默认车手。展厅、拆解和对比以赛季常规阵容为准，默认采用日本站排位数据。荷兰和意大利两站的劳森、角田裕毅等临时替补仅在对应回放显示，并附「本站阵容」标记。离开有替补的回放后恢复上次常规阵容的分站。分享回放链接会保留分站与车手。澳大利亚、西班牙和新加坡场次有车手缺完整圈，暂未收录。相邻采样间隔不超过两秒，回放取最近记录，圈内插值结果有误差。

右上角的扬声器开关会记住静音选择。首次进入时播放 2021 摩纳哥站博塔斯的车队电台，浏览器限制自动播放时等首次交互。换胎与遥测页另有 2020 阿布扎比站里卡多的历史录音。「关于」可分别点播和查看来源。所有电台均需联网，非当前演示圈的通话。原声不可用时保持静默，风洞和试车等音效仍可离线使用。

## 座舱近景

在「部件拆解」里可以分开查看[方向盘](https://pitlens-f1.netlify.app/#rbr/parts/cockpit?solo=1&layer=wheel&only=1)、显示面、安全带和内衬。前后悬架按左侧杆件位置拆分，保留原展示网格。[威廉姆斯、哈斯、阿尔派、小红牛同屏](https://pitlens-f1.netlify.app/#wil/compare?against=haa&c=alp&d=vca&sheet=model)。从正视图比较[阿尔派拉杆](https://pitlens-f1.netlify.app/#alp/parts/front-suspension?solo=1&layer=links&only=1&view=front)和[哈斯推杆](https://pitlens-f1.netlify.app/#haa/parts/front-suspension?solo=1&layer=links&only=1&view=front)。

在「部件拆解」中选中座舱，点「铭牌特写」可从座舱内查看原模型上的铭牌。滚轮或双指缩放，点「透视」返回整车。[红牛 RB22 铭牌](https://pitlens-f1.netlify.app/#rbr/studio?view=plate)可直接打开。威廉姆斯、哈斯和阿尔派的现有模型未提供铭牌，因此不显示这个入口。铭牌是社区车模中的图案，不能作为车辆认证记录。

## 内部拆解

在[前悬架](https://pitlens-f1.netlify.app/#wil/parts/front-suspension?solo=1&split=90)中，点「摇臂与扭杆」「减振器」或「转向齿条」，再点「只看此组」。[四车同屏](https://pitlens-f1.netlify.app/#wil/compare/front-suspension?against=haa&c=alp&d=vca&sheet=model&solo=1&view=front)可对比左前悬架的斜杆方向和模型安装高度。另可查看[阿尔派储氮瓶](https://pitlens-f1.netlify.app/#alp/parts/sidepods?solo=1&layer=reservoir&only=1)和[迈凯伦中央散热器](https://pitlens-f1.netlify.app/#mcl/parts/engine-cover?solo=1&layer=auxiliary&only=1)。在「关于赛车实验室」展开「逐队对照实车照片」查看出处。

打开 [V6 内燃机](https://pitlens-f1.netlify.app/#wil/parts/v6?solo=1&split=90)，点击「慢速演示」，再点模型上的活塞或下方零件名。「只看此组」会把选中的零件放到画面中央。「全部」恢复总成。拖动「内部拆解」可连续合拢和展开。右上角分享链接会记住分组和展开程度。

打开[高压直喷](https://pitlens-f1.netlify.app/#amr/parts/v6?solo=1&layer=injection&only=1)，从斜上方可以看到两排共六个喷油器。再点「全部」查看油轨与进气室的位置关系。进气室、气门室盖按五家供应商分别示意，缸内机构仍共用原理模型。供油表压 350 bar 是规则上限。

11 款基础车模均有独立布置的[侧箱](https://pitlens-f1.netlify.app/#haa/parts/sidepods?solo=1&split=90)和[进气道](https://pitlens-f1.netlify.app/#alp/parts/engine-cover?solo=1&split=90)。内部走向按展车空间估算。红牛、阿斯顿·马丁、梅赛德斯、法拉利、凯迪拉克还可以在 V6 中单独查看中冷器。技术分析只支持冷却方式或大致布局，具体尺寸和连接由项目推测。

[变速箱对比](https://pitlens-f1.netlify.app/#wil/compare/gearbox?against=haa&c=alp&d=vca&sheet=model&solo=1)展示 20 站排位赛每挡的转速与车速之比。使用两名车手的样本，要求前后采样点同挡、无制动、油门至少 25%、车速至少 42 km/h 且转速至少 4,400 rpm。取中位数，按八挡归一化，再拟合 70 齿总数的教学齿轮对。打滑、轮胎滚动半径和主减速比也影响观测值。没有推断车队实际齿数或换挡策略。

整车自动拆开时不装入通用电机、电池、涡轮或缸内机构。在部件列表中点选这些项目可单独看原理。制动盘和卡钳也使用原理模型。

V6 的缸径、缸距、气门数量和连杆尺寸参考 [FIA 2026 技术规则 C5.1 与 C5.4](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=68)。[前制动盘](https://pitlens-f1.netlify.app/#wil/parts/brakes?solo=1&split=90)的直径、孔数及孔径参考 [Brembo 迈阿密站实例](https://www.brembo.com/en/motorsport/formula1/2026/facts-miami-2026)。通风孔排布、凸轮型线、传动比、线束、配气相位和演示速度均为教学设定，不能由此推断各车队的实装规格。

## 一分钟演示

1. 普通首页默认法拉利 SF-26 的 44 号车。在黑色起跑画面按住窄条或空格给油，松开立即断油并滑行减速，再按继续加速。进入展厅减速区后自动制动。表速来自压缩时间的驾驶模拟，不能用于比较实车加速性能。按 Esc 或点右上角直接进展厅，点「重播发车」可用当前赛车重播。已开启减少动态效果的设备和分享链接会跳过开场。进入试驾后，空格用于刹车。分享链接保留指定车型和车手。鼠标悬停或键盘聚焦圆点查看对应的部件名称，点选进入拆解。指向座舱滚轮放大。左键旋转，右键、中键或 Shift 加左键平移。手机单指旋转、双指缩放和平移。按 0 或重置图标恢复默认视角。
2. 点选法拉利的尾翼标注，拖动进度查看翻转路径。打开 FTM 排气小翼，逐站查看轮廓与申报依据。金色示意只表达已整理的几何变化。
3. 打开虚拟风洞，观察入场与车轮加速。在送风时关闭白雾，等半秒再开，观察新雾和残雾之间的空隙向车尾移动。关闭送风后，气流、动压和前轮转速逐渐降至零。再次送风，点「尾翼对比」后暂停，切换弯道与直道。青色实线表示当前翼位，黄色虚线表示另一翼位，均为同一入口高度的中轴流线。
4. 打开[红牛和法拉利尾翼对比](https://pitlens-f1.netlify.app/#fer/compare/rear-wing?against=rbr&solo=1&view=hero&wing=100&sheet=model)，拖动翼位观察中央推杆与两端转轴。点「返回整车」后可以添加到四辆，选择同一个部件或全部拆开。切换单圈、尺寸或申报页签，点击车手缩写切换队友。
5. 在遥测回放中选择两位队友，在同一分段比较速度、油门和制动。打开分享可复制当前场景链接。

## 如何打开

- 构建完成后打开 `dist/index.html`，保留同级 `cars` 目录和 `remote.html`。使用支持 WebGL 2 的浏览器。
- 公开版与离线版包含资料快照。联网检查需要本地 Python 和 curl。在仓库根目录执行 `python -m pip install -r requirements.txt`，再执行 `python -B tools/server.py --open`。按 Ctrl+C 关闭服务。
- 本地服务仅监听回环地址。页面打开且可见时，每 15 分钟检查 FIA 目录，服务端限制检查频率。识别到新版申报时验证文件、车队和行号，并写入本地缓存。解析异常保留原版，未确认的几何变化需人工复核。此过程不调用大模型，也不会把新闻自动变成车身几何。

## 数据和边界

- 11 款基础车模各有 26 组通用部件，法拉利另有排气小翼。阿尔派和哈斯由本项目按公开图像分别重建。威廉姆斯与小红牛分别改自对应社区模型。其余模型也可能与特定分站的实车有差异。切换车手时保留展车涂装，按当前分站阵容更新车号。
- 档案包含 23 份 FIA 申报、486 条记录和 37 条局部变化示意。遥测覆盖 20 场排位赛、440 个单圈，共 141,681 个样本。圈速、遥测、规则上限、估算值和运动示意有不同含义。
- 云雾和速度图来自两种翼位的三维格子玻尔兹曼模拟。粉红区域表示逆向速度，细烟与尾翼流线对照为独立的二维势流参考。速度比按低雷诺数近似缩放，未对照车队风洞，不可推断实车下压力与尾流数值。前轮转速按当前风速、模型半径和无滑移假设估算。播放速度分别为实速的 1/37.5、1/15 和 1/6，轮动和流动同步。450 km/h 是虚拟来流设定上限，400% 是相对雾量，两者均为演示参数。
- 这是独立作品集项目。完整模型出处及材料修改见 [CREDITS.md](CREDITS.md)。源码包附有 DEVELOPING.md。

## License · 许可范围

原创程序代码与开发文档采用 [MIT](LICENSE) 协议。第三方库沿用各自许可。`assets/`、`data/`、界面截图中的第三方内容、品牌标志及外链电台录音不在本项目的 MIT 授权范围内。复用时请核对 [素材署名和来源](CREDITS.md)，并保留适用的作者、来源、许可与修改说明。

The MIT license covers original code and documentation. Third-party software, vehicle models, graphics, recordings, datasets and trademarks retain their respective terms. See [credits](CREDITS.md) for attribution and modifications. This project is independent of Formula 1 and its teams.

### 体验环道

展厅试驾默认在闭合环道发车。点小地图可切换路线，或点「随机生成」比较单圈长度、弯数和最长直道。环道使用新的布局生成器，旧版编号的形状会变化，在同一版本中相同五位编号可复跑。自动量程显示全圈、分段、当前用时和本次最佳圈。300 米或 1 公里显示前方局部。切出缓冲区会取消该圈成绩，救援回路面后从下次过线恢复计时。综合、多弯、高速、长直道仍可无限行驶。

### 同一网络联机

电脑与手机连接同一可信的家庭网络。在便携版双击「启动局域网联机.cmd」或在源码构建后执行 `node tools/lan.mjs --open`（Node.js 24）。电脑在打开的页面生成配对码，手机相机扫码后点「连接主机」。多网卡可在命令末尾指定电脑的私网 IPv4。仅监听选中网卡，配对信息在内存里，关闭窗口即停止。该模式使用明文 HTTP 和滑杆转向，部分手机的倾斜传感器需要 HTTPS。访客网络隔离或主机防火墙可阻止连接。不要把局域网地址转发到公网。

### 模拟范围

故障演示和挑战均以 4 ms 步长积分，按各轮的法向载荷、转速、滑移、温度、路面和前后制动力计算减速与偏航。右侧积水按接地点先后作用；阵风随时间变化；后制动回路模拟液压衰减。定点停车采用同一车型、故障、路况下的参考制动距离。防抱死挑战允许完好的轮胎累计抱死 0.45 秒。参数供体验使用，未使用车队保密的轮胎曲线或实车事故遥测标定。双车追逐采用单独的直线攻防模型，展厅试驾提供完整闭环路线。


开场播放已确认的 5 秒红牛装配短片，之后显示上次选中的赛车；加载完成后 Esc 或「跳过」可直接结束短片。离线部署请保留 `dist/intro/`。
