# Canopy on the raised walk

December 12, 2026 · Assignment 104 · `codex/104-T062` · [IC-T062](../../../../specs/002-data-link-iron-city/plan.md) · US3 · IC-MEDIA, IC-ACCESS, IC-PERF · IC-A03, IC-A07, IC-A08.

[Matched game views and independent checks](comparison/README.md) · [Editable source, attribution and export instructions](../../../../assets-src/spec002/rooms/C09/README.md) · [Camera tests](../../../../tests/presentation/canopy-scene.test.ts) · [Hardware run](metal.json) · [Software run](swiftshader.json).

## The player’s view

I started at `d382dcd4df2300022f8aa024c8ab332f358366ed`, after [T005 source rights](../source-rights.md), [T055 G2](../gates.md) and [T059 controls](../T059/verification.md). The game resumed a synthetic four-objective save in C09 with no crew signed. In the intact VLAN 10 rehearsal, Look targets Cedar C2 at step 0 of 4. A solid amber conductor shows that the physical link is up. The quiet span lacks the running marks of the forwarding path. The pause symbol and words “alternate · discarding” distinguish this port. The empty Cedar tray and “No confirmed reply” distinguish both readings from a receipt.

| Window | Engraving `07a2ff9d` | First 3D layout `4124fc54` | Revised with T060 `88d18eb8` | Stage height |
| --- | --- | --- | --- | ---: |
| 1280 × 720 | [Before](comparison/before/C09-1280x720-1x.png) | [First](comparison/first/C09-1280x720-1x.png) | [After](comparison/after/C09-1280x720-1x.png) | 545.44 px · 75.8% |
| 1440 × 900 | [Before](comparison/before/C09-1440x900-1x.png) | [First](comparison/first/C09-1440x900-1x.png) | [After](comparison/after/C09-1440x900-1x.png) | 725.44 px · 80.6% |

The first export put the Birch–Cedar cable across the cast. Flat, bright roof faces competed with the signal glass. I raised the cable shoulders, fluted the roofs, recessed the windows, gave the tilted deck a seal and trestles, and moved work lights away from B2, C2 and the branch tips. Alder’s clock, Birch’s boiler and Cedar’s ribbed dome now give each sign a distinct silhouette. The Tree’s eyes sit behind separate brows and brass rims. Both windows fit the ordinary frame on one screen. At 720 px the top of Alder and lower braces crop earlier than at 900 px. All six sockets, both figures and the commands stay visible. [Crew orders](comparison/after/board-1280.png) fit below their feet.

The [presentation adapter](../../../../src/ui/canopy-scene.ts) reads the existing observation. An interrupted line replaces the continuous glass on a lost link. The crossed pair changes the active leads. Alder loses its clock lights during the root outage. Only a matching confirmation adds the [checked letter at Cedar](comparison/after/reply-1440.png). Stepping back removes it. The [loader](../../../../src/ui/canopy-model.ts) keeps the engraving while loading or after failure. Text, a width below 60 room em or a stage ratio outside 1.70–2.53 releases the renderer so the adapted HTML controls stay aligned. [Low detail](comparison/after/low-1280.png) keeps the camera, cast and readings with fewer ornaments and 72% linear resolution.

## Layer 1 comparison

I read `../Network-Quest-spec004/specs/004-polish-underworld/{spec,iron-city-prompt}.md` and followed `docs/implementation/spec004/HANDOFF.md` and its loop notes in that sibling. I compared the Underworld’s warm type and brass underline, dark enamel, pools of lamplight, apprentice silhouette and Photon at the same two desktop sizes. The city uses overhead iron, jointed boughs and a three-station floor seal. These references informed the art only. No assets, code, commerce or reset behavior crossed branches.

I checked the eight available PNGs in each of the sibling’s `docs/evidence/spec004/comparison/{before,after}` directories against their capture digests and dimensions. I also checked all 32 PNGs, the capture manifest and the corresponding built index in `.local/014c` and then `.local/final`. The latest index was `3977f61a6cd7ac054df624e8a92980549d7bf81ffbb050f916f8cff0bf8a03f7`. Both Arrival frames were byte-identical to those reviewed on `ad50116c`.

| Sibling reference | SHA-256 |
| --- | --- |
| `docs/evidence/spec004/comparison/after/arrival-1280x720.png` | `70b99c95511d2aff5ffbf846baab1330f9232781e43159154c49f8bd39136176` |
| `.local/final/shots/arrival-1440x900.png` | `a6c1182b0246042865fce4876b33288b33fce5f524a9c709849b64c7cc08c3ae` |

## Source and camera

I reopened [canopy.blend](../../../../assets-src/spec002/rooms/C09/canopy.blend) in Blender 5.2.1 LTS, in the background with two threads, auto-execution disabled and audio off. The source contains 4,337 meshes, 42 empties, 11 lights, one camera and 51 materials. The [independent survey](comparison/survey.json) includes 568 editable bevel modifiers. The exporter evaluates the joints, panel rims, housings and bevels and bakes highlights and occlusion for the fixed camera. The browser adds contact shadows beneath the movable cast.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| Native source | 2,385,931 | `5b2d6e765c185614d346f3dbfa7d83cad0569901b59dd2f3551540e890a952c0` |
| [Room GLB](../../../../public/assets/spec002/rooms/C09/canopy.glb) | 3,583,700 | `3b2b15b6592c54f05b21aeb86d25449173281ed4da839dde5de9ed618f8404a6` |

I repeated the [export](../../../../assets-src/spec002/rooms/C09/export_canopy.py) from the saved source and compared the bytes. A fresh Blender GLB import yielded 58 objects, 29 meshes and 150,658 triangles across all variants. The orthographic `C09_camera` covers 20 m horizontally at 29° elevation. Horizontal projection stays fixed as the vertical view changes. The six endpoints agree within 0.01 drawing pixel on a 1200 × 540 survey. The Tree is at (600, 380).

| Mark | Entry | Alder | Birch | Cedar |
| --- | --- | --- | --- | --- |
| `C09_walk_*` | 757, 449.25 | 348, 280.31 | 82, 383.25 | 1118, 383.25 |
| `C09_photon_*` | 815.2, 463.34 | 301.2, 340.13 | 133, 411.67 | 1067, 411.67 |
| `C09_station_*` | — | 600, 108 | 180, 302.4 | 1020, 302.4 |
| `C09_leaf_*` ends 1 and 2 | — | 495, 134 and 705, 134 | 245, 230 and 313, 349 | 955, 230 and 887, 349 |

CH01 and CH03 retain their shipped scale. The native import initially opened on a walking frame 15 mm below the plate. Restoring the shared rest transforms put both boots at 0.03333339 m against the entry mark at 0.03333334 m. The room bake excludes both reference figures. In play the game loads their shared GLBs separately. I moved Photon forward at Alder to clear a leaf that hid the head on A1 and A2. Walks in the ordinary, crossed and root-loss cases and automated sight lines at all four marks checked that correction. The alternate sky and witness surfaces can be replaced independently for T063 and T064.

## Browser evidence

The isolated T062 production index was `4264c045a81eea94adf37e401aec4d6a61935c50ddf464e839b052df8984881d`. The [coordinator comparison](comparison/README.md) covers the same GLB joined with T060. Muted headless Chromium 159.0.8154.6 and Firefox 159.0 passed the guest route, signed fixture, [controls](../T059/controls.mjs) and [recovery](comparison/recover.mjs) checks in the isolated build. The synthetic slot was unchanged and no save PUT occurred.

- Each engine checked 80 port readings over 14 steps of four exercises. Look opened exact local and received fields, including the earlier report at loss. The notebook returned focus with Escape. W/L/T/U, 1–6 and N remained usable. The rehearsal, pinned prediction, selected port, stepping and replay remained available in text and low detail. All three volumes were zero and reduced motion was enabled.
- Six keyboard profiles covered both desktops, 390 × 844, 320 × 700, and 200% text at 1280 and 390 px. Ordinary 390 px fit. Smaller or enlarged views used vertical scrolling. Controls cleared the 44 px minimum. The width sweep covered 19 widths at both text scales in each engine with no overlapping controls or horizontal overflow. Scoped axe checks reported no violations in the tested views.
- At 390 px and 200% text with graphics blocked, the schematic and notebook preserved the reading. Retry restored the engraving. On both desktops, WebGL loss during a paused prediction retained Step focus. I could reach the reply in the engraving and recover the model with the same state. Blocking the GLB, retrying, and switching to Text during a delayed request all preserved the reading. A late model never replaced Text.

## C09 performance sample

The [inspection](inspection.mjs) ran a cache-disabled reload and signed Continue in a running Chromium process on an Apple M4 Pro, Darwin 25.6.0. A [local server](../../../../tools/measurement/t067-server.ts) shared a 20 Mb/s queue with 50 ms requested latency. Calibrations measured 19.99–20.01 Mb/s aggregate and 52–56 ms to headers. API reads used the synthetic local PHP fixture with a 50 ms delay. The compressed static shell was 756,948 bytes. Static bodies through first visible C09 were 3,949,851 bytes including CH01 and CH03. The independent joined run records its separate raw count including API reads.

After six warmups, the harness issued 60 consecutive Walk selections among A1, B2 and C1, one per animation frame. Every sample submitted a real scene draw. The rates measure redraw submissions per second during those changes. They do not measure completed GPU frames or idle animation callbacks. The normal room redraws on changes.

| Driver and size | Navigation / Continue to model | Full / low redraws per second | Full / low p95 interval |
| --- | --- | --- | --- |
| Metal 1280 × 720 | 2.849 / 1.797 s | 60.06 / 60.04 | 18.3 / 17.7 ms |
| Metal 1440 × 900 | 2.884 / 1.808 s | 59.96 / 60.02 | 18.1 / 18.1 ms |
| SwiftShader 1280 × 720 | 3.206 / 2.148 s | 2.05 / 9.49 | 1115.3 / 202.2 ms |
| SwiftShader 1440 × 900 | 3.107 / 2.063 s | 6.52 / 12.29 | 248.5 / 136.6 ms |

The hardware run met the sampled load and redraw targets. Software rasterization fell below 30 redraws/s under sustained Walk input at both detail levels. Full detail submitted up to 178,080 triangles in 125 draw calls and low detail 134,074 in 115. The RGBA8 allocation estimate including mip levels and default textures was 72,052 bytes. This counts WebGL texture storage calls, excluding browser compositing and framebuffers. Switching to Text removed the canvas and released buffers and programs. Four default textures remained in the explicit create-minus-delete count. The context loss event invalidated all four and two animation frames later there were zero live texture handles in all four runs.

## Repeat in a disposable snapshot

Use the pinned Node 26.13.1 and PHP 8.4.28 paths. The [Blender instructions](../../../../assets-src/spec002/rooms/C09/README.md#working-from-the-room) include the authoring and export commands. The project check and build passed with Vite’s existing large-chunk advisory. All 60 focused tests passed, including three GLB tests for projections, visibility across the approved readings, walk contact and cast clearance.

```sh
export NQ_PHP_BIN=/opt/homebrew/opt/php@8.4/bin/php
npm run check
npm run build
npm run test:domain -- tests/presentation/canopy-scene.test.ts tests/state/canopy-reading.test.ts \
  tests/domain/{spanning-tree,tree-events}.test.ts tests/content/{tree-stable,tree-events}.test.ts --maxWorkers=1
node tests/ui/canopy.browser.mjs

mkdir -p .local
printf "// @ts-nocheck\nimport '../../docs/evidence/spec002/T059/controls.mjs'\n" > tests/ui/control62.test.ts
printf "// @ts-nocheck\nimport '../../docs/evidence/spec002/T062/comparison/recover.mjs'\n" > tests/ui/recover62.test.ts
printf "// @ts-nocheck\nimport '../../docs/evidence/spec002/T062/inspection.mjs'\n" > tests/ui/measure62.test.ts
for browser in chromium firefox
do
  for mode in keyboard ports geometry
  do
    NQ_REVIEW_BROWSER=$browser NQ_CANOPY_CHECK=$mode NQ_CITY_CAPTURES=.local/$browser-$mode \
      npm run test:domain -- tests/ui/control62.test.ts --maxWorkers=1
  done
  NQ_REVIEW_BROWSER=$browser NQ_CITY_CAPTURES=.local/$browser-recover \
    npm run test:domain -- tests/ui/recover62.test.ts --maxWorkers=1
done
NQ_C09_METAL=1 NQ_CITY_CAPTURES=.local/metal npm run test:domain -- tests/ui/measure62.test.ts --maxWorkers=1
NQ_CITY_CAPTURES=.local/swiftshader npm run test:domain -- tests/ui/measure62.test.ts --maxWorkers=1
```

The JSON paths identify local capture files. The paired images above use the independent joined build. Verify the device string before comparing runs.

## Remaining review

The single-port notebook remains available on demand. T066 owns the equivalent combined table. Dialogue, generated layers and portrait, rig and sound remain with T061 and T063–T065. T067 and T068 repeat performance and recovery with that content in place. Native Safari, physical devices, listening, firsthand player observations, whole-episode performance and save throughput remain outside this sample. No scoring, persistence, provider, episode or release change was made.

**Owner visual review is pending.** T069 and T070 retain the player and owner decisions for the actual joined candidate.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
