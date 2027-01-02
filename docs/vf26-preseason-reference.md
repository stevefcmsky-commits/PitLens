# VF-26 early-track exterior study

The original VF-26 was a launch-illustration-based display reconstruction. This revision independently rebuilds its front nose, three-element front wing, pylon, diveplane and curved endplate, sidepod inlet/undercut, upper cowl/fin, rear wing and several brackets from actual 2026 testing photos. It is a **photo-informed educational approximation**, not Haas CAD and not a scrutineering-compliant 3D model. Different camera poses, steering angles, load and ride-height changes make photos unsuitable for exact dimensions.

## Primary photographs

- [Bahrain week 1, day 1](https://www.haasf1team.com/news/2026-bahrain-pre-season-testing-week-1-day-1-recap) — track side view, Esteban Ocon, 11 Feb 2026.
- [Bahrain week 1, day 3](https://www.haasf1team.com/news/2026-bahrain-pre-season-testing-week-1-day-3-recap) — opposite side, 13 Feb 2026.
- [Bahrain week 2, day 2](https://www.haasf1team.com/news/2026-bahrain-pre-season-testing-week-2-day-2-recap) — low-angle front, 19 Feb 2026.
- [Barcelona shakedown running day 2](https://www.haasf1team.com/news/2026-shakedown-week-running-day-2-recap) — detailed front-three-quarter view, Ollie Bearman, 28 Jan 2026.
- [Barcelona shakedown running day 3](https://www.haasf1team.com/news/2026-shakedown-week-running-day-3-recap) — near axial front, 30 Jan 2026.
- [VF-26 technical specifications](https://www.haasf1team.com/season/machine/vf-26).
- [FIA 2026 Technical Regulations, Issue 15 (Dec 10, 2025)](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_15_-_2025-12-10_0.pdf). The model depicts multiple wing profiles and pylons, but is not an exact reading of every regulated reference volume.

Photos are only private study references. No photograph, image-based texture extraction, third-party racing-game mesh, or new donor model is redistributed. The hand-drawn atlas and mesh generators remain source-reproducible.

## Shape constraints and observations

- Both side photos were visually registered using the tyre centers, not the painted silhouette. Approximate projected wheelbase to visible tyre diameter is 4.5–4.8 due to perspective; the original model's physical 3.39 m wheelbase and 705/710 mm rolling diameters are retained as the assembly/physics datum. The photos' apparent front overhang differs by camera, so it is not a measured model dimension.
- A near-frontal view shows the nose tip is narrower than the shoulder, and is roughly 12–15% of the displayed front wing width. The model has a rounded blunt section at the tip, much deeper and broader upstream, separately textured black cheeks and a thin red perimeter. Both driver numbers still use the original live number mapping.
- The three front wing profiles are swept, with narrow actual slots and separate left/right moving halves clear of the nose. A darker fixed profile, twin pylons, shaped thin endplate skin with sealed edges, local diveplane and outwash curl replace the large flat endplates and single visually continuous scoop.
- The horizontal letterbox sidepod inlet, lower cutout and coke-bottle taper are formed by a continuous curved skin; the engine fin descends progressively to the rear rather than ending in a tall rectangular slab. The source photos clearly show a thinner raised rear flap, an exposed slot and a tapered support outline.
- Existing wheel centers, group names, suspension inboard pickups and teaching internal attachment positions are preserved. The model geometry changes are not claims of Ferrari powertrain detail or race performance.

## Regenerate

`node tools/livery.mjs haa` (or `node tools/vf26-livery.mjs` if the prior Haas atlas and instrument textures already exist), then `node tools/pack.mjs haa`. Recompute `node tools/flows.mjs haa`, `node tools/flows.mjs --volume haa`, `python -B tools/lattice.py haa0 haa1` and `node tools/pack-volume.mjs haa` with the documented CUDA dependencies, then `node tools/build.mjs` and optionally update thumbnails using `node tools/thumbs.mjs`.

See `tests/vf26-track.test.ts` for shape, naming and dedicated cheek-UV checks and `tests/vf26-browser.mjs` for actual driver selection, full opening, exploded-view isolation and package fitting.
