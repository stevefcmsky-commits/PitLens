# PitLens · F1 赛车技术实验室

基于 2026 赛季的开源、交互式 F1 工程实验室。通过可拆解的 3D 赛车、虚拟风洞、FIA 技术档案、真实排位赛遥测与驾驶实验，探索赛车如何设计、升级，以及不同技术如何影响赛道表现。

[**进入在线实验室**](https://stevefcmsky-commits.github.io/PitLens/) · [English](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?lang=en) · [使用指南](GUIDE.md) · [开发指南](DEVELOPING.md)

[![PitLens 法拉利 SF-26 44 号赛车展厅，真实网页截图](docs/showroom.jpg)](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44)

**11 支车队 · 22 辆可选车手赛车（11 款基础 3D 车模） · 26 组通用部件 · 20 场排位赛 · 440 个单圈**

## 核心功能

| 模块 | 可以探索什么 |
| --- | --- |
| [**3D 赛车与技术拆解**](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44) | 可旋转、放大、变换视角与连续爆炸拆解；查看主动前后翼、悬架、底板、混合动力 V6、变速箱、制动和冷却系统的结构与运动。 |
| [**虚拟风洞**](https://stevefcmsky-commits.github.io/PitLens/#fer/wind) | 调节风速、切换弯道翼与直道翼，通过三维流场、烟雾和速度图观察气流、分离和尾流；流场由预计算的格子玻尔兹曼模拟提供。 |
| [**FIA 升级档案**](https://stevefcmsky-commits.github.io/PitLens/#fer/evo) | 将 23 份 FIA 赛车技术申报中的 486 条记录与车身部件、局部变化示意和原始 PDF 页码关联，追溯各站升级的技术依据。 |
| [**车队对比**](https://stevefcmsky-commits.github.io/PitLens/#fer/compare/rear-wing?against=rbr&solo=1&view=hero&wing=100&sheet=model) | 最多四辆赛车同屏联动视角，对照同一部件、展示模型尺寸、主动尾翼运动、圈速与技术申报。 |
| [**排位赛遥测**](https://stevefcmsky-commits.github.io/PitLens/#fer/telemetry?round=china&driver=44&pair=1) | 基于 OpenF1 公开数据，回放 20 站共 440 个单圈、141,681 个样本；对齐分段，比较车速、油门、制动、挡位、转速和圈速差。 |
| [**驾驶与比赛模拟**](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=1) | 第一视角座舱、实时后视镜、可复跑的程序生成赛道、22 车发车与对决；体验四轮抓地、载荷转移、制动分配、轮胎温度与磨损、直道翼及 ERS。 |
| [**综合实验工坊**](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/freeze) | 时间冻结与机构慢放、尾流超车、赛车调校、故障救车、整车装配、进站换胎及摄影棚；还支持手机方向盘和车手—工程师双席协作。 |

| V6 动力单元拆解 | 第一视角驾驶 |
| --- | --- |
| ![V6 内部机构与爆炸视图](docs/exploded.jpg) | ![驾驶员座舱与赛道](docs/track.jpg) |

## 直接体验

- [法拉利尾翼拆解](https://stevefcmsky-commits.github.io/PitLens/#fer/parts/rear-wing?solo=1&split=90)：观察主动翼面与连杆机构。
- [上海站双车排位回放](https://stevefcmsky-commits.github.io/PitLens/#fer/telemetry?round=china&driver=44&pair=1)：比较 Hamilton 和 Leclerc 的操作与分段表现。
- [极限救车](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/incident)：在干地、湿地或故障条件下练习制动、纠偏和停车。
- [进站换胎](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?test=pit) · [手机方向盘](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/phone) · [工程师席](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/engineer)。

场景可通过链接分享，保留车型、车手、观察模式与实验参数。支持键盘、触屏和标准手柄；联机模式的具体条件详见[使用指南](GUIDE.md)。

## 技术实现

- **前端与渲染：** TypeScript、Three.js、WebGL 2，按车型加载 3D 资源。
- **工程模型：** 参数化机构、独立二维势流参考与预计算三维流场；Python 用于离线数据处理，CUDA 用于三维流场计算。
- **车辆仿真与交互：** 简化四轮动力学、轮胎滑移、热量与磨损、赛道生成及对手路径规划；通过 WebRTC / PeerJS 支持跨设备控制。
- **数据与验证：** OpenF1 历史排位数据、FIA 公开申报与技术规则；单元测试和浏览器回归测试覆盖模型、交互和场景链接等功能。

## 从源码运行

需要 Node.js 24、pnpm 11 和支持 WebGL 2 的浏览器。仓库内含已处理的车模与流场，常规构建无需 CUDA、车队账户或 API 密钥。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)，或直接打开 `dist/index.html`，保留 `cars/` 与 `remote.html`。详细构建、资产处理、联机部署和校验流程见 [DEVELOPING.md](DEVELOPING.md)。

## 数据来源与模型边界

PitLens 是独立的教学与作品集项目，与 Formula 1、FIA 或各车队无官方关联。真实遥测与公开技术申报是数据来源；车模内部结构、流场、车辆动力学与故障演示包含教学近似，未获得车队实测标定，不能用于推断真实赛车的精确性能或内部规格。

原创程序代码与开发文档采用 [MIT 许可证](LICENSE)。第三方模型、贴图、数据、照片、录音和商标不在本项目 MIT 授权范围内；复用请核对 [CREDITS.md](CREDITS.md) 中的来源、许可与署名。

## English

**PitLens** is an independent, open-source, bilingual F1 engineering lab for the 2026 season. Explore 22 selectable driver cars across 11 teams, interactive 3D mechanical assemblies, active aerodynamics and virtual wind tunnels, traceable FIA upgrade records, four-car comparisons, and real qualifying telemetry from 20 rounds. Experiment with four-wheel driving dynamics, race starts, tyre management, incident recovery, pit stops and driver–engineer collaboration.

[Launch PitLens in English](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?lang=en). Internal geometry and simulated behaviour are educational approximations, not team-validated engineering data. Original code and developer documentation are MIT-licensed; third-party assets and data retain their respective terms ([credits](CREDITS.md)).
