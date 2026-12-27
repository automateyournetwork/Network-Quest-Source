# Forest stages · W09–W12

[Workshop](../stage/README.md) · [Mounts](mounts.json) · [Batch receipt](inventory.json) · [Station notes](../../../../docs/evidence/spec007/T169/stations.md) · [Views](../../../../docs/evidence/spec007/T169/comparison.md)

The four sibling Wxx directories each hold an editable `room.blend`, a 1200 × 552 Cycles plate and a survey. The matching gameplay export is `public/assets/spec007/rooms/Wxx/room.glb`. The native masters have a scale pair of travellers. The game loads the original animated apprentice and Photon separately.

## Rebuild or export

Use Blender 5.2.1 LTS in a disposable working copy. From the root, run the following to reconstruct every room. This **overwrites the master** and the three outputs per room. The script starts two independent offline Blender processes per room, with automatic scripts and audio disabled. The first writes the scene. The second reopens it, checks the lens, contacts and geometry, renders the plate, bakes light and occlusion, and exports the room.

```sh
export BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
for id in W09 W10 W11 W12
do
  sh assets-src/spec007/rooms/region-3/build.sh "$id" || exit 1
done
```

To keep manual changes in a saved master, run only the export step for that room.

```sh
"$BLENDER" --background --factory-startup --disable-autoexec --offline-mode -noaudio \
  --threads 2 --python-exit-code 1 --python assets-src/spec007/rooms/stage/export.py -- W09
```

[forest.py](forest.py) selects the room. [carving.py](carving.py) defines the dye, wood and metal palette, cut lettering, folded envelopes, facial details, mount supports and seeded variations. Coordinates are metres to the right, upstage and up. A native point (x, y, z) becomes (x, z, −y) on the web. The Hall camera sees a 20 m span with slope 0.4. The controls, labels, Walk anchors and companion anchors each have independent named origins. Keep the foreground walk free for the pair at all 27 arrivals.

## Working beside the other assemblies

Each row in `mounts.json` gives the base pivot, available width, depth and height, and station key. Keep the independent assembly at its real size with its own pivot at zero. Its qualified ID matches one mount. The stage sculpture bearing the same `replaceWith` value retires only after successful installation. These studies belong to the architecture and carry no separate cast or prop count. Atlas in W09 and the Black Hole in W10 and W11 already use the original T174 assemblies in play. T176 and T177 cover the other ten characters. T181 owns the 49 props.

| Source | Preserve when fitting another asset |
| --- | --- |
| [Starlight](starlight.py) | The seven threads remain on the high lens. A–C changes from a dashed break to a fine silver match. A broader installed path then covers it. Both C–B ends have pivots. Keep the harp, plate, perches and slot below the route. |
| [Cork](cork.py) | The little dragon sits below two much larger chairs. The officer names, rotating key and lifted packet are independent observations. Keep the backup easel clear for the bow. The black drain is under the returning visitor. |
| [Ridge](ridge.py) | The bridge halves turn on opposite bolts. Both flaps should remain below the header in the intact pose. The packet window covers the case only after lookup. The memory cairn is a separate Nearby stop beside the shelter. |
| [Lapis](lapis.py) | The upper crown and Sphinx body both retire for the Sphinx rig. Keep a moving high crown on the replacement, lowered only on loss two. The fixed brim, disk and crossed mark still need separate silhouettes. The core relief study and mount both use the Link-State reveal. Keep the raised tray lid, LLC row and letter unobstructed. |

[Depth notes](../../../../docs/evidence/spec007/T169/horizons.json) reserve space for later distance painting. No painted layers are installed by this batch. Repeat the [visual, interaction and digest checks](../../../../docs/evidence/spec007/T169/verification.md) after changes. A reconstruction can change native file hashes.

Copyright 2026 John Capobianco / Network Quest. Original CC BY 4.0 artwork. Code and checks Apache-2.0. Codex-assisted production.
