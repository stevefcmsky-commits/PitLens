# Driving HUD visual direction

## References (designers' own case studies)

- [Immersive Garden — Red Bull/Citrix](https://immersive-g.com/projects/citrix-new-mobile-workforce-experience/): the designers describe a racing-led 3D layer paired with a more technical layer, and report Awwwards and FWA site awards. PitLens should prioritize the actual road/car, letting the timing, tyre and energy information support the scene rather than compete with it. Compact translucent overlays and minimal mode express that hierarchy without adding effects that would obstruct play.
- [OFF+BRAND — Lando Norris](https://www.itsoffbrand.com/our-work/lando-norris): the case shows cinematic racing imagery, dark space, strong typography and controlled vivid branding, with responsive layouts and performance cited as priorities. For PitLens, use the existing team accent only for the timing rule, meaningful sector colours, a dominant numeric clock and small aligned labels. Prefer typographic rhythm to more panel borders, motion or large decorative elements.
- [Jordan Frand — Chrome Pit Crew](https://www.jordanfrand.com/chrome-pit-crew): the producer documents an interactive racing-related experience, responsive 3D challenges and real-time standings, reporting Awwwards and FWA Site of the Day. The transferable principle is feedback specific to the task: retain actually simulated lap/sector times, live battery output and meaningful validity, with progressive disclosure through MIN mode. Do not add fake standings or ornamental numbers.

These references inform original visual decisions, not copied assets or layouts. A racing HUD must also respect glanceability and road visibility, unlike a passive marketing page. No changes to simulation data, timing semantics, rendering resolution or driving controls are required for compact presentation.

Validation: screenshot before/after at the identical 1440x883 browser viewport, plus actual drive input and sector/energy readouts in T-Cam, cockpit, portrait and landscape. Use `node tests/race-hud.mjs dist/index.html msedge cache/compact-hud` after building.
