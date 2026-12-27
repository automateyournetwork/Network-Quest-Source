# The Edge of the World · W24

[Stage workshop](../stage/README.md) · [Placements](mounts.json) · [Architecture receipt](inventory.json) · [Station sheet](../../../../docs/evidence/spec007/T173/stations.md) · [In play](../../../../docs/evidence/spec007/T173/comparison.md)

`W24` holds an editable Blender master, a Cycles entry plate and a survey.
Its GLB loads on entry from `public/assets/spec007/rooms/W24/room.glb`.
The camera spans 20 m at 1200 × 552. Native coordinates run right, upstage
and up. A native point (x, y, z) becomes (x, z, −y) in Three.js.

## Rebuild in a disposable local copy

Use Blender 5.2.1 LTS from the project root. The first step overwrites the
Blender file. To keep manual work, run only the export step on a copy of
the edited master.

```sh
sh assets-src/spec007/rooms/region-7/build.sh W24
```

Add `--quick` for a four-sample study or `--draft` to skip the plate. An
installed export uses neither. Rebuilding gives the same GLB bytes and the
same plate pixels. The `.blend` and PNG files carry their own save data.

## Keep these parts separate

The [recipe](harbor.py) keeps one named assembly for each clue. Do not
flatten them into the scenery.

- **Buoy, reply light, desk.** Buoy and light stand 4.8 m apart
  at sea against the dusk. The desk is 9.5 m from the buoy on the quay. `buoy_letter` rises 0.62 m when H
  receives NQ. `reply_light`, the vane and the OK impression answer only
  to a reply seen at M.
- **Evidence hooks.** `proof_01` to `proof_23` hang in objective order,
  eight, eight and seven. An empty hook is missing fieldwork. `ready` lights
  the desk lamp when all 23 are present.
- **Four verdicts, one yard.** The road book, living path, globe and
  report share one origin above the Quartermaster and a similar size.
  Each also changes the quay. Closure raises the chest lid, files a report
  with its blank drawn as a gap, and lights the desk. Buoy and lamp stay dark.
- **The ship.** Sails furled, ports unlit, no gangway. The chain and the
  FUTURE board carry no cue. Nothing in the game opens them.

Sling pockets read 1, 3, 4, 3 with an empty second pocket after any
signature. Pocket two must stay empty.

## Mounts and visitors

The 17 required placements and five visitors have reserved mounts. The
visitors are named by the station sheets: Atlas, Count Downula, Echo, the
Seal and Nadia. Gary looks out of the chart as part of the room. He has no
registered W24 placement and earns no separate model credit. Other roster
visitors have no mount here.

The shared renderer hides a matching `replaceWith` mesh when a registered
assembly arrives. Atlas, the Seal and the discard funnel already do.

[Measured gaps](../../../../docs/evidence/spec007/T173/horizons.json) along
the camera axis reach only the dusk, tide and headlands. Later painting
belongs there, behind the ship. Repeat the
[checks](../../../../docs/evidence/spec007/T173/verification.md) after any edit.

Original art © 2026 John Capobianco / Network Quest, CC BY 4.0. Modeling and
code assistance by Claude, using the shared workshop. The eye construction
follows [region 5](../region-5/highways.py). The return press and discard funnel
follow [W05](../W05/hall.py) and region 2. Scripts under Apache-2.0. All marks are
modeled shapes. No external images, fonts or sounds were added.
