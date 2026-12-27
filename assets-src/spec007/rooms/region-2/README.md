# The Cartographer’s Kingdom · scenes W06–08

The Hall at W05 sets the camera, scale and brass arc carried into this part of the Kingdom. Its original scene stays in its own directory. These three master scenes retain editable native meshes, materials, softboxes, local lights, framing camera, walking floor, actor references, pivots, control points and attachment spaces.

| Room | Recipe | Native source, survey and Cycles plate |
| --- | --- | --- |
| W06 · The Stone Road of Sir Static | [stone.py](stone.py) | [Viaduct](../W06/) |
| W07 · Ripley’s Crooked Creek | [bend.py](bend.py) | [Millpond](../W07/) |
| W08 · The Masquerade of RIP the Second | [minuet.py](minuet.py) | [Opera house](../W08/) |

[Station sheets and in-game views](../../../../docs/evidence/spec007/T168/stations.md) · [Assembly contract](../stage/README.md) · [Placement limits](mounts.json) · [T166 receipt](inventory.json)

## Build one room

Run from the repository root with the issued CH01 and CH03 GLBs present. The commands rewrite this region's native and web outputs, including the active GLBs. Use an isolated workspace for a new candidate. Keep the production receipt tied to the reviewed files.

```sh
sh assets-src/spec007/rooms/region-2/build.sh W06
sh assets-src/spec007/rooms/region-2/build.sh W07
sh assets-src/spec007/rooms/region-2/build.sh W08
```

[build.sh](build.sh) starts two separate, offline, background Blender 5.2.1 LTS processes per room with auto-execution and audio disabled, and two threads. Set `BLENDER` to the executable when using a different install path. [kingdom.py](kingdom.py) calls [atelier.py](atelier.py), the room recipe and the shared [modeling tools](../stage/model.py). Local material variations use a seeded generator. The second process runs [export.py](../stage/export.py) against the saved file, checks the camera, floor, travellers and references, renders the 1200 × 552 plate at 20 samples, and bakes the fixed-view vertex colours into the web geometry. Retain the final binary digests. A fresh Blender save can change file metadata.

Each GLB has a single registered architecture root. The native scale pair is omitted from it. The renderer loads the original apprentice and Photon at runtime. The foreground NQ envelopes are reliefs with a raised rim, three coloured fields and two letterforms. They activate the corresponding main station. The game reader supplies the measured fields and actual results.

## Installing independent cast and props

The 43 attachment origins in [mounts.json](mounts.json) are in metres, with +Y upstage and +Z up. Each origin has a width, depth, height and station. Keep the floor or contact pivot at local zero and use the [shared loader](../../../../src/presentation/wilderness/scenery/library.ts). At first load the architecture supplies fully modeled fittings. An exact matching assembly hides every part marked with its `replaceWith` ID. These studies receive no independent library count.

- W06 uses The Lost from W01. Preserve `cut=true` on the replacement drawbridge's own falling timber and cable release. The present hinge is at native (−0.615, 4.41, 1.873) and turns −0.739 radians around web Z. Retain the near pier. The separate alert, recovery signal, Keeper badge, paper boat and NQ station stay attached to the room.
- W07 uses Count Downula from W01. The pad's **mount** already descends 1.43 m at `sunk=true`. The local study copies that movement until replaced. Avoid a second translation in the replacement. The independent number drops 0.486 m and remains above water.
- W08 keeps Summy as a built-in figure. The independent separated ballroom should translate the east and west estates by ±0.663 m on `unfolded=true`. The separate return indicator and the stairs wait for `phase=proven`.

Recheck both desktop hit tests, the role of every station, contact and face clearance, occlusion and total incremental cost after any replacement. The [technical record](../../../../docs/evidence/spec007/T168/verification.md) identifies the exact version inspected.

Original artwork by Network Quest, John Capobianco and contributors, with Codex-assisted Blender modeling. The shared workshop uses the earlier Hall and Iron City modeling code. Original art and text are CC BY 4.0 to the extent controlled. Recipes and tools are Apache-2.0. Prior models retain their own credits and rights.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
