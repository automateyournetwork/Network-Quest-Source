# The Hidden Highways · W17 and W18

[Stage workshop](../stage/README.md) · [Placements](mounts.json) · [Architecture receipt](inventory.json) · [Station sheets](../../../../docs/evidence/spec007/T171/stations.md) · [In play](../../../../docs/evidence/spec007/T171/comparison.md)

Both room directories contain an editable Blender master, a Cycles entry
plate and a survey. Their GLBs load on entry from
`public/assets/spec007/rooms/Wxx/room.glb`. The Hall camera spans 20 m at
1200 × 552. Native coordinates run right, upstage and up. A native point
(x, y, z) becomes (x, z, −y) in Three.js. The apprentice and Photon have
individual entry and station contacts and their own animated models.

## Rebuild in a disposable local copy

Use Blender 5.2.1 LTS from the project root. The first process overwrites the
Blender file. To preserve manual work, run only the export step on a copy
of the edited master. Export opens the saved scene, checks the camera,
geometry and floor, bakes the light and writes the GLB, survey and plate.

```sh
blender=/Applications/Blender.app/Contents/MacOS/Blender
for id in W17 W18
do
  for script in region-5/highways stage/export
  do
    "$blender" --background --factory-startup --disable-autoexec --offline-mode \
      -noaudio --threads 2 --python-exit-code 17 \
      --python "assets-src/spec007/rooms/$script.py" -- "$id" || exit 1
  done
done
```

## Keep the mechanism readable

The [recipe](highways.py) uses the shared workshop, the Hall's Echo
design and the [Ministry's eye construction and Veronica costume](../region-4/sovereign.py).
The room masters contain their own named parts, materials, lamps, controls,
camera and movement pivots. Do not flatten the clue meshes into the scenery.

- **Labyrinth.** Converging rails, decreasing lamp pools and iron ribs
  draw the eye from Gregory's shovel into the west passage. Leave room
  for the letter to move 2.303 m to the right. The 20 and 4 shims, porters,
  small 0800 punch, drum, fork and lock are visible together. The cold
  north opening and the protocol 41 disc have separate cues.
- **Express.** The claw raises the transport tag 1.091 m. The newly
  uncovered ticket follows the first customer sent. The 24 windows and
  I flag belong to Vex, beside the ladder. The separate W24 arm rotates
  around its right-hand pin. Keep the two ticks and the refusal bar at 1.895 m
  and the X4 plaque at 2.014 m, above the travellers' heads. The entry and claw
  marks sit left of the cutaway. Repeat the
  [clearance check](../../../../docs/evidence/spec007/T171/clearance.mjs)
  after moving any of them. Neither a filed O18 seal nor the X4 ticket
  alone raises that arm.

Each placement lists its base and available width, depth and height in
metres, followed by the existing station key. The shared renderer hides a
matching `replaceWith` mesh when a registered assembly arrives. Integral
figures and furniture earn only room credit. Echo is a supporting appearance
above the piston. The complete secondary figure, including both fork tines
and stem, stays in W17. Its placement records the shared identity. Only
[W05](../W05/survey.json) owns the original model. W17 requires no library
entry for Echo or load of the Hall. Veronica uses the Ministry's dimensions.

For T186, [measured gaps](../../../../docs/evidence/spec007/T171/horizons.json)
at 43 m along each camera axis reach only the rear surfaces in the useful
frame. Concentrate the tunnel painting near the two upper corners and
through the lamps. The railway opens most to the right of the clock.
Recheck after installing later layers or separate assemblies. Repeat the
[geometry, touch and play checks](../../../../docs/evidence/spec007/T171/verification.md)
after any edit.

Original art © 2026 John Capobianco / Network Quest, CC BY 4.0. Code-assisted
Blender modeling by Codex using the Network Quest workshop and the W05
and Iron City export conventions. Scripts under Apache-2.0. All marks
use modeled shapes. No external images, fonts or sounds were added.
