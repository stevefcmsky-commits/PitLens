# APEXFORM — F1 Engineering Lab

**Form, shaped by velocity.**

APEXFORM is an independent, open-source interactive Formula 1 engineering playground built around the 2026 season. Look inside the car, follow its airflow and real qualifying data, then drive it yourself — or race a friend on a circuit you designed.

[**Launch APEXFORM**](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?lang=en) · [Full experience](https://stevefcmsky-commits.github.io/PitLens/) · [User guide](GUIDE.md) · [Developer guide](DEVELOPING.md)

[![Ferrari SF-26 No. 44 in the 3D showroom](docs/showroom.jpg)](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&lang=en)

**11 teams · 22 selectable driver cars (11 base 3D models) · 26 common component assemblies plus the Ferrari-specific FTM · 20 qualifying rounds · 440 recorded laps**

## Explore, engineer, race

### 01 / Explore the machine

| Experience | Inside the experience |
| --- | --- |
| [3D showroom and technical tour](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&lang=en) | Interactive 360° car inspection, team and driver selection with rolling drive-out/drive-in transitions, cinematic assembly opening, guided camera chapters, direct interactive steering-wheel access and independent component views. Clean slick-rubber material and the line-led APEXFORM presentation are used throughout the fleet. |
| [Component teardown](https://stevefcmsky-commits.github.io/PitLens/#fer/parts/rear-wing?solo=1&split=90&lang=en) | Exploded and isolated assemblies with component names, descriptions, internal subassemblies, interactive steering-wheel controls and variable-speed mechanisms: V6, gearbox, suspension, brakes, cooling, floor and active wings. |
| [Virtual wind tunnel](https://stevefcmsky-commits.github.io/PitLens/#fer/wind?lang=en) | Adjustable airspeed, volumetric smoke, streamlines, numerical velocity fields, measurement charts, and active-wing configuration comparison. |
| [Assembly workshop](https://stevefcmsky-commits.github.io/PitLens/#wil/lab/build?lang=en) | Build the car in stages and explore the relationship between its mechanical systems. |

### 02 / Learn from engineering and data

| Experience | Inside the experience |
| --- | --- |
| [FIA upgrade archive](https://stevefcmsky-commits.github.io/PitLens/#fer/evo?lang=en) | 486 technical records from 23 FIA car presentation submissions, linked to illustrated changes, relevant components and original PDF pages. |
| [Team comparison](https://stevefcmsky-commits.github.io/PitLens/#fer/compare/rear-wing?against=rbr&solo=1&view=hero&wing=100&sheet=model&lang=en) | Compare up to four cars with synchronised cameras, individual components, model dimensions, active-wing mechanisms, lap times and technical submissions. |
| [Qualifying telemetry](https://stevefcmsky-commits.github.io/PitLens/#fer/telemetry?round=china&driver=44&pair=1&lang=en) | Replay 440 recorded laps and 141,681 OpenF1 samples from 20 rounds; examine sector times, speed, throttle, braking, gear, engine RPM and lap-time differences. |
| [Setup workbench](https://stevefcmsky-commits.github.io/PitLens/#alp/lab/setup?lang=en) | Pin an A/B setup, change aerodynamic and mechanical settings, compare repeatable simulated runs on three route types, and inspect speed, delta and clearance curves. |
| [Failure and recovery](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/incident?lang=en) | Seven simulated fault scenarios with independently moving debris, rigid-body contact, drag, gravity, recovery controls and replay. |
| [Photo workshop](https://stevefcmsky-commits.github.io/PitLens/#mcl/lab/photo?lang=en) | Curated camera compositions, adjustable lighting and lenses, rain with growing puddles and retained bodywork droplets, adjustable rain and snowfall intensity, progressive surface deposits, upward-facing body snow with shallow geometric thickness, PNG export and four-view reference boards. |

### 03 / Get behind the wheel

| Experience | Inside the experience |
| --- | --- |
| [Driving simulator](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&lang=en) | Cockpit with articulated hands and 22 reference-inspired driver helmet variants, T-Cam and smoothed exterior follow views; live speed, gear, revs, ERS, automatic active-wing status (manual override available), tyre telemetry, floating circuit map, sector timing and personal-best comparisons. Four-wheel grip, load transfer, tyre slip and wear, brake bias, physical track barriers, selectable or randomized weather and time of day, independently adjustable rain/snow intensity, progressive track snow and weather-dependent grip, and timed in-race tyre service. |
| [22-car grid challenge](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=1&lang=en) | Choose 1–10 laps, starting position and skill on procedural or custom circuits; race 21 simulated opponents, with lap completion, classification, overtaking, defending, energy management, and AI tyre wear and timed pit-strategy decisions. Races enter immersive fullscreen automatically and use the shared live circular speed, RPM and ERS instrument; pause, restart or rewind approximately five seconds of actual simulation state in offline AI races. |
| [Two-car pursuit](https://stevefcmsky-commits.github.io/PitLens/#rbr/lab/chase?lead=fer&lang=en) | Follow another car, explore slipstream effects and practise racecraft using the driving physics. |
| [Online head-to-head](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/online?lang=en) | Invite a second human player and choose separate drivers on the same or different teams, a human-only duel or a mixed grid with 6 or 20 AI, 1–10 laps, procedural or custom circuits, shared weather, precipitation strength, starting tyre and start time, and equalized or qualifying-reference performance. The room host synchronizes the AI field, race start, tyre status and classification. A live circular instrument displays RPM, ERS and pedal inputs; online races cannot be paused or rewound. Team points are awarded only once the simulated field is classified. |
| [Pit stop](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?test=pit&lang=en) and steering-wheel trainer | Interactive tyre service for slick, intermediate, full wet and optional studded snow tyres, plus practical wheel-control missions (pit limiter, shifting, braking and energy deployment). |
| [Phone controller](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/phone?lang=en) and [engineer station](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/engineer?lang=en) | Connect a separate device to operate the car or act as the race engineer. |

| V6 mechanical teardown | In-car driving |
| --- | --- |
| ![Exploded V6 mechanical assembly](docs/exploded.jpg) | ![Driver cockpit and circuit](docs/track.jpg) |

## Controls and connectivity

- Desktop: keyboard, mouse and compatible gamepad or wheel input with calibration.
- Automatic active aerodynamics: X manually overrides the track-aware straight-mode wing, Shift+X toggles automatic management. Escape or gamepad Start opens the offline race menu; online races remain live.
- Mobile: responsive portrait and landscape controls, optional calibrated tilt steering (off by default), with touch steering available as a fallback.
- Online races: two human players with optional AI field, invitation links, PeerJS/WebRTC and relay or manual connection options. Custom circuit definitions are shared between players; the rival is non-contact to avoid unreliable latency-dependent collisions. This is a private peer racing mode, not a public matchmaking service or an esports anti-cheat server. Connection quality depends on the devices and networks.
- Shareable scene links preserve vehicle, driver, viewing mode and experiment settings.

## Technical implementation

- **Rendering:** TypeScript, Three.js and WebGL 2; on-demand vehicle assets, real-time mechanical animation, outdoor environment radiance, dynamic race shadows and local floodlight highlights, physically informed wet surfaces, CC0 photoscanned track asphalt and architectural PBR materials, instanced spectators and detailed grandstands, fitted driver meshes using documented CC0 authored helmet geometry and material maps, and telemetry-driven rubber finishes that preserve original tyre markings and clean showroom surfaces.
- **Aerodynamics:** precomputed three-dimensional lattice Boltzmann flow fields, two-dimensional potential-flow references and volume rendering; Python and CUDA support offline data processing.
- **Simulation:** simplified four-wheel vehicle dynamics, tyre slip, thermal wear and wet-surface grip models, procedural/custom circuits, opponent path planning, brake-pressure assistance, rigid-body debris and measured lap timing.
- **Connectivity:** WebRTC, PeerJS and an existing HTTPS relay for cross-device interaction; client-side race state interpolation and clock synchronisation.
- **Validation:** unit tests and browser regression tests for models, physics, timing, controls and scene links. Mobile motion-sensor behaviour is tested with simulated sensor events; physical device and cross-network results may vary.

## Run from source

Requires Node.js 24, pnpm 11 and a WebGL 2-capable browser. Processed car models and flow fields are included. A standard build does not require CUDA, team accounts or API keys.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) or open `dist/index.html` directly with `cars/`, `intro/` and `remote.html` kept alongside it. Device sensors and online transport may require a secure origin. See [DEVELOPING.md](DEVELOPING.md) for development details.

## Data, limitations and licensing

APEXFORM (formerly PitLens) is an independent educational and portfolio project, unaffiliated with Formula 1, the FIA or any team. Historical qualifying telemetry and public FIA submissions are source data. Internal geometry, flow fields, vehicle dynamics, engine sound models and incident simulations are educational approximations, not proprietary team data or validated predictions of real-world performance. Weather accumulation and tyre crossover are illustrative models. Optional snowfall and studded snow tyres are a non-regulation simulation extension, inspired by historical F1 show runs on snow rather than official Grand Prix tyre rules; see [Pirelli’s ice demonstration](https://www.pirelli.com/global/en-ww/race/racingspot/formula-1/on-the-limit-of-control-max-verstappen-drives-a-formula-1-car-on-ice-53681/). The circuit service area is a simplified marked strip rather than a measured real pit lane. Circuits and scenery are procedural approximations. The AI uses deterministic curvature, traffic, wet-grip and pit-planning logic; it is not a neural model or a full four-wheel physics solve for every opponent. Low-detail field tyres may retain base texture markings even when strategy state changes. Qualifying-reference performance uses normalized median qualifying pace from the bundled rounds; it does not claim measured engine power or real race pace. Steering-wheel markings are visual references; the trainer does not emulate team-specific ECU mappings.

Original project code and developer documentation are licensed under the [MIT License](LICENSE). Third-party models, textures, datasets, images, audio and trademarks retain their respective terms. See [CREDITS.md](CREDITS.md) for sources, attribution, licences and modifications. The repository and public URL retain their original PitLens slug for compatibility.
