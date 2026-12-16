# Workshops of the Iron Road

[Matched gameplay views](../../../docs/evidence/spec002/T107/counters.html) · [Runtime checks](../../../docs/evidence/spec002/T107/verification.md) · [Frozen production register](../asset-manifest.json) · [Canopy reference](C09/README.md)

| Room and register ID | Native source | Survey, cameras and hashes | Production export |
| --- | --- | --- | --- |
| Threshold Customs · `spec002:ASSET-ARCH-C01` | [C01 room](C01/room.blend) | [C01](C01/survey.json) | [Checkpoint](../../../public/assets/spec002/rooms/C01/room.glb) |
| Frame Foundry · `spec002:ASSET-ARCH-C02` | [C02 room](C02/room.blend) | [C02](C02/survey.json) | [Forge](../../../public/assets/spec002/rooms/C02/room.glb) |
| Brass Address Exchange · `spec002:ASSET-ARCH-C03` | [C03 room](C03/room.blend) | [C03](C03/survey.json) | [Bells](../../../public/assets/spec002/rooms/C03/room.glb) |

## Art and rights

John Capobianco and Network Quest, 2026. The original artwork, models, exports and surveys use [CC BY 4.0](../../../LICENSE-ASSETS). The original scripts and tests use [Apache-2.0](../../../LICENSE). Retain the attribution and licenses. Identify any modifications.

The three stations are original Codex-assisted Blender work. They use local meshes, materials, hand-drawn machining strokes and a vertex lighting pass. No external fonts, stock geometry, textures or generated images enter this batch. The [Canopy authoring script](C09/make_canopy.py) supplies the primitive routines, oak plank profile, lamp family, carrier seal, scale and traveller fittings. The [Canopy baker](C09/export_canopy.py) supplies the camera lighting and mesh encoding method. Local changes include the rift, forge and gallery, switch assemblies, projected doors, survey, bench markings, footings and second cameras.

The original [CH01 apprentice](../../characters/CH01.blend) and [CH03 Photon](../../characters/CH03.blend) by John Capobianco keep their shared IDs and licenses. Their [CH01](../../../public/assets/models/CH01.glb) and [CH03](../../../public/assets/models/CH03.glb) neutral poses appear as removable references in collection 99. Only the scarf, goggles and satchel trim ship with these rooms. The game loads both original models independently. No layer from another branch was copied.

## Read a station

Every workshop uses the Canopy's 20 m horizontal survey, orthographic game camera, 29 degree elevation, 1200 × 540 working plate and 60 drawing units per metre. X runs east. Positive Y runs north and positive Z runs up in Blender. The browser varies the vertical span to match its live stage. Finished floor and fitting seats are in the recorded coordinates. The second camera uses a 3.25 to 1 aperture in play. Set the view to that ratio when inspecting it in Blender. The main camera is selected on opening.

- **C01** has a railcar behind an iron grille. The left meter's three needle positions follow only the physical reading. The lantern independently selects a question mark, triangle or bar for unknown, live and down. Open the notebook to inspect the two stamped octets in the right holder.
- **C02** has furnace racks under a chain gantry. The six types in the press carry the field lengths, in octets. The drawing spaces the plates for inspection. The 40-octet field takes the NQ strip. Opening the press uses the second camera. The receiver ribbon follows the current trace. The wax seal appears on the book only after certification.
- **C03** has a five-bay gallery and a separate brass bench. The live labels line up with `door_0` through `door_4` from west to east. The aperture arrows show observed input and copies for the latest ring. The glass on the bench shows the letter's wax mark. Actual data for the selected wire copy stay in the magnifier controls.

## Continue production

The [builder](workshops.py) **replaces** one chosen native file with a fresh scene. Preserve hand edits before using it. The [exporter](export_workshop.py) reads an existing native file with scripts disabled. For an edited source run only the exporter, from the repository root. Repeat with C02 or C03. Use Blender 5.2.1 LTS or verify the output against the named version.

```sh
room=assets-src/spec002/rooms
blender --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 --python "$room/workshops.py" -- C01
blender --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 --python "$room/export_workshop.py" -- C01
```

The export stores bevels, lighting, ambient occlusion and lamp falloff in vertex colours for the two parallel cameras. `KHR_materials_unlit` keeps that finish under Three.js. The cast has separate key and rim lights. The browser adds the portable shadows. A generic viewer can show mutually exclusive parts together. Use the game to review states.

[The model mount](../../../src/ui/iron-model.ts) owns loading, resize, retry and retirement. Supply the art host, room code and failure callback. Keep semantic game buttons outside the art. Call `draw({mode, walk, switches})` with facts from the existing room, `closeup()` for its detail canvas, `retry()` for explicit recovery and `dispose()` when leaving. [The renderer](../../../src/ui/iron-scene.ts) expects names with a room prefix, e.g. `C02_camera`, `C02_lens`, `C02_walk_entry`, `C02_photon_entry`, `C02_tailoring`, `C02_ornament` and `C02_switch_loaded`. Put each mechanical switch in its own collection. Set every switch from an actual observation, including false values. A missing key returns play to the engraving. The entry and 0–2 walk marks use metres in the GLB and radians for heading. The 0–2 tool marks align the three instrument columns. The browser uses the same HTML plates and keys in either view.

The surveys reserve positions for CH05–11 and PR001–041. A seat can indicate the centre of an existing machine to be replaced. Check the mesh and orientation before mounting, then remove any fixed duplicate at that seat. These marks grant no T111, T112 or T115 character or prop credit. The temporary far skyline is a separate `sky` batch for T119. Keep each export under the resource reader's 4 MiB ceiling. Recheck the two game cameras, walk marks and release budget when installing more art.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
