# The Borderlands · four room masters

[Room sheets](../../../../docs/evidence/spec007/T167/stations.md) · [Comparison](../../../../docs/evidence/spec007/T167/comparison.md) · [Shared stage](../stage/README.md) · [Local registration](inventory.json)

Each `W01` through `W04` directory holds an editable `room.blend`, its
`plate.png` and a `survey.json`. Use Blender 5.2.1 LTS. Native collections
use the architecture ID, carved part names, qualified assembly IDs and
separate camera, contact and cast collections. Keep the master editable.
The public GLB combines the surfaces of each part for one fixed camera.
The room survey makes the relationship between native and web axes explicit.

The command below is for a disposable **local copy** with the shared inputs
present. The first invocation constructs a new master. Omit it to inspect
changes made directly in Blender. The second process reopens that master
and exports the GLB, plate and survey. Both steps write their outputs in place.
Run them serially from the repository root. Never regenerate an approved
master in place just to verify the file.

```sh
blender=/Applications/Blender.app/Contents/MacOS/Blender
for id in W01 W02 W03 W04
do
  for script in region-1/borderlands stage/export
  do
    "$blender" --background --factory-startup --disable-autoexec --offline-mode \
      -noaudio --threads 2 --python-exit-code 17 \
      --python "assets-src/spec007/rooms/$script.py" -- "$id" || exit 1
  done
done
```

## Stage directions

The cast collection uses the original apprentice and Photon to check scale
and floor contact. The game loads the actual animated files separately and
attaches the Iron City Seal at her original pivot in three rooms. The carved
station signs, local furnishings and temporary sculpted figures are parts
of the architecture. Register each separate cast or prop file with the
[shared stage](../stage/README.md) when it is ready. Preserve the supplied
anchors in [mounts.json](mounts.json) and compare the resulting sightlines.
Keep the separate ID for the Seal’s W21 chair derivative in the prop
receipt and use the canonical prop ID at the W01 mount.

- W01 has the diagonal road, reverse C12 arch and a saddle counter with
  two successive wrappers around the same NQ strip. Preserve the rising
  strip, both hit positions and the chair's refusal cue.
- W02 steps four distinct settlements downhill. Keep the measuring fence,
  patchwork of spare land, calling rooster and heel of the footbridge apart.
- W03 has two landings under one arch. The crown travels with the disclosed
  Active role. The brass indicator moves separately from the host book.
- W04 frames the broken bridge against sunset. Distinguish work on the
  cable, tag and relay from each observed service indicator.

## Credit and usage

Network Quest · John Capobianco and contributors, 2026. Original room
models and documentation under CC BY 4.0. Code-assisted modeling and
runtime implementation by Codex. Scripts and code under Apache-2.0, drawing
on the existing W05 hall and Iron City workshops. Imported scale models and
the separately loaded Seal retain their earlier authors, source records
and terms under [the shared register](../../inventory.json). No third-party
textures, portraits, model packs or downloaded materials were added.
The receipt pins the current local files. See the [verification record](../../../../docs/evidence/spec007/T167/verification.md)
for scope and remaining checks.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
