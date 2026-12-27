# The Hexadecimal Dominion · Four entry cameras

Native scenery and original artwork © 2026 John Capobianco, Network Quest,
CC BY 4.0. Code under Apache-2.0. Created with Blender 5.2.1 LTS and
code assistance from Codex. See [production records](inventory.json) and
[the T172 review](../../../../docs/evidence/spec007/T172/verification.md).

The camera looks down on a gold-edged promenade. The apprentice can walk
across the foreground without stepping into the island water, through the
astrolabe or into the river. Each location has a different horizon behind
its central silhouette. The recurrence of floating lanterns, faceted
turrets, indigo night and opal light connects this road to the
[W21 lagoon](../W21/README.md). Its source and exports are independent.

| Location | Native scene | Modeling file | Main action |
| --- | --- | --- | --- |
| W19 · Gates | [Stag and mountain](../W19/room.blend) | [gates.py](gates.py) | Draw the bolts, lift the seal and lower eight lamps onto the stones. |
| W20 · Five Kingdoms | [Ferry islands](../W20/room.blend) | [kingdoms.py](kingdoms.py) | Free the painter from its post and move the mail across the water. |
| W22 · Citadel | [Suspended laboratories](../W22/room.blend) | [citadel.py](citadel.py) | Repair the skywalk, then deliver two letters to the far receiver. |
| W23 · Bridge | [Banks of the amber river](../W23/room.blend) | [bridge.py](bridge.py) | Close the gap after the reply and show the skylift cab on the native comparison. |

## Editing

Each file opens directly with a working orthographic camera, named
geometry, editable materials, modifiers, four softboxes, local lamps
and scale references. The [shared stage](../stage/README.md) specifies
the 1200 × 552 gate, 20 m span, 23.58° pitch and axis conversion.
The hero and Photon are scale references in the native files. In play
the renderer loads their existing models separately. The entry plate
shows the modeled furnishings. In W23 the registered Border Guardian
Phoenix replaces the built-in figure at runtime. The two sides of
the perch brace and the corbel below it belong to the building.

[dominion.py](dominion.py) defines reusable tools, swatches, night,
aurora, furniture and a sealed letter. It reads exactly one local
modeling file per Blender startup. The 55 anchors in
[mounts.json](mounts.json) mark the origin and available size in
metres, followed by the control name. Each fitting has a replaceWith
reference to the reserved ID. Preserve the W19 key on the four-by-four
lectern when fitting a new kaleidoscope. Keep the W22 Full joints and
the W23 moving deck separate from the replacement models. The 34
state changes read existing game attributes and have no scoring role.

The [station sheet](../../../../docs/evidence/spec007/T172/stations.md)
lists the reader and projected control for each action. Each in-art hit
routes to the same native control
the player uses in Text scene. No new code path writes observations.

## Reconstructing in an isolated working copy

Run from the repository root with the existing stage files and licensed
traveller models available. The first process **writes the .blend**.
Use only the export process if preserving hand edits. The second process
reopens the source, checks geometry and camera, writes the plate and
survey beside it and creates the web GLB under public/assets/spec007/rooms.
Avoid overwriting a reviewed candidate. Regeneration can change digests.

```sh
set -eu
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 VECLIB_MAXIMUM_THREADS=2
blender=/Applications/Blender.app/Contents/MacOS/Blender
for room in W19 W20 W22 W23
do
  for script in region-6/dominion stage/export
  do
    "$blender" --background --factory-startup --disable-autoexec --offline-mode \
      -noaudio --threads 2 --python-exit-code 17 \
      --python "assets-src/spec007/rooms/$script.py" -- "$room"
  done
done
```

For a material or camera adjustment, repeat the in-game checks. A plate
alone cannot establish hit areas, occlusion by native buttons, optional
discoveries or continuity through a failed load. W21 has its own camera,
alphabet and production record. T184, T186 and T210 own later props,
painted views and the independent rune legend respectively.
