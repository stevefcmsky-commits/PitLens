# PitLens · 素材与数据

## 车手和声音

车手名单和号码来自各站 OpenF1 记录。新增车号在展示贴图上按原有位置近似绘制。座舱与悬架的可拆层沿用下列展示模型的几何，分组、拆解距离与顺序为本项目制作。

历史电台录音由 www.formula1.com 提供，在线直连完整原声，未打包音频。开场选用 [2021 摩纳哥站 · 瓦尔特里·博塔斯](https://livetiming.formula1.com/static/2021/2021-05-23_Monaco_Grand_Prix/2021-05-23_Race/TeamRadio/VALBOT01_77_20210523_144118.mp3)，常规进站和遥测页点播选用 [2020 阿布扎比站 · 丹尼尔·里卡多](https://livetiming.formula1.com/static/2020/2020-12-13_Abu_Dhabi_Grand_Prix/2020-12-13_Race/TeamRadio/DANRIC01_3_20201213_142339.mp3)。检索参考 [MikCil 车队电台索引](https://huggingface.co/datasets/MikCil/f1-team-radio)。录音权利归原权利人，详见 [F1 使用说明](https://www.formula1.com/en/information/guidelines.4EOKE9RRqevL4niTK9kWyt)。

驾驶音效 `assets/drive.wav` 由下列录音片段加工混合。用 `tools/drive-samples.py` 校正经过麦克风时的音调变化，滤波、调整响度、重采样和交叉淡化，再由 Web Audio 根据转速、负载及轮胎滑移变调和混音。该声音设计不代表特定赛季或车队的真实车载录音。

- [Formula F1 Racing.wav](https://freesound.org/people/monkeyman535/sounds/400130/) · monkeyman535 · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Car Revving (Engine and Exhaust Mix)](https://freesound.org/people/EvanBoyerman/sounds/755999/) · EvanBoyerman · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [R03-19-Old Auto Tire Skid.wav](https://freesound.org/people/craigsmith/sounds/481668/) · craigsmith · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)

风洞、轮枪和换挡机械声由 Web Audio 合成。整车装配还使用了为本项目生成、剪辑的机械音效 `assets/assembly.wav`，与真实车队的电台录音分开。


### Opening assembly Foley

The five-second visual opening uses a 5.7-second recorded Foley bed and a 6.1-second delivered sound mix. The engine begins at 4.34 seconds; its 1.76-second tail continues into the already interactive showroom and cancels on throttle, mute or skip. Four spatially separated and continuously sustained recorded mechanisms (central hydraulic, left pneumatic, right electric carrier, rear axle tool motor) follow actual transport tracks, with prioritized contacts and longer concurrent fastener sounds. Ten additional illustrative V6 and gearbox subassembly seats use the documented 30 Hz timing map; these are educational subassemblies, not a claimed team factory assembly order. Only contact/fastener foreground receives +2.6 dB, with a linked local peak guard and a -4.5 dB narrow upper-mid cut on actual socket/ratchet sources, not on the engine or room. Socket/ratchet foregrounds have an additional 4 dB trim and wheel-gun foregrounds a 3 dB trim; other contact, travel, ambience and engine gains are unchanged. Twelve explicitly selected heavy hydraulic seating and real metal-latch closure cues receive a separate 1.9–2.2 dB bump; the screw and wheel-gun trim is preserved. Each recorded mechanical contact is placed by its first dominant 4 ms RMS-envelope peak after the per-source filtering and fades, anchored to its actual 30 Hz near-seat frame, rather than by raw source clip start. Secondary individual track contacts for the electric module, boards, exhaust, wings/endplates, ram returns, suspension and hubs are quiet separated layers. The timing report records individual track phases and measured pre-mix alignment statistics; this does not claim perceptual or manufacturer-level calibration. The finished car is briefly revealed with an illustrative turbo-hybrid sound, selected by the actual 2026 PU supplier. Five artistic envelope and resonance presets (not acoustic measurements) use the existing licensed Formula F1 Racing sample from the 2017 hybrid era. The 2026 Formula 1 [five-engine comparison](https://www.youtube.com/watch?v=Kv850vq4UcI) is linked for reference; no audio is copied from it. The earlier 2006 historical sound is retained in source history, not selected by the current opening. Rebuild the five mixes with tools/intro-foley.py SOURCE_DIRECTORY assembly-only.wav --assembly-only, then python tools/intro-power-unit.py assembly-only.wav OUTPUT_DIRECTORY; export each WAV to matching assembly-SUPPLIER.m4a using AAC 160 kbps and -16.4 dB output trim. The additional -15 dB is a single fixed mix gain calibrated against the actual showroom Space-throttle browser output (-26.5 LUFS measured on Ferrari #44). It applies to the complete opening sound, preserving all relative mechanical and engine levels. Driving audio uses one steady phase-coherent reconstruction of the recorded hybrid-era engine spectrum, with only quiet raw texture layers; this avoids unintended periodic beating. On the revised driving engine, the same launch measured -27.1 LUFS, still within 1 dB of all five opening mixes. See tools/intro-volume-match.json and tests/measure-opening-volume.mjs. The mix is an illustrative sound design, not a recording of a real current team's assembly line or engine. No music or broadcast audio is used.

- [factory workshop large room ambience loud power hum buzz machines idle1.flac](https://freesound.org/people/kyles/sounds/635533/) by kyles ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): workshop (workshop.wav).
- [scissor lifts machines up down hydraulic movements2.flac](https://freesound.org/people/kyles/sounds/637811/) by kyles ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): hydraulic lifting machinery (hydraulic.wav).
- [Motors_Linear_Actuator_Table_Lifter](https://freesound.org/people/SoundsofTheMachine/sounds/754342/) by SoundsofTheMachine ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): electric actuator (lift.wav).
- [ElectricMotor.wav](https://freesound.org/people/derjuli/sounds/824119/) by derjuli ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): electric motor (motor.wav).
- [Socket set Attach socket and tighten](https://freesound.org/people/jameswrowles/sounds/516581/) by jameswrowles ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): socket fitment and fastener operation (socket.wav).
- [Metal Latch](https://freesound.org/people/mm4wood/sounds/760626/) by mm4wood ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): locking contacts (latch.wav).
- [Tools Ratchet.wav](https://freesound.org/people/CapsLok/sounds/181634/) by CapsLok ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): recorded close-up ratchet operation (ratchet2.wav).
- [Air Tool SFX](https://freesound.org/people/MamickaBeeGames/sounds/801592/) by MamickaBeeGames ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): low-pitched tightening tool (airlow.wav).
- [Impact wrench - Chicago Pneumatic model A - Start on bench 1](https://freesound.org/people/ldezem/sounds/386315/) by ldezem ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): pneumatic tool contacting a bench (heavy.wav).
- [Pneumatic sound effect of screen printing machine](https://freesound.org/people/JappeHallunken/sounds/501304/) by JappeHallunken ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): pneumatic release (pneumatic.wav).
- [F1 BR 06 Engine Starts 4.wav](https://freesound.org/people/rfhache/sounds/44765/) by rfhache ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)): alternate historical 2006 Brazil Formula 1 engine ignition, an edited continuous excerpt from 1.13–2.57 s, softly pitch-lowered and filtered; not a recording of a current car. Derive f1catch-new.wav from the decoded f1start2.wav: ffmpeg -i f1start2.wav -af "atrim=start=1.13:end=2.57,asetpts=PTS-STARTPTS,asetrate=43200,aresample=48000,atempo=1.13,equalizer=f=2900:t=q:w=1.0:g=-3.5,bass=g=2.5:f=145:w=0.7" -ar 48000 -ac 2 -c:a pcm_s16le f1catch-new.wav. Ignition begins at 4.34 s just after landing; the controlled decay ends at 5.7 s.

The high-quality public previews were decoded to 48 kHz, 16-bit PCM. Rebuild and generate the motion/cue map using tools/intro-foley.py SOURCE_DIRECTORY OUTPUT_WAV tools/intro-foley-cues.json, then export the resulting WAV as AAC at 160 kbps with a -1.4 dB output trim. The operating sound preference, autoplay policy and Escape behaviour are unchanged.
## 展厅模型

PitLens 参考 [Alpine A526 图集](https://www.formula1.com/en/latest/article/gallery-see-all-the-angles-of-alpines-2026-f1-car.29Ovl5O6FJcTNQgwE4Fuwx)、[F1 技术解析](https://www.formula1.com/en/latest/article/the-fascinating-tech-secrets-of-the-2026-regulations-revealed-by-ferrari-and.3cMuqQXJ7RTqHvGkyV1H8t.3cMuqQXJ7RTqHvGkyV1H8t)、[Haas VF-26 车队资料](https://www.haasf1team.com/season/machine/vf-26)和[哈斯技术分析](https://www.gpblog.com/en/tech/f1-tech-inside-the-technical-solutions-shaping-the-new-haas-vf-26)独立绘制这两辆车。侧面轮廓、公开技术特征用于定位，未公开的截面与内部尺度为近似值。轮胎、管件、紧固件、座椅和操控件使用通用建模工具。方向盘的按钮与屏幕为示意。

中冷器方案参考 [Craig Scarborough 的巴林测试分析](https://motorsport.tech/formula-1/f1-testing-tech-top-5-craig-scarborough-on-the-best-2026-innovations-from-bahrain)及 [Nicolas Carpentiers 的实车照片分析](https://f1i.autojournal.fr/magazine/magazine-features/decryptage-magazine-features/images-exclusives-les-secrets-techniques-des-f1-2026-reveles/)。梅赛德斯的具体安装位置是技术作者的推断。未将同一动力单元供应商等同于同一冷却方案。[变速箱供应情况](https://www.raceteq.com/articles/2026/07/decoding-gear-ratios-and-what-mclarens-f1-gear-choice-reveals)与 [OpenF1](https://openf1.org/docs/) 的转速及车速数据用于解释相近挡位关系。

以下模型来自 Sketchfab，使用 [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。对应的作者、原模型和链接如下。

- [2026 Ferrari SF-26](https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7) · Dave Love SketchFab
- [2026 McLaren MCL40](https://sketchfab.com/3d-models/2026-mclaren-mcl40-96214ad5624f42a0861f77008f8d29e7) · Dave Love SketchFab
- [2026 Mercedes W17](https://sketchfab.com/3d-models/2026-mercedes-w17-b806f1e70aa343219e7158169549b97b) · Dave Love SketchFab
- [2026 Redbull RB22](https://sketchfab.com/3d-models/2026-redbull-rb22-0a3d24a58e0549d591a5a48c22eec383) · Dave Love SketchFab
- [2026 Aston Martin AMR26](https://sketchfab.com/3d-models/2026-aston-martin-amr26-a50d1c7bc086455c9412470d93fc3fc7) · Dave Love SketchFab
- [2026 Williams FW48](https://sketchfab.com/3d-models/2026-williams-fw48-4efa51e6d64a4192a83418f1b715c671) · Dave Love SketchFab
- [Racing Bulls 2026  Arvid Limbland](https://sketchfab.com/3d-models/racing-bulls-2026-arvid-limbland-303e8dc1b861449988c5d7fc0831de79) · ktototam9
- [2026 Audi R26](https://sketchfab.com/3d-models/2026-audi-r26-32bf228264b047669b100b0f1b8769ac) · Dave Love SketchFab
- [2026 Cadillac MAC-26](https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e) · Dave Love SketchFab

FW48 选用 23 号赛车的巴林测试外观作为参考。[威廉姆斯车队](https://www.williamsf1.com/articles/b3f51d5c-4baa-499e-a2bd-a88e24c9c371/report-bahrain-testing-w2-d1)、[阿尔本图集](https://www.alexalbon.com/articles/148f8da5-6bca-468e-acf8-b0d8e99d2b42/gallery-albono-takes-to-the-track-for-test-2)和[测试侧照](https://www.crash.net/f1/live/1044206/live-updates-f1-2026-bahrain-pre-season-testing-day-2)用于校对车鼻、进气口、侧箱、发动机罩、轮圈和涂装。基于原有社区网格调整外形，自制进气口上唇、背鳍、支架和排气尾段。图形和赞助标识为近似重绘，照片未打包。底板、座舱和后悬架保留部分威廉姆斯原展车形状。

模型经过统一坐标、按轮胎位置校正离地间隙、按 [FIA C2.3.3](https://api.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_16_-_2026-02-27.pdf#page=12) 限制展示轴距、拆分、补充轮辋或导流片、材质与贴图调整、环境遮蔽烘焙和网格压缩。部分翼面及内部机构为项目制作的运动示意。Alpine、Williams、Haas 参考[各队侧箱对照](https://www.planetf1.com/features/audi-f1-red-bull-rb22-f1-2026-sidepod-design)调整侧箱表面，重新绘制参考涂装。参考[威廉姆斯和哈斯车身分析](https://motorsport.tech/formula-1/f1-team-tech-previews-2026)、[阿尔派季前测试照](https://www.formula1.com/en/latest/article/colapinto-concedes-alpine-performance-is-tricky-to-tell-despite-very-helpful.234V15Ry9tQfN2H8Gszawb)及[小红牛进气口特写](https://www.auto-motor-und-sport.de/formel-1/racing-bulls-vcarb03-rollout-imola-airbox/)分别调整外形。小红牛和阿尔派增加了项目自制的头枕、六点式安全带和锁扣示意。几何、字体和图标会与实车存在差异。品牌、车队及赞助商标识归其权利人，素材署名不代表官方合作或背书。

环境照明来自 Sergej Majboroda 的 [Studio Small 09](https://polyhaven.com/a/studio_small_09)（Poly Haven，CC0），使用了缩小的 HDR 版本和程序生成的条形灯。

## 资料

- [FIA 文件目录](https://www.fia.com/documents/championships/fia-formula-one-world-championship-14) 中的 Car Presentation Submissions。每条升级记录提供相应的 PDF 页码。申报表用于确认车队申报的改动与目的，无法证明整场比赛都使用该部件。
- [OpenF1](https://openf1.org/) 的 [2026 排位赛数据](https://api.openf1.org/v1/sessions?year=2026&session_name=Qualifying)。按车手抽取一圈完整样本，按时间对齐车速、油门、制动信号、挡位和转速。回放中显示的制动信号不表示液压压力。
- 双语技术解读、演示几何、估算转速和流场属于本项目的整理和建模，具体出处见界面里的技术说明和原文链接。

## 软件和字体

Three.js、Meshoptimizer 解码器、fflate、PeerJS、qrcode、Lucide，以及经 Fontsource 加载的 Barlow、Barlow Condensed、IBM Plex Mono 和 Orbitron。开源许可随页面内嵌，在信息面板中可查看。构建依赖见源码包的 package.json 与 pnpm-lock.yaml。

车型和车号使用 [Tomorrow Bold Italic](https://github.com/google/fonts/tree/main/ofl/tomorrow)，界面使用 [Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) 与 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc)。英文 WOFF2 来自 Fontsource，中文字体用 `tools/ui-font.py` 按界面用字和字重裁剪。三个字体包都遵循 SIL Open Font License 1.1，完整许可在 `assets/type` 及网页内。
## 前悬架和冷却系统

前悬架参考 [PlanetF1 各队布局](https://www.planetf1.com/f1-tech/push-rod-vs-pull-rod-how-f1-teams-are-shaping-2026-suspension-strategies)、[FW48 实车分析](https://www.auto-motor-und-sport.de/formel-1/williams-fw48-technik-details-infos/)和 [Craig Scarborough 的车队分析](https://motorsport.tech/formula-1/f1-team-tech-previews-2026)。车身侧支点采自各车的展示网格，内部摇臂、扭杆、减振器和转向机构为按这些支点构建的近似结构。对比中的高度为模型坐标。

[F1i 拆罩照片](https://f1i.autojournal.fr/magazine/magazine-features/decryptage-magazine-features/images-exclusives-les-secrets-techniques-des-f1-2026-reveles/)用于定位 AMR26 转向机构、A526 气门回位系统储氮瓶及 MCL40 中央散热器。[R26 侧箱分析](https://www.planetf1.com/features/audi-r26-sidepods-f1-2026-bahrain-tech-analysis)用于校对巴林版入口。站内逐车实拍链接见「关于赛车实验室」。照片版权归原作者，未随模型分发。


## 展示姿态与轮组复核

11 辆车的干胎外径采用[梅赛德斯车队公布的 2026 规格](https://www.mercedesamgf1.com/news/what-are-the-tyre-options-for-the-2026-japanese-gp)，前轮 705 mm，后轮 710 mm。A526 和 VF-26 的轮圈外唇、装胎宽度及轮圈参考宽度依照 [FIA 技术规则 C10.7.2](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_17_-_2026-04-28.pdf#page=113) 绘制。其他九辆保留来源网格的轮圈造型。底板展示高度、轮距、车身截面和空气动力部件运动参数均为估计，未作合规认证。

A526 方向盘参考[阿尔派官方展示车近照](https://www.alpinef1.com/news/what-goes-into-making-a-formula-one-show-car-memento)。VF-26 参考[Philippe Nanchino 拍摄的奥康巴林测试方向盘](https://www.gettyimages.co.nz/detail/news-photo/steering-wheel-of-esteban-ocon-tgr-haas-f1-team-haas-vf-26-news-photo/2261639191)。展示车可能与参赛车不同，照片中看不到的背面拨片、下方旋钮及屏幕数值仅作示意。两车的进气隔板参考测试照片与模型入口，导风道和散热芯按各自车身空间拟合，未使用车队内部图纸。

车身以季前公开外形为基准。按 [Haas 车队的 VF-26 发布资料](https://www.haasf1team.com/news/tgr-haas-f1-team-reveals-vf-26-design-livery)和 [A526 季前测试照片](https://www.formula1.com/en/latest/article/colapinto-concedes-alpine-performance-is-tricky-to-tell-despite-very-helpful.234V15Ry9tQfN2H8Gszawb)分别调整进气口、发动机罩、侧箱线条和贴花。车号跟随车手切换。风洞按两辆展示模型各自的弯道及直道姿态计算，结果仅供观察趋势。

VF-26 进气口、翼面与散热百叶参考[发布图集](https://me.motorsport.com/f1/galleries/haas-launch-in-photos/11268/)。A526 的前缘附近转轴和后缘下压动作参考 [Motorsport 季前测试报道](https://www.motorsport.com/f1/news/why-alpine-is-nervous-about-its-unique-2026-f1-rear-wing-setup/10797363/)。不同分站及测试日期的外观会变化。

FW48 进气口、背鳍与侧箱参考[威廉姆斯巴林测试照片](https://www.williamsf1.com/articles/b3f51d5c-4baa-499e-a2bd-a88e24c9c371/report-bahrain-testing-w2-d1)。MCL40 鼻锥、侧箱与引擎盖参考[迈凯伦巴林测试照片](https://www.mclaren.com/racing/formula-1/2026/bahrain-pre-season-testing-1-day-2/)。两车以照片估计曲面与相对位置，测试日配置可能与其他分站不同。内部隔板、导管走向和隐藏结构为示意。风洞声音采用浏览器合成。

## V6 进气与直喷

[本田 RA626H 官方图片](https://global.honda/en/newsroom/news/2026/c260120aeng/image_download.html)用于核对外部双入口和侧面加强筋。RB22 的前部回弯、W17 的上弯入口和 MAC-26 的顶部管线参考上文拆罩照片。供应商的进气室、气门室盖分成五种教学造型。照片没有提供铸件图纸，连接尺寸与气门室盖纹路为近似表达。其余客户车没有套用厂队的中冷器。缸内机构和排气汇合路径仍为共同的原理示意。

[FIA 技术规则第 21 版 C5.9.1–2](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=72)规定供油表压不超过 350 bar，每缸最多配一个喷油器。两列油轨、喷油器角度和管接头均为教学布置，未采用车队实测供油数据。

## 发车阵列

`assets/field.glb` 从上文列出的 11 台展厅模型派生，沿用各自署名及许可。使用 `node tools/grid.mjs` 进行网格简化、纹理缩小、网格压缩和合并，供远景赛车使用。

## 高挡稳态声

`assets/steady.wav` 由 `tools/steady-load.py` 从本项目 drive.wav 中的 400130 录音片段提取频谱并重建恒定负荷声，沿用原有署名和许可。声调由模拟转速驱动，不是 2026 车队现场采录。

## Industrial assembly robot / 工业装配机械臂

The IRB 4600 visual meshes are adapted from the ROS-Industrial [ABB IRB 4600 support package](https://github.com/ros-industrial/abb/tree/45f4769d826cf3ac62a65495f2db67b78b0c81df/abb_irb4600_support), distributed under Apache-2.0. PitLens converts the geometry, modifies the materials and animation, and adds original tools and fixtures. See [the license and attribution](assets/irb4600-LICENSE.txt). ABB is not affiliated with or endorsing PitLens.


## Opening film / 开场动画

The selected-car five-second PitLens opening is rendered live using the corresponding project's illustrative car model and original authored transport/fixture animation. Its motion was developed from the project's original RB22 render; the underlying [2026 Redbull RB22](https://sketchfab.com/3d-models/2026-redbull-rb22-0a3d24a58e0549d591a5a48c22eec383) is by Dave Love SketchFab, adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The construction and internal geometry are educational approximations, not a team-approved manufacturing sequence. Mechanical field recordings edited into the opening audio are CC0: [ServoMotor.wav](https://freesound.org/people/derjuli/sounds/824121/) (derjuli), [Metal Latch](https://freesound.org/people/mm4wood/sounds/760626/) (mm4wood) and [Pneumatic sound effect of screen printing machine](https://freesound.org/people/JappeHallunken/sounds/501304/) (JappeHallunken). No music or team radio was incorporated into this opening sequence.


### A526 / Melbourne 2026 exterior reference

The Alpine A526 exterior is a hand-built visual approximation of the Melbourne race-weekend specification (March 2026), using the [official Formula 1 race-day photo](https://www.formula1.com/en/latest/article/what-the-teams-said-race-day-in-australia-2026.1uqgmKjDMHI81ZPeEgGNsr), [qualifying rear photograph](https://www.formula1.com/en/latest/article/what-the-teams-said-qualifying-in-australia-2026.1AEHjqax6Bpqhazh1MneR7), and [Alpine front-wing detail from Barcelona testing](https://es.motorsport.com/f1/news/f1-alpine-a526-sotto-allala-anteriore-tornano-i-deviatori-di-flusso/10792944/) for explicitly visible aero details and the bridged nose. These photographs are references only; neither the photos nor an external car mesh are redistributed. The [F1 technical analysis](https://www.formula1.com/en/latest/article/the-fascinating-tech-secrets-of-the-2026-regulations-revealed-by-ferrari-and.3cMuqQXJ7RTqHvGkyV1H8t) identifies front pullrod suspension and cautions that launch renders are inaccurate. The [Austrian GP update](https://www.alpinef1.com/news/austrian-grand-prix-recap) changed the nose, wing and suspension; those later details are not represented. Geometry and dimensional sections remain educational estimates (not Alpine/Mercedes CAD), and both driver variants share this exterior.

The A526's two aero-state section fields and both 256 × 72 × 56 D3Q19 volume solutions are regenerated from this actual display geometry. Volume delivery is downsampled to 128 × 36 × 28. These are educational simulations, not wind-tunnel measurements or validated race-car downforce. Reproduce with `node tools/flows.mjs alp`, `node tools/flows.mjs --volume alp`, `python tools/lattice.py alp0 alp1`, `node tools/pack-volume.mjs alp`, then `node tools/build.mjs` and `node tools/thumbs.mjs alp`.

### MCL40 H-wing mechanism (2026)

McLaren's [Italian GP engineering briefing](https://www.mclaren.com/racing/formula-1/2026/italian-grand-prix/the-briefing/) confirms the H-wing's 180° leading-edge-down rotation and central actuator (unlike Ferrari's up-and-over motion). [Formula 1's technical report](https://www.formula1.com/en/latest/article/why-mclaren-have-named-their-rotating-wing-the-h-wing.DYMNboAlZ2j5EGSLkbrbU) dates the rotating prototype to Hungary FP1 and the developed version to Monza; [McLaren's Baku briefing](https://www.mclaren.com/racing/formula-1/2026/azerbaijan-grand-prix/the-briefing/) confirms both Monza and higher-load H-wing variants, alongside the conventional high-load configuration used at Madrid. This is an illustration of the H-wing motion on the display mesh (not a circuit-specific reconstruction of every wing profile). The display pivot, central crank/rod and geometry are estimated, not team dimensions or CAD. The conventional comparison is a generic demonstration using the same wing geometry, not separately measured aerodynamics. [FIA Technical Regulations C3.11.6](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_19_-_2026-06-25.pdf#page=41) specify two fixed states and a maximum 400 ms transition; continuous sliders and slow motion in the parts/compare screens are teaching aids, not race settings. The 2D potential-flow sections and the 3D lattice velocity fields for MCL40 were regenerated from the updated two poses, rather than relabeling old regular-wing data; these are educational fields, not a manufacturer CFD result or downforce measurement. Reproduce with `node tools/flows.mjs mcl`, `node tools/flows.mjs --volume mcl`, `python tools/lattice.py mcl0 mcl1` and `node tools/pack-volume.mjs mcl`.


### Racing drivers and cockpit occupants

The simulated driver body, tailored sleeve surfaces, and procedural 2026 colourways are original project work. The current helmet is adapted from [Mint's Black Motorcycle Helmet](https://mint.gg/free-3d-models/black-motorcycle-helmet) ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), original GLB SHA-256 "2ec2a968dee8afa6e8f1c3e4706111d19eddd4396087e6ae7721590da3a4c5a3"). Its 19,262-triangle authored mesh, optical reflections, sealing details and PBR normal/roughness maps are preserved and adjusted to a narrower single-seater visor and resized to the cockpit. Reproduce with "node tools/racer-helmet.mjs <helmet.glb>". The visual proportions are informed by [Bell's 2026 F1 helmet announcement](https://www.bellracing.com/focus-on/bell-racing-maintains-its-leadership-in-formula-1-helmets-for-2026/) and [HP77 EVO-IV](https://www.bellracing.com/p/hp77-evo-iv/), not manufacturer CAD or exact driver helmet replicas. The closed-grip mesh is extracted from the authored Drive pose of [Carve's Crestlane Closed-Visor Formula Driver](https://www.getcarve.app/assets/crestlane-paddock-crew-formula-driver) ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), GLB SHA-256 `7952020956511e96d3621f0d23fa732b6937ca5ffbc2c177f5ef2bb03cd90301`); it is smoothed, scaled, recoloured, reflected, and animated about the fitted actual handwheel. Only the required geometry is redistributed; the original GLBs and texture artwork are not included. Reproduce the geometry using `node tools/racer-quality.mjs <directory containing mint.glb and carve.glb>`. Colours and numbers are based on the [FIA 2026 media kit](https://www.fia.com/sites/default/files/media_kit_2026_gb_03.06_1.pdf#page=30), [Sky Sport's collection of 2026 team helmet announcements](https://sport.sky.it/formula-1/2026/01/19/f1-2026-caschi-piloti), and [PlanetF1's helmet references](https://www.planetf1.com/news/f1-driver-helmets-2026-season). No third-party helmet artwork, biometric scan, sponsor reproduction or manufacturer CAD is redistributed. Fits are measured on the displayed wheel meshes; designs are illustrative, not exact team-specific equipment specifications.

### Race experience design references

[Slipstream](https://slipstream.ryanchoong.com/) was reviewed for race staging, natural lighting and environmental presentation. [OpenRacer](https://github.com/WeArtStudioNL/openracer-agent-port) and [RacingOS](https://github.com/sergioneo/racingos) were reviewed for racing-line, braking and traffic-planning concepts. No code, geometry, images or assets from those projects are redistributed. The APEXFORM controllers, scene geometry, materials and weather logic are independently implemented.
