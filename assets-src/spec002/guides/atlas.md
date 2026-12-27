# The Iron City · Twelve room plates

The [register](room-plates.json) pairs each room’s full view with the small image taken from the same exposure. The reservations, including their original room sources, live in [additionalRenditions](../asset-manifest.json) under T131. Only the two WebPs per room enter the distribution. Keep the register and source paths on the authoring side.

## Make a proof

Use a private copy of this edition with the locked client dependencies, runtime and Playwright Chromium installed. The December 13, 2026 proof used an Apple M4 Pro on macOS 26.6.2, Node 26.13.1, Three.js r187, Chromium 159.0.8154.6 with ANGLE Metal, Blender 5.2.1 LTS, WebP 1.6.0 and libsharpyuv 0.4.2. Put `blender` and `cwebp` on PATH. Typeface metrics, antialiasing and GPU output can differ on another machine.

From the project root, use the [pinned runtime](../../../docs/evidence/spec001/runtime.md) and a fresh output directory.

```sh
parent="$(mktemp -d)"
node assets-src/spec002/guides/render-atlas.mjs "$parent/atlas"
cmp assets-src/spec002/guides/room-plates.json "$parent/atlas/assets-src/spec002/guides/room-plates.json"
for file in public/guides/iron-city/C*.webp
do
  cmp "$file" "$parent/atlas/$file" || exit 1
done
npm run test:domain -- tests/content/iron-city-room-plates.test.ts --maxWorkers=1
```

The [producer](render-atlas.mjs) reopens the original cameras in muted, background Blender through [survey-atlas.py](survey-atlas.py). It changes the resolution in memory and never saves over the sources. It then compiles [the stage](atlas-stage.mjs) in memory. Each muted browser document can fetch only its own approved model and image files. Every one must be requested. The producer checks the registered hashes, native camera, recovered sockets, cast, fittings, three painted planes and full opaque frame. It requires the same render after all visibility probes. Each 2560 × 1440 exposure supplies two independent WebP encodes with `-q 95 -m 6 -sharp_yuv` at 1280 × 720 and 320 × 180.

[Presentation inputs](atlas-poses.json) reproduce the first still shown by Continue. The [review probe](../../../docs/evidence/spec002/T131/record.mjs) observes a resize in a disposable browser, where the eleven iron rooms pass the illustrated view to their adapter. The Canopy starts at `readCanopy('span', 0)` with no prediction. The Hall draws the real held performance. [The key](atlas-key.json) supplies descriptions, landmark choices, conditional objects and proper names. [Lettering](atlas-enamel.mjs) fills the Exchange port faces, Canopy signs and Postern notice which normally use HTML. Commands, results from later play and moving indicators stay out of the lettering.

## Register a location

- `camera.anchors` contains the scene’s named empties, including travel and companion marks. The horizontal field stays at 20 m. At 64 pixels per metre the old 1200 × 540 survey spans the middle 576 rows, with 72 additional pixels above and below. For a same-camera viewport `w × h`, a full-plate point maps to `(x*w/1280, h/2 + (y-360)*w/1280)` before adding the viewport’s origin. A thumbnail divides both plate coordinates by four. Never stretch one axis.
- A prop’s `xy` is its fitted pivot after the source offset. For a pointer use `point`, a visible sample near the centre of the measured bounds. `bounds` is inclusive. `labels[].rect` and the held witness `rect` instead give left, top, width and height. `pixels` counts contributions to the 1280 × 720 scene before the permanent type and edge vignette. The test removes that object alone and requires a change of at least eight in one RGB channel. Overlapping parts, shadows and hidden surfaces make those counts unsuitable as button sizes or silhouettes.
- `doors` follows the walking routes. Six late-city exits have a named socket. A null socket means the passage has a command in play and no registered scene point. Keep a passage list. `exchangeDoors` describes five switch ports, `stations` and `observation.ends` describe three bridges and six cable ends. The two-volume edition keeps its original `future` notice. See the combined edition below for the W01 crossing. Preserve the text in `alt`, `context` and `labels`. A thumbnail works as a locator. Its small signs need text alongside them.

## Combined edition

The three-volume reader uses the [Postern supplement](../../spec007/guides/city-postern.json). Its C12 sample illustrates a service ruling. W01 requires a signed service ruling and a filed handover. IC-E3 seals the road in both directions. The two older volumes retain their own files and review history.

For a combined proof run the following in a checkout with the pinned tools. Compare all the ordinary files as above. The extra exposure uses the same fitted camera. Its lettering drives the measured sign positions in the reader. Refresh the bench register if the ordinary atlas register changes. The [verification note](../../../docs/evidence/spec007/owner-conditions/OC-E.md) records the comparisons.

```sh
parent="$(mktemp -d)"
uv run --offline assets-src/spec007/guides/render-city-sheet.py "$parent/sheet.pdf"
cmp public/guides/combined/iron-city-field-sheet.pdf "$parent/sheet.pdf"
node assets-src/spec002/guides/render-atlas.mjs "$parent/atlas" --combined
for file in public/guides/combined/iron-city/C12-*.webp src/manual/iron-city/postern-signs.json assets-src/spec007/guides/city-postern.json
do
  cmp "$file" "$parent/atlas/$file" || exit 1
done
```

## The illustrated moment

Use the picture as a dated example. The player’s own discoveries, charter, observations and verdict come from their current game. A discovery view needs to honor what is still unknown. In particular, the following details can change.

- C01 shows the E02 loan clip. C04 and C07 contain the two workplaces even before a charter is chosen. A closed job does not identify a blocked port.
- C08 shows the travellers at the right entry mark. At the left walking mark Photon hovers just above the Skywell tube. The register’s unread values do not establish a radio or desk receipt.
- C09 shows the intact VLAN 10 rehearsal with Cedar C2 selected. C2 has carrier, is alternate and discarding, and cannot forward ordinary data. No reply has been observed. PR109 and PR118 have fitted pivots but no visible sample. The prediction pin needs a prediction and the return stamp needs an observed matching reply. Consult the current six-end table for any changed topology.
- C11 shows the open, bound Span Works hearing. The Recursive’s `Two lights` hold at frame 19 replaces the hidden 3D body. The mirror is a demonstration. Both C5 and the reply are untested. Do not infer the verdict from it or promise a witness after closure. C12 follows The Quiet Crown with the local handover still waiting.

## Credit

Copyright 2026 John Capobianco and Network Quest contributors. The plates, register and notes use [CC BY 4.0](../../../LICENSE-ASSETS). The authoring scripts use Apache-2.0. Preserve the [source rights](../../../docs/evidence/spec002/source-rights.md), [notices](../../../THIRD_PARTY_NOTICES.md), [painting records](../images/scene-layers.json), attribution and changes. These Codex-assisted derivatives use the registered models and supplied paintings and add no original generation or model counts.
