# The Spanning Tree · C09

[Editable actor](rig.blend) · [Browser actor](../../../../public/assets/spec002/characters/spanning-tree/rig.glb) · [Measurements and in-game placement](../../../../docs/evidence/spec002/T064/verification.md)

John Capobianco, Network Quest, 2026. [CC BY 4.0](../../../../LICENSE-ASSETS) covers this original Blender rig, geometry, poses and web export. [Apache-2.0](../../../../LICENSE) covers the modeling and export scripts. Retain credit, license references and a description of any changes.

## Inside the file

`spec002:spanning-tree` is one character. The starting model and materials come from John Capobianco’s [T062 room](../../rooms/C09/README.md), native SHA-256 `5b2d6e765c185614d346f3dbfa7d83cad0569901b59dd2f3551540e890a952c0`. The camera, fixed fittings, apprentice and Photon are retained in the native set as placement guides. The export includes only the bound actor. No external libraries, imported textures or generated images enter this rig.

I shortened the upper branches around the port signs, weighted the original sweeps through their brass elbows, and added a jointed face, hinged leaf fans and a folded enamel receipt. The forelock, brows, eyes and whiskers are independently controllable. The two lower branches keep their lamps on fixed supports while the leaves at their tips turn. The Tree’s base stays in contact with the well. The three-dimensional stamp punches and raised check ride on the same stem. The insert for a return from Birch is hidden in the native staging view. To preview it, hide `02 · Via Alder` and reveal the objects in `03 · From Birch`. In play, the [adapter](../../../../src/ui/canopy-rig.ts) selects the insert from the recorded return hops.

The native C09 camera looks down 29° at a 20 m wide survey. One metre equals 60 units on the 1200 × 540 drawing. Select the armature in `41 · The witness movement`. The single timeline is sampled at 24 Hz. The camera, walk marks and all port faces stay fixed.

| Action | Frames including shared endpoints | Performance |
| --- | --- | --- |
| Listen | 1–25 | The eyes turn to Cedar and one brow lifts. |
| Loss | 25–49 | The mask drops while the branches recoil. |
| Settle | 49–73 | The gaze shifts toward the surviving path. |
| Probe | 73–97 | Both brows lift. The brass leaf stays folded. |
| Return | 97–121 | The stem unfurls and the raised lettering faces the camera. |

These gestures carry no timer, measurement, vote, score or side effect. The field notebook retains the full path. Each clip can be sampled at its final pose without playing the earlier clips.

## Editing and export

The [builder](make_rig.py) starts from the T062 native room and replaces `rig.blend` in this directory. Run it only to rebuild the master in a disposable copy. For hand-edited files, use the [exporter](export_rig.py) directly. It reopens the master, checks the camera, six sockets, four walks and both boot contacts, then bakes vertex light and samples the armature into a single glTF skin. The camera bake adapts the [original room lighting](../../rooms/C09/export_canopy.py). The two alternative inserts overlap in a generic GLB viewer. Use the game for the selected pose and evidence.

```sh
tree=assets-src/spec002/characters/spanning-tree
blender --background --factory-startup --disable-autoexec -noaudio -t 3 --python-exit-code 1 --python "$tree/export_rig.py"
npm run test:domain -- tests/presentation/canopy-rig.test.ts tests/presentation/canopy-scene.test.ts
```

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
