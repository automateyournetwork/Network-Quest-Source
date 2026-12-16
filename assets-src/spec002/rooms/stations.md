# The ferry, the hearing and the last letter

The three [T106 register](../asset-manifest.json) entries are `spec002:ASSET-ARCH-C10`, `spec002:ASSET-ARCH-C11` and `spec002:ASSET-ARCH-C12`. Each editable file contains a working orthographic camera, a second instrument camera, bevelled meshes, lamps, material nodes, floor contacts, fitted lettering and named collections for the possible readings. See the [actual rooms in play](../../../docs/evidence/spec002/T110/rooms.html).

| Room | Editable master | Self-contained game export | Cameras, anchors and checksums |
| --- | --- | --- | --- |
| Chain Ferry | [C10](C10/room.blend) | [C10 GLB](../../../public/assets/spec002/rooms/C10/room.glb) | [Ferry survey](C10/survey.json) |
| Hall of Echoes | [C11](C11/room.blend) | [C11 GLB](../../../public/assets/spec002/rooms/C11/room.glb) | [Hall survey](C11/survey.json) |
| Wilderness Postern | [C12](C12/room.blend) | [C12 GLB](../../../public/assets/spec002/rooms/C12/room.glb) | [Postern survey](C12/survey.json) |

## How to work on a set

Open the chosen master in Blender 5.2.1 LTS. The first view is the main game camera, 20 m across at 29° elevation. The second camera, named with the suffix `_lens`, looks directly at the measurement. The active scene uses 1200 × 540 drawing coordinates with 60 units per metre. Blender uses X east, Y north and Z up. The surveys report projected positions from the top left. The [round trip](../../../docs/evidence/spec002/T110/roundtrip.json) gives raw mount positions in Blender metres.

The scale references live in the group beginning with `99`. The exported set includes the apprentice’s extra costume and placement marks. The game brings its existing apprentice and Photon into the scene separately. The three Walk positions and entry seal carry matching `walk_` and `photon_` marks. Keep them paired. Compare the scarf and the wings at each stop before moving the loaded equipment.

The group `97 · Prop seats` holds mounting points. Their exact subjects and axes are preserved by the exporter. Future props use the local displacement from the assigned socket, in glTF metres, as in [the upper city](../../../src/ui/iron-props.ts). A child named with `_if_` takes its suffix from the matching switch. This assignment supplies the fixed architecture and the working surfaces. T118 owns the separate 31 prop models and their final fits. Keep the gameplay registration and the readable faces clear when fitting them.

| Set | Tool columns | Exits | Cast mounts | Prop mounts |
| --- | --- | --- | --- | --- |
| C10 | 405, 600, 795 | C09, C11 | CH22 at 180,368 and CH23 at 1042,351 | PR120–131 |
| C11 | 216, 588, 990 | C09, C10, C12 | CH24 at 85,361 and CH04 at 990,348 | PR132–142 |
| C12 | 177, 516, 1008 | C11 | CH25 at 177,364 | PR143–150 |

The studies in `C10_resident_CH22`, `C10_resident_CH23`, `C11_resident_CH24` and `C12_resident_CH25` are individually replaceable. T114 owns their standalone characters. The living witness at C11 already uses the [T111 Recursive](../characters/recursive/survey.json). The Hall keeps that actor’s original projection and traveller clearances. Its earlier test camera and extra scarf stay out of the shot. The speaking tube takes its place before the clerk opens the hearing and after the ruling.

## Read the shutters

The [station adapter](../../../src/ui/final-stations.ts) projects observations onto the names listed in each survey. Hide competing collections when checking individual positions in the editor.

* **C10** has a separate carrier window and data window on each drum. Checking members opens the first pair. Reading Po7 opens the second pair and the common needle. Only sending F1–F3 changes the desk tally. Full capacity can coincide with zero desk receipts. The chains, ferry paddles, crab and diver remain visible throughout.
* **C11** starts behind shutters. Binding the docket brings the selected crew and the witness to the floor. The messenger and gateway dials sit over the comparison and vacant jacks. Sending from the wrong district produces a negative reading. A change invalidates that reading. Installation of A2–C1 and confirmation of a directed reply have independent indications. A ruling clears the crew. A surviving service retains the signed jack, while isolation closes the station.
* **C12** starts without a verdict. A crown or branch accompanies the corresponding letter. The letter moves from outgoing to received, then to the filed pigeonhole. Only the local gateway is confirmed. Under shutdown the red closure plaque and bars descend over the post. The far road stays out of reach in all cases.

## Re-export an edited source

Run the following from a private copy of the repository after saving in Blender. The exporter reopens each master, checks the boot contacts, tool columns, fitting IDs and magnifier, then evaluates the geometry. It bakes the key light, rim light, amber lamp falloff, ambient occlusion and deck shadows into vertex colors. The runtime adds the moving contact patches. Low detail removes ornamental ironwork and lamp halos. Readings and native controls stay available in every display mode.

```sh
blender='/Applications/Blender.app/Contents/MacOS/Blender'
for room in C10 C11 C12
do
  "$blender" --background --factory-startup --disable-autoexec -noaudio -t 2 \
    --python-exit-code 1 --python assets-src/spec002/rooms/export_workshop.py -- "$room"
done
"$blender" --background --factory-startup --disable-autoexec -noaudio -t 2 \
  --python-exit-code 1 --python docs/evidence/spec002/T110/roundtrip.py
```

For a fresh construction in a separate scratch tree, run [workshops.py](workshops.py) with the same room argument before the exporter. It imports [stations.py](stations.py), [waterside.py](waterside.py) and [heights.py](heights.py). Construction overwrites the master. The exporter alone preserves hand edits. The independent [reimport test](../../../docs/evidence/spec002/T110/roundtrip.py) checks each mesh against its GLB index count, including variants normally hidden at entry.

Original models, lettering, materials and lighting by John Capobianco / Network Quest, 2026. Models and records are CC BY 4.0. Scripts are Apache-2.0. All lettering is modelled geometry. The files have no external fonts, textures, linked libraries or embedded scripts.
