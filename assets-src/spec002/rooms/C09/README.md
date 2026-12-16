# C09 · Spanning Tree Canopy

[Editable room and Tree](canopy.blend) · [Browser export](../../../../public/assets/spec002/rooms/C09/canopy.glb) · [Placement and measurements](../../../../docs/evidence/spec002/T062/verification.md)

This is the room for `spec002:C09`. The Spanning Tree appears as the resident witness. Alder has the belfry and clock, Birch has the boiler house and Cedar has the observatory dome. The maintenance walks and the three optical conduits occupy different heights. The grounded bases, drums, brackets, guard rails, lamps and watch face can all be edited in the native file.

## Source and terms

John Capobianco, Network Quest, 2026. The original scene, model and export use [CC BY 4.0](../../../../LICENSE-ASSETS). The two production scripts use [Apache-2.0](../../../../LICENSE). Preserve project attribution, license links and a description of changes when adapting these works.

The room is original scripted Blender art. No imported stock meshes, external textures or image generation are involved. The native file includes neutral scale references imported from the shipped [apprentice](../../../../public/assets/models/CH01.glb) and [Photon](../../../../public/assets/models/CH03.glb), also by John Capobianco. Their [apprentice source](../../../characters/CH01.blend) and [Photon source](../../../characters/CH03.blend) remain unchanged. The game loads those same shared GLBs separately. Their geometry is excluded from the C09 bake. The local scarf, goggles and satchel trim in `C09_tailoring` travel with CH01.

## Working from the room

Use Blender 5.2.1 LTS. The camera opens in solid material colours. Enable overlays to see the named survey empties. The registered view is `C09_camera`, orthographic, 20 metres wide on a 1200 × 540 drawing, at 29° elevation. One metre projects to 60 horizontal drawing units. The browser keeps the width fixed and varies vertical coverage. The engraved fallback preserves a smaller layout.

| Editable part | In play |
| --- | --- |
| `00 · Camera and survey`, `C09_walk_entry/A/B/C`, `C09_photon_entry/A/B/C` | The apprentice stands at the metal seal or the selected catwalk. Photon has separate offsets that clear the three names and the leaf tips. |
| `C09_station_A/B/C`, `C09_leaf_A1/A2/B1/B2/C1/C2` | Projected anchors align the live HTML enamel names, shortcuts and controls with the metal cases. |
| `10 · The Lower Tramways`, `C09_skyline` | The distant profile exports as `C09_sky`. A later generated plate can sit behind the registered geometry in place of this layer. |
| `40 · Spanning Tree`, `C09_tree` | The well, heartwood, face and six articulated bough assemblies form `C09_witness`. Their source pieces remain separate for the rig. `C09_branch_*` are the independently switched terminal housings. |
| `50 · Overhead lines` | `C09_span_*` is the sheath, `lit` is continuous glass, `down` is interrupted glass and `transit` gives the running marks. The alternate A1–C2 lead is in the same file. A2–C1 reuses the A–C path. |
| `Alder_lights`, `C09_receipt` | The clock exchange goes dark during the bridge outage. A letter appears in the Cedar tray only after the recorded confirmation. |

Use separate copies of the source for rigging or alternative geometry. The authoring [script](make_canopy.py) builds a new master from primitives and replaces the file at its own location. Preserve any hand edits before running it. To export an edited source, run just the second command from the repository root.

```sh
room=assets-src/spec002/rooms/C09
blender --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 --python "$room/make_canopy.py"
blender --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 --python "$room/export_canopy.py"
```

The [exporter](export_canopy.py) reopens that saved file. It checks the station ends, the walk surfaces and both boot contacts before evaluating bevels. It bakes the fixed camera's highlights, lamp pools and occlusion into vertex colours. The self-contained GLB uses `KHR_materials_unlit` for those batches. Three.js separately lights the cast. The dynamic [adapter](../../../../src/ui/canopy-scene.ts) controls the visible circuits, branches, plate lights and receipt from the current observation. A generic GLB viewer may show the inactive circuit variants alongside the active ones. Use the game for the final check.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
