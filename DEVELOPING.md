# PitLens 开发指南

日常开发请先按 [README](README.md) 构建。仓库提供 11 台车的成品 GLB、两套翼位流场和内部结构资产。后文的模型加工步骤需要自备部分原始素材、贴图缓存和 GPU 工具链，普通构建可以跳过。原始下载包与临时缓存不在仓库中。

## 发布静态网页

在干净目录运行 `pnpm install --frozen-lockfile`、`pnpm check`、`pnpm test`、`pnpm build`。部署时使用 `dist` 内的两个 HTML 和 `cars/` 中 11 个 JS 文件。GitHub Pages 使用 `gh-pages` 分支根目录时，保留空的 `.nojekyll`。避免发布开发目录、缓存或任何凭据。

用未登录的浏览器打开项目首页，进入展厅并切换车队。核对分享链接保留仓库路径，手机二维码应指向相同路径下的 `remote.html`。只在本机启动的开发站点会生成公网邀请，避免手机误连自己的回环地址。

## 按站验证

用 `node tests/rounds.mjs` 检查车手切换、分享和跨分站对比。用 `node tests/cockpit.mjs` 检查方向盘特写。车号贴图的 UV 区域记录在 `src/numbers.ts`。换车模后检查车鼻、两侧车号和姓名。座舱和左侧悬架使用原车模的局部网格。悬架使用同位置顶点划分连续杆件并按空间位置分组，测试核对每个三角形。

离线网页直接使用打包数据。重抓时运行 `python -B tools/rounds.py 11241 11249`，传入其余 OpenF1 排位赛会话编号可继续补齐。每位车手取时间靠前且取样完整的一圈，缺一名就不收录该站。检查完所有目标会话再运行 `python -B tools/pack-rounds.py`。该步骤会用本地已有的完整会话和蒙扎基准重建索引。

## 座舱遮挡检查

车模打包时由 `tools/clearance.mjs` 处理重叠的安全带、转向轴和贴花间隙。更换模型时复核座舱内壁的高度和曲率，检查实体铭牌与贴在内壁上的图案。特写坐标以车轴校准后的成品模型为准。重新打包后从驾驶员一侧和两侧斜视角检查，保持实体开关在刻度盘前方。

## 内部拆解

节点名由总成名、下划线和分组名组成。运动节点在末尾追加索引。分组、展开向量、说明和取景尺寸在 `src/inspection.ts` 维护。改变 `src/kinematics.ts` 中的几何参数后，用 `node tools/assemblies.mjs` 重建内部模型，再做构建和检查。通用原理模型只在选中对应部件时完整显示。侧箱、引擎进气和中冷器以车队代码作为节点末尾标记，按车过滤。`tools/ducts.mjs` 保存毫米截面，`tools/channels.mjs` 连接散热芯和压气机，`tools/coolers.mjs` 记录有实车资料的中冷方案。换遥测后先运行 `node tools/transmission.mjs`，再重建机构。用 `node tests/air-paths.mjs` 检查 11 辆车的内部拆解和分享入口。

## 四车对比

同一画布按每辆车的可视区域分别渲染。鼠标和触控先定位到所在区域，再将命中点作为联动相机的缩放中心。独立展示同一部件时统一取景比例。尾翼特写在模型离地 634 mm 处截取上段，端板单独计量。对比表中的包围盒来自闭翼状态的展示模型。单圈数据按样本中点分摊时间，技术申报按车队和部件筛选。

## 本地构建

已用 Node 24、pnpm 11、Edge 和可选的 Python 工具验证。以下命令在源码根目录运行。

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
node tests/smoke.mjs
node tests/compare.mjs
node tests/clearance.mjs
node tests/clearance.mjs dist/index.html webkit
node tests/inspection.mjs
node tests/inspection.mjs dist/index.html webkit
node tests/opening.mjs
node tests/bench.mjs dist/index.html --max
```

打开 `dist/index.html`。发布静态网站只需上传 `dist` 的首页、独立控制页 `remote.html` 与 11 个车辆脚本，排除缓存、原始下载和登录信息。`src/scene-link.ts` 中定义了分享地址，另行部署时一并修改。手势和按钮检查可指定目标地址，例如 `node tests/smoke.mjs https://pitlens-f1.netlify.app/`。安装与 playwright-core 匹配的 WebKit 后，命令末尾增加 `webkit` 可运行模拟手机触控检查。

可选联网服务使用 Python、curl 和 pdfplumber。

```powershell
python -m pip install -r requirements.txt
python -B -m unittest discover -s tests -p "test_*.py"
python -B tools/server.py --open
```

从干净源码运行时，依赖本机缓存原始申报 PDF 的逐页核验会跳过。更新检查的测试使用固定样例，不需要发布服务。

## 作品集可以重点展示的部分

1. **可操作的整车模型**。按车队加载一个压缩包，解码 GLB 与流场。车轮的局部转轴来自轮胎包围盒，悬架和制动钳保持固定。指针下的网格交点确定相机目标，滚轮动画按相机距离插值。可演示在座舱或轮胎上连续放大，平移后按 0 复位。
2. **交互式风洞**。云雾和速度图使用两种翼位的三维速度场。`src/transport.ts` 在浏览器按局部速度用中点法回溯并平流雾的浓度和纹理坐标。细烟与尾翼对比保留独立的二维势流解，用来定格比较。两套近似不能视为同一个求解器的结果。
3. **可追溯的升级档案**。从申报定位 PDF 页码与部件，示意和观测分开呈现。`tools/server.py` 检查文件名、日期、行号和文件摘要，保留最近可用版本。`tools/filings.py` 可从 `cache` 中的 2026 年原始 PDF 生成中间表。复核并补充双语说明后再合入 `data/archive.json`。
4. **可以复现的遥测对比**。`tools/telemetry.py` 提取 OpenF1 历史会话，`data/monza.json` 每条采样依次为相对秒数、车速、油门、制动、挡位和转速。回放按相对时间取最近采样。场景链接保留所选车队、车手、视角预设和相关参数。

## 三维流场与关风校验

- 三维结果随源码提供。仅重新生成三维数据时需要 Windows、NVIDIA 显卡和支持 CUDA 12.9 的驱动。默认只跑常规构建。下列命令重建法拉利两种翼位，最后一项也会读取粗网格用于对照。
- 计算域为左右对称半模，尺寸 10.24 × 2.88 × 2.24 m。分辨率为 256 × 72 × 56，网格边长 4 cm。车身采用静止反弹边界，地面、外侧及顶部滑移，入口定速，出口定密度。规则化 D3Q19 取格子速度 0.036，松弛时间 0.528。共 14400 步，最后 4480 步每 8 步取样，平均后按 2 × 2 × 2 降采样。浏览器使用 8 cm 速度网格，静止轮胎、对称假设、低雷诺数、薄翼片和窄缝的离散误差都会影响结果。
- 除空域匀速测试，另统计各截面平均密度乘以平均轴向速度求和的极差与入口值之比。该指标仅检查通量的一致性。法拉利弯道翼位为 0.35%。在 x 约 3.50 m、离地 0 至 1.20 m、中心线到 0.96 m 区域，细网格平均轴向速度比为 0.109，粗网格为 0.087。网格变化引起的差异大于两种翼位之差。结果只用于观察流动形态，尚未达到网格无关或实车实验验证。
- 风机关闭后对来流速度 u（m/s）积分 du/dt = −4.2 u − 0.064 u²。系数单位分别为 s⁻¹ 和 m⁻¹，均为演示设定。位移使用同一解析积分，流速与位移都遵循播放时间。能量表给出固定质量、均匀来流假设下的 (u/u₀)²，不能代表所有网格的积分能量。速度图插值两个预计算翼位，调速不重算雷诺数，局部翻涌是视觉处理。
- 可参考[格子玻尔兹曼计算示例](https://pure.hw.ac.uk/ws/portalfiles/portal/23170479/energies_11_02145.pdf)和[风道动量与能量分析](https://www.mdpi.com/1996-1073/11/7/1759)。阻力参数和示例网格由项目自行设定。

```powershell
python -m pip install --target cache/lbm-py --no-deps nvidia-cuda-nvrtc-cu12==12.9.86
node tools/flows.mjs --volume fer
node tools/flows.mjs --volume --coarse fer
python -B tools/lattice.py --coarse fer0 fer1
python -B tools/lattice.py empty fer0 fer1
node tools/pack-volume.mjs fer
pnpm build
```

## 更新资产

已处理的车模和流场都在源码中，常规构建不依赖原始下载。仅在重新处理模型时，按 CREDITS.md 获取对应原始 GLB，放入 `cache/<车队代码>.glb`。阿尔派与哈斯不需要任何下载的 GLB。运行 `node tools/livery.mjs alp haa` 后，`node tools/pack.mjs alp haa` 使用 `tools/a526.mjs` 和 `tools/vf26.mjs` 分别绘制所有车身并装配。导入器按特定模型命名和坐标约定拆分，新模型需要重新核对分组与轴心。按需运行下列步骤。

```powershell
node tools/livery.mjs
node tools/pack.mjs alp wil haa vca
node tools/flows.mjs alp wil haa vca
node tools/flows.mjs --volume alp wil haa vca
python -B tools/lattice.py alp0 alp1 wil0 wil1 haa0 haa1 vca0 vca1
node tools/pack-volume.mjs alp wil haa vca
pnpm build
node tools/thumbs.mjs
pnpm build
pnpm test
```

`tools/fw48.mjs` 负责威廉姆斯的鼻锥、侧箱和翼面轮廓，并添加进气口上唇、背鳍、支架和排气尾管。`node tools/livery.mjs wil` 只更新这台车的车身和轮圈贴图。

`tools/bodywork.mjs` 调整威廉姆斯与小红牛的外壳。`tools/cockpit.mjs` 为小红牛添加衬垫、束带及锁扣。若替换原始模型，要按新座椅曲面重新拟合。三维风洞重算需使用本文所列的 CUDA 环境。

涂装工具依赖 Chrome。生成流场和缩略图默认使用 Edge。仅灯光变化时重新生成缩略图并构建即可。内部机构单独由 `node tools/assemblies.mjs` 生成。更新后检查侧面、顶面、左右文字、转轴、翼位和近景接缝，再核对署名与授权。

## 后续优先级

- 优先以实车照片或授权尺寸复核四台车的截面、座舱和分站贴图。用固定镜位做前后对比，保留模型版本和照片来源。
- 用真实 iPhone 和中端 Android 测温升与帧时间分布，按持续负载调整体积采样层数。`tests/bench.mjs` 记录的是浏览器帧回调间隔，不能代替真机 GPU 计时。
- 将 FIA 目录检查接入定时任务，建立待审核列表。确认分站、零件和证据后再发布，记录修订及回滚点。
- 补充更细网格、滚动轮胎、风洞实测与实验不确定度对照，再考虑量化空气动力学对比。扩展遥测前先明确赛道、轮胎和工况，避免将单圈差异直接归因于零件。

### 展示姿态校对

修改装配路径后，运行 `node tools/fitting-clearance.mjs` 检查 11 辆车。脚本沿每条路径抽样，检测完工时互不相交的外部网格在途中是否发生三角面交叉。它不检查另外生成的内部零件、完工时已有交叠的网格对或采样点之间的瞬时接触。另用 `node tests/manufacture.mjs` 复核实际装配、撤销与重播。

`src/stance.ts` 记录来源网格到展示姿态的高度差。装配时将底板、导管、前悬架内端和后翼连杆一起校正，轮心留在原高度。`sourceAxle` 是装配原点，`frontAxle` 是成品的安装点。更改高度后重建受影响的整车、流场和缩略图，检查拆解视角、铭牌特写及转轴位置。`tests/geometry.test.ts` 直接解码成品检查前后胎直径、底板位置、两辆手工车的轮圈和端板。尺寸回归测试无法替代逐队对照照片。

## 车轮与工坊连续性

车轮按压缩后网格拟合胎侧斜率及轮轴。固定倾角、转向与自转分层，静止时内外两次坐标变换相消。每个轮位每隔 10 度测一次离地高度和胎侧边缘极差，检查旋转时的几何稳定性。该指标衡量本地模型的变化，不能用于评估实车装配公差。

时间冻结使用有限片段和累计曲轴相位、里程，不需要持续分配新的物理帧。事故模拟按 4 毫秒步长运行至停车。横向偏移、制动、车身姿态、碎片、火星及胎痕按同一时刻重建。故障时刻为 300 毫秒，手动触发从该点衔接自由试跑。

可运行 `node tests/continuous.mjs dist/index.html msedge` 和 `node tests/continuous.mjs dist/index.html webkit` 检查入口、时间回看、长时间分享、故障触发与停车。

## 驾驶模拟的校验

运行 `node tools/drive-envelope.mjs`。脚本线性插值相邻遥测样本的车速过线时刻，仅保留连续全油门（至少 95%）或制动标记，剔除超过 0.65 秒的采样间隔。输出是多个赛道的分位数与 11 辆车练习场直线模拟的对照。公开刹车信号不含线性力度，弯道、坡度和能量状态没有对齐。低速全力制动可能比样本更快。轮胎模型参考 [组合滑移](https://www.mathworks.com/help/vdynblks/ref/dugoffwheel2dof.html) 的思路，使用独立的经验曲线与隐式轮速积分。开度、附着力、温度、热容和磨损参数仅作教学。

## 手机联机

静态版支持 PeerJS。若要独立部署备用通道，请在自己的 Cloudflare Worker 中导入 `relay/worker.mjs` 的 `relay(request,env)`，只处理 `/api/pitlink`。绑定名为 DB 的 D1 数据库，初始化空库时应用一次 `relay/schema.sql`，对应 Drizzle 定义见 `relay/schema.ts`。将 `src/pitlink.ts` 及 Worker 的允许来源改为自己的站点并重新构建。生产环境使用 HTTPS，限制请求频率，不要记录请求正文。备用通道用短轮询交换最新操作，手动配对须核对四位数字。运行 `node tests/relay.mjs <主机站点URL> msedge cache/relay` 从屏幕二维码验证备用通道，运行 `node tests/pair-code.mjs <主机站点URL> msedge cache/pin --relay` 验证手动配对。

### 检查驾驶声、视距与抱死

```sh
node tests/drive-audio.mjs dist/index.html msedge cache/audio/msedge
node tests/skids.mjs dist/index.html msedge cache/skids/msedge
node tests/course.mjs dist/index.html webkit cache/road/webkit
```

驾驶声音检查只从页面内录制 Web Audio 混音，不读取麦克风或系统声音。输出 `drive.wav` 及加速、急刹画面。缺少 Web Audio 的测试浏览器只验证控件和降级行为。胎印检查在练习场直道测试前轮抱死、后轮滚动、松刹恢复和静止。其他车辆和小屏端请结合截图回看。

按 `CREDITS.md` 中的 Freesound 编号将来源文件解码为 24 kHz 单声道 16 位 PCM，命名为 `400130.wav`、`755999.wav`、`481668.wav`。用安装了 NumPy 和 SciPy 的 Python 运行 `python tools/drive-samples.py <录音目录>` 可重新生成五段循环素材。常规构建直接使用已处理的 `assets/drive.wav`。

### 发车与展厅

`src/launch-run.ts` 用试车台的车辆模型计算速度和挡位。长按时使用直道动力图，松开后自动完成剩余行程。为了在短片内展示升挡和制动，模拟时间有压缩。车轮和灯带使用画面时间积分的表速。相机由 `src/flyby.ts` 插值，末段的构图与展厅相机对齐。

`pnpm test` 覆盖不同刷新率、松手滑行和横竖屏相机交接。构建后用 `node tests/cinematic.mjs` 检查发车、重播和跳过，用 `node tests/showroom.mjs` 逐队检查部件标记及拆解入口。两个脚本都支持在文件名后指定 `dist/index.html webkit` 测试手机布局。标记根据当前零件包围盒查找最近的表面顶点，背向镜头的结构仍可能被其他零件遮挡。

`node tests/opening-switch.mjs` 会延迟赛车资源，逐帧检查选车期间展厅是否提前出现，并覆盖取消、重试和抵达展厅后快速改选车队的情况。用 `node tests/opening-switch.mjs dist/index.html webkit` 可以复查触屏流程。

### 入场、座舱与控制器回归

运行 `pnpm build` 后，`node tests/entry-choice.mjs` 会检查 22 席选择、访客隔离和分享链接。`node tests/mirrors.mjs` 验证放大镜面开关与发车后图像变化。`node tests/gamepad.mjs` 使用虚拟手柄生成环顾和回正截图。`node tests/steady-audio.mjs` 固定八挡转速，用离线音频上下文测量引擎声的电平波动。

`node tests/latency.mjs` 从屏幕读取二维码，用同机两个浏览器页面测量从指针事件到主机踏板显示经过 50% 的时间，包含客户端渐变，不含显示器扫描输出。可指定站点 URL、浏览器和截图目录。测试需连接信令服务。线上测试仅使用临时配对席位。

后视镜按模型的玻璃网格重建 UV。两台相机的方向和视野为驾驶辅助近似值，渲染时隐藏本车。22 车模式中对手使用弯速规划和横向避让，双车模式中对手使用与玩家相同的动力学模块。


## Opening film

The approved five-second cinematic is `assets/intro/pitlens-opening.mp4`, copied unchanged to `dist/intro/pitlens-opening.mp4` by the build. Keep the `intro/` directory alongside the HTML and `cars/` when deploying or packaging an offline copy. It plays as a brand-level RB22 introduction while the selected car loads; the saved team and driver are not changed. Escape and the touch/keyboard Skip control become available only when the showroom is ready. Deep links and reduced-motion skip the film, and missing or blocked media falls through to the normal loading state. Audio obeys the existing sound preference and browser autoplay policy. Verify the actual media and transitions with `node tests/factory-intro.mjs`.


## Precision workshop and internal inspection

The shared teaching cutaways are generated by tools/assemblies.mjs and tools/module-detail.mjs. The latter contains the ribbed cell-to-engine mounting pair with four corresponding locators/sockets, water-jacket pipework, battery monitoring/contactor junction and independent lid, and the sectioned final-drive/differential/output assembly. These are packaging and mechanism illustrations, not manufacturer CAD or measured configurations. Existing car-specific cooler and inlet geometries remain; the opposite radiator is a mirrored teaching proxy. Enter each kit via Components → Explore inside, then click a layer or use the separation slider. Whole-car assembly retains the original 11 dependency steps; in the energy store, hybrid, turbo/transmission and bodywork steps, actual inspection layers seat first on the workshop stand before the package follows the existing installed route. This is a teaching animation, not a validated factory procedure. It deliberately retains the donor exterior and does not claim internal team secrets. Run tests/precision-detail.test.ts and tests/precision-fleet.mjs to check all roster entries and the new packed geometry.

### Component guide coverage

The common component-catalogue.ts combines the bilingual guide and named physical inspection layers. The workshop operation and component selectors list ready, completed and locked packages independently of the assembly state; clicking a visible component reveals its name and description without starting installation. Inspect in Components opens the exact part or isolated layer, and Back restores the built state. Studio uses a cached kit filtered to actual mesh bounds; missing specimen layers are not offered. The rear warning-light enclosure and the illustrative LED carrier are separate named groups. Run tests/component-catalogue.test.ts, tests/component-catalogue.mjs and tests/component-catalogue-responsive.mjs for the all-roster name/description coverage, exact selection and mobile checks.

## Release acceptance

A passing build is necessary, not a visual acceptance criterion. Compare actual browser captures before and after a rendering or interaction change, using the same car, camera, track, lighting and device viewport.

- Models and materials: inspect actual scale, silhouette, surface continuity, seams, contact, specular highlights, and cockpit fit against public reference photography. Prefer legitimately licensed professionally authored geometry and real PBR scans over fabricated primitives; keep provenance and license in the repository. Do not describe approximate geometry as manufacturer CAD.
- Race visuals: inspect moving cockpit, T-Cam and external camera, day/dawn/night, rain and accumulating snow. Check tyres, coherent reflections and shadows, distant detail, barriers and track visibility. Measure frame intervals in a real 22-car race and a mobile-sized viewport; report the test configuration rather than promising universal FPS.
- Interaction: verify controls, keyboard navigation, touch landscape, pause/rewind, pit service, real lap/sector timers and a two-independent-browser multiplayer race; do not count a mock or screenshot as a successful interaction.
- Verify clean source, typecheck, all unit tests and production build, then run targeted browser regressions from the final integrated build. Preserve original team and semantic colours within the monochrome brand UI. Keep optional winter racing separate in documentation from real Grand Prix tyre regulations.

The standard is measured improvement in the delivered experience, not simply a larger feature list. New mechanics must use the same real simulation state as the instruments and multiplayer protocol.
