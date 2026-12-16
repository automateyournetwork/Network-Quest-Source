# Fittings for the Arrival Lift

Copyright 2026 John Capobianco and Network Quest contributors. [CC BY 4.0](../../LICENSE-ASSETS) covers the original geometry, artwork and writing to the extent the project controls those rights. [Apache-2.0](../../LICENSE) covers original scripts. Credit the authors and the project, retain the license and indicate changes.

[Underworld.blend](Underworld.blend) is a working copy of the [registered room](../rooms/R01.blend) with the shipped apprentice and Photon placed at their original locations. The scene uses the existing camera and studio. The original game exports remain the playable base. The project added all the fittings with Codex-assisted Blender modeling, using only the project’s own scenes, materials, character designs and [frontispiece](../spec001a/frontispiece.json) for reference. No external model or texture is part of these attachments.

## Shapes and ownership

| Source | What to inspect |
| --- | --- |
| [platform.py](platform.py) | Sixty-four boards, inset grain, winged compass, cliff anchor, supporting structure and workshop portal on R01 |
| [instruments.py](instruments.py) | Cage, separate power and link housings, arrival tube and plaque at PR001–04 and PR006 |
| [fixtures.py](fixtures.py) | Leather satchel, rail, turnstile, message capsule and winding-key reader on PR005 and PR007–10 |
| [apprentice.py](apprentice.py) | CH01 goggles, scarf, cape, kit, boots and gloves attached at the head, torso, both arms and knees |
| [detail.py](detail.py) | Shared mesh construction, sRGB materials and editable curves |
| [build.py](build.py) | Assembly, reopen, evaluated mesh batching, export, clean import and [identities](detail.json) |

Only the new children of `trim__` sockets enter the two detail files under `public/assets/models/detail/`. Their names correspond to actual joints and prop roots in the base GLBs. Each socket is at the local origin, in metres. The Blender axes (x, y, z) become (x, z, −y) in the renderer. Models inherit their original pose and movement. A detail has no gameplay ID, hit command, animation clip, clue, new media quota credit or independent charge. These fittings leave the separate power and link observations intact. The link is an opaque, unlit, slotted aperture.

## Working on the art

Open the master with Blender 5.2.1 LTS. Edit the objects under the sockets and keep named `NQ4_` finishes. Save a working copy before a full rebuild. To export from the existing saved master without replacing the source, run from the repository root

```sh
blender -b --factory-startup --disable-autoexec -noaudio -t 3 --python-exit-code 1 --python assets-src/spec004/build.py -- --export
```

To rebuild the master from its construction scripts, omit `-- --export`. This replaces the master and both GLBs. The exporter reopens the saved master before batching and reads the exports into clean scenes. Verify the actual candidate bytes in `detail.json` and rebuild the R01 atlas plate after geometry changes. Separate construction runs can differ in Blender metadata and polygon order. A saved source or its triangle count alone cannot certify an exported file.

## Related artwork

The new command illustrations, firefly rule and lift frame consist of original Codex-assisted vector paths and CSS in [command-art.ts](../../src/ui/command-art.ts), [title.ts](../../src/ui/title.ts) and [frame-ornaments.ts](../../src/ui/frame-ornaments.ts). The title uses the previously credited illustrated guide cover. Dialogues draw their portraits from the existing character records. See the [checkout artwork notice](../../specs/003-layer-one-monetization/checkout-art.md) for the published illustration’s generation method, the product crop, wordmark and source credits.
