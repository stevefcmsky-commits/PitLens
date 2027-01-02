# PitLens · F1 Engineering Lab

PitLens is an open-source, interactive Formula 1 engineering lab built around the 2026 season. Explore how race cars are designed, upgraded and driven through interactive 3D models, virtual aerodynamics, FIA technical records, real qualifying telemetry and hands-on driving experiments.

[**Launch PitLens**](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?lang=en) · [Full experience](https://stevefcmsky-commits.github.io/PitLens/) · [User guide (Chinese)](GUIDE.md) · [Developer guide (Chinese)](DEVELOPING.md)

[![Ferrari SF-26 No. 44 in the PitLens 3D showroom](docs/showroom.jpg)](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&lang=en)

**11 teams · 22 selectable cars (11 base 3D models) · 26 common component assemblies · 20 qualifying rounds · 440 recorded laps**

## Core features

| Module | What you can explore |
| --- | --- |
| [**3D cars and mechanical teardown**](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&lang=en) | Rotate, zoom and animate exploded assemblies to examine active front and rear wings, suspension, floor, hybrid V6, gearbox, brakes and cooling systems. |
| [**Virtual wind tunnel**](https://stevefcmsky-commits.github.io/PitLens/#fer/wind?lang=en) | Adjust airspeed and compare cornering and straight-line wing configurations. Visualise airflow, separation and wake with smoke and velocity fields generated from precomputed lattice Boltzmann simulations. |
| [**FIA upgrade archive**](https://stevefcmsky-commits.github.io/PitLens/#fer/evo?lang=en) | Trace development across the season through 486 records from 23 FIA car presentation submissions, linked to components, illustrated changes and original PDF pages. |
| [**Team comparison**](https://stevefcmsky-commits.github.io/PitLens/#fer/compare/rear-wing?against=rbr&solo=1&view=hero&wing=100&sheet=model&lang=en) | Compare up to four cars with synchronised camera views, individual components, model dimensions, active wing mechanisms, lap times and technical submissions. |
| [**Qualifying telemetry**](https://stevefcmsky-commits.github.io/PitLens/#fer/telemetry?round=china&driver=44&pair=1&lang=en) | Replay 440 recorded laps from 20 rounds using 141,681 OpenF1 samples. Compare sector times, speed, throttle, braking, gear, engine RPM and lap-time differences. |
| [**Driving and race simulation**](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?driver=44&test=driver&course=circuit&seed=12345&duel=sport&against=rbr&grid=1&slot=1&lang=en) | Drive from the cockpit with live mirrors, reproducible procedurally generated circuits and 22-car grid starts. Experiment with four-wheel grip, load transfer, brake bias, tyre temperature and wear, active rear-wing modes and ERS. |
| [**Engineering workshop**](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/freeze?lang=en) | Freeze time and inspect mechanisms, practise slipstream overtaking, tune the car, recover from simulated failures, assemble components, perform pit stops and use a virtual photo studio. Connect a phone as a controller or collaborate from separate driver and engineer stations. |

| V6 power unit teardown | First-person cockpit driving |
| --- | --- |
| ![Exploded V6 mechanical assembly](docs/exploded.jpg) | ![Driver cockpit and circuit](docs/track.jpg) |

## Try it yourself

- [Ferrari rear-wing teardown](https://stevefcmsky-commits.github.io/PitLens/#fer/parts/rear-wing?solo=1&split=90&lang=en): inspect the active wing and linkage mechanisms.
- [Shanghai qualifying replay](https://stevefcmsky-commits.github.io/PitLens/#fer/telemetry?round=china&driver=44&pair=1&lang=en): compare Hamilton and Leclerc's inputs and sector performance.
- [Incident recovery](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/incident?lang=en): practise braking, steering corrections and controlled stops in varied conditions.
- [Pit stop](https://stevefcmsky-commits.github.io/PitLens/#fer/studio?test=pit&lang=en) · [Phone controller](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/phone?lang=en) · [Engineer station](https://stevefcmsky-commits.github.io/PitLens/#fer/lab/engineer?lang=en).

Shareable scene links preserve vehicle, driver, viewing mode and experiment settings. Keyboard, touch and standard gamepad controls are supported. See the [user guide](GUIDE.md) for device pairing requirements.

## Technical implementation

- **Frontend and rendering:** TypeScript, Three.js and WebGL 2, with on-demand vehicle asset loading.
- **Engineering models:** Parametric mechanisms, separate two-dimensional potential-flow references and precomputed three-dimensional flow fields. Python handles offline data processing and CUDA accelerates the flow-field computation.
- **Vehicle simulation and interaction:** Simplified four-wheel dynamics, tyre slip, temperature and wear, procedural circuits, opponent path planning, and cross-device controls via WebRTC and PeerJS.
- **Data and validation:** Historical qualifying data from OpenF1, public FIA submissions and technical regulations, with unit and browser regression tests covering models, interactions and scene links.

## Run from source

Requires Node.js 24, pnpm 11 and a WebGL 2-capable browser. Processed car models and flow fields are included. A standard build does not require CUDA, team accounts or API keys.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/), or open `dist/index.html` directly with `cars/`, `intro/` and `remote.html` kept alongside it. See [DEVELOPING.md](DEVELOPING.md) for build, asset processing, multiplayer deployment and validation details.

## Data sources, model limitations and licensing

PitLens is an independent educational and portfolio project, unaffiliated with Formula 1, the FIA or any team. Historical telemetry and published technical submissions are source data; the internal geometry, flow fields, vehicle dynamics and incident simulations are educational approximations, not validated against team measurements. They must not be used to infer exact real-world performance or proprietary specifications.

Original project code and developer documentation are licensed under the [MIT License](LICENSE). Third-party models, textures, datasets, photographs, recordings and trademarks retain their respective terms. See [CREDITS.md](CREDITS.md) for sources, attribution, licences and modifications.

## Interactive steering-wheel guide

The guide uses surveyed front-view coordinates from the eleven existing 3D wheel meshes (shared by their two driver variants); the clickable areas rotate with the steering wheel and a control list is available for small screens. Model markings are treated as visual references, not verified team-specific switch maps.

The teaching bench implements real actions for the shift paddles, front/rear brake bias, neutral, illustrative 80 km/h pit limiter, explicit boost/overtake input and the marked display selector. The LCD can show engine, energy and brake values. It does **not** emulate proprietary ECU mappings: other inputs show independent button, rotary or request states. Team markings and configurations remain approximate.

General references: [Mercedes-AMG F1's steering-wheel explanation](https://www.mercedesamgf1.com/news/how-does-an-f1-steering-wheel-work) and [Formula 1 glossary](https://www.formula1.com/en/latest/article/f1-glossary-a-e.1MFONigMlQSbSQtpP7YCy2).
