# W05 · The Hall of Living Maps

[Room source](room.blend) and [web scene](../../../../public/assets/spec007/rooms/W05/room.glb)
are a registered pair. [The survey](survey.json) gives the input and
output hashes, active camera, projected origins, mesh groups and every
T028 asset ID. [The local review](../../../../docs/evidence/spec007/T087/verification.md)
shows the scene with the returning players.

## Editing

Open the source in Blender 5.2.1 LTS. The first viewport is the room camera.
The crown has seven individual roller origins. The numbered leaves, the
runner’s head and both heels retain local pivots. The modeling units are
metres with positive Y upstage and positive Z upward. The 1200 × 552
orthographic master projects 60 pixels per metre across the stage. The web
view fits the complete plate, adding peripheral space as needed.

The six new characters and fourteen props each have a collection named
by their [production ID](../../../../content/spec007/production.json).
The collection root is the export joint. Edit an object under its assigned
parent to retain the binding. Keep metal, roughness, diffuse color and
`glow` in sync with Principled BSDF color and emission when editing
materials. The fixed lighting bake uses the former properties. The native
Cycles camera uses shader nodes, four softboxes and the room lamps.

The removable scale collection contains neutral CH01 and CH03. Keep
both out of the fixed-light bake. The browser independently loads
the original animated models, walks the apprentice and flies Photon
to paired contacts. Counter labels and physical targets have their
own projected anchors. Each place retains one native control.

## Export from the repository root

```sh
src=assets-src/spec007/rooms/W05
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --disable-autoexec --offline-mode -noaudio --threads 2 \
  --python-exit-code 17 --python "$src/export.py"
```

[The exporter](export.py) reads the saved file, checks contacts and the
asset roster and bakes unlit vertex colors into separate joint meshes.
GLB axes are Y up and Z toward the viewer. Rest rotations are baked into
the vertices. Joint translations remain parent-relative. The file is a
single per-room transfer with independently addressable parts.

[The construction recipe](hall.py) rebuilds the original source. Run
it in a separate working copy with the same command substituting
`hall.py` for `export.py`. It overwrites the source, including manual edits.
Reopening the saved source preserves its exact identity. A new Blender save
can produce a different file checksum.

## Provenance

The architecture, new figures, furnishings, surfaces and camera are
original Network Quest work produced with code-assisted Blender modeling.
The Cycles arrangement incorporates the coordinator’s local December 20
lighting study. The [earlier neutral-pose handling](../../../spec002/rooms/workshops.py)
and [city bake](../../../spec002/rooms/export_workshop.py) are adapted under
Apache-2.0 for this room’s hierarchy, lighting and receipt. The returning
[apprentice](../../../../public/assets/models/CH01.glb) and
[Photon](../../../../public/assets/models/CH03.glb) retain their original
attribution and are excluded from the new counts. No third-party mesh,
generated image, baked sound or external texture is embedded.

Copyright 2026 John Capobianco · Network Quest. Original models, room
and writing under [CC BY 4.0](../../../../LICENSE-ASSETS). Original
scripts under [Apache-2.0](../../../../LICENSE).
SPDX-License-Identifier: CC-BY-4.0.

