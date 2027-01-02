# Precision UI design pass

The existing showroom already gives the car visual priority; its layout, lighting,
controls and animation have not been changed. This pass applies the same visual
discipline to the engineering workspace and is deliberately CSS-only.

Reference studies:
- [Immersive Garden: Red Bull and Citrix](https://immersive-g.com/projects/citrix-new-mobile-workforce-experience/): the studio documents a dual-layer experience with racing intensity above and darker engineering content below, and reports Awwwards/FWA SOTD/SOTM awards. PitLens separates the car viewport from a restrained, matte information rail instead of adding decorative layers over the model.
- [OFF+BRAND: Lando Norris](https://www.itsoffbrand.com/our-work/lando-norris): the studio documents an award-winning responsive visual language built on bold type, responsive motion and fast loading. PitLens uses its own existing fonts for strong headings and rapid scanning; no new resources or animation loops.
- [Jordan Frand: Chrome Pit Crew](https://www.jordanfrand.com/chrome-pit-crew): the producer documents an award-winning 3D reaction game with a live standings board. PitLens keeps numerical readouts and experiment controls clear, with consistent active states and data accents.

Original application: matte graphite information rails, one angled team-color
title marker, condensed section hierarchy, flatter tabs, high-contrast numeric
readouts, cyan reserved for wind data and green for A/B result comparison. No
third-party asset, CSS or layout was copied. All actual data and controls are
unchanged. Reduced-motion preferences remain honored and mobile view sizes are
preserved.
