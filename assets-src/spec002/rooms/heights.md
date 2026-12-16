# The Root Court and Rooftop Aviary

The [T106 register](../asset-manifest.json) assigns architecture `spec002:ASSET-ARCH-C07`, `spec002:ASSET-ARCH-C08` and the existing `spec002:ASSET-ARCH-C09` to T109. This loop supplies **two new editable rooms** and verifies the [approved Canopy master](C09/README.md). The Canopy keeps its own builder, rig, lighting, bridge states and export. Its prior room and actor credit stands.

| Site | Editable room | Export | Survey |
| --- | --- | --- | --- |
| Court | [C07](C07/room.blend) | [Play model](../../../public/assets/spec002/rooms/C07/room.glb) | [Calibration and hashes](C07/survey.json) |
| Aviary | [C08](C08/room.blend) | [Play model](../../../public/assets/spec002/rooms/C08/room.glb) | [Calibration and hashes](C08/survey.json) |
| Canopy | [C09](C09/canopy.blend) | [Play model](../../../public/assets/spec002/rooms/C09/canopy.glb) | [Three-room round trip](../../../docs/evidence/spec002/T109/roundtrip.json) |

## Edit, export and check

Use Blender 5.2.1 LTS on the editable sources. The separate objects, named collections, bevel modifiers, contacts, lamps, material nodes, study actors and camera poses live in each file. One metre spans 60 units on a 1200 × 540 plate. The main cameras are 20 metres across at 29° elevation. X runs east, Y north, Z up. In the editor, hide the collection beginning with `99` to remove the scale references. Toggle each `C07_switch_` or `C08_switch_` collection as a set when inspecting mutually exclusive positions.

Run the exporter **after saving edits**. It reopens the source without scripts, checks sole and deck contacts, validates the reserved mounts, evaluates bevels and bakes the vertex colors. The gameplay camera and instrument lens share geometry. The exporter keeps editable geometry out of the client and uses self-contained GLB meshes with fixed lighting and separate names for each moving fitting. The client places the unmodified apprentice and Photon, their contact shadows, the scarf, the goggles and the satchel at a registered walking mark.

```sh
blender='/Applications/Blender.app/Contents/MacOS/Blender'
for room in C07 C08
do
  "$blender" --background --factory-startup --disable-autoexec -noaudio -t 2 \
    --python-exit-code 1 --python assets-src/spec002/rooms/export_workshop.py -- "$room"
done
"$blender" --background --factory-startup --disable-autoexec -noaudio -t 2 \
  --python-exit-code 1 --python docs/evidence/spec002/T109/roundtrip.py
```

The original construction is also reproducible through [workshops.py](workshops.py) and [heights.py](heights.py), using the shared [waterfront tools](waterside.py). In a scratch copy only, substitute `workshops.py` for `export_workshop.py` in the first command to reconstruct a whole room. This replaces the saved master, including manual edits. Reopening and exporting the saved master is the byte comparison that matters.

## Player-facing fittings

The three Court suspension points are at x = 210, 600 and 990. The native buttons keep complete identifiers selectable, including in text mode. The sight glass distinguishes Alder’s service state from the root seal. An incorrect comparison cannot stamp the seal. The survivor hearing starts with its own blank seal. A separate signed order occupies the vacant right gallery. The scale pans are level in a hearing because the player must still select the bridge and deciding field.

The two Aviary masts sit at x = 326 and 874. The register at 600 independently reveals the supplied signal, the Swift's association and permission, and the WLAN mapping. Only queuing W1 uncovers the air acknowledgment and the desk result. The envelope at desk 20 appears only on an observed desk receipt. Read the existing instrument for the complete radio, table, policy and wire data. The [glass adapter](../../../src/ui/heights.ts) only projects those results into the model and its equivalent text.

In either room, Look then 5 opens the magnifier with a text reading. Use then 5 opens the existing lesson. Walk then 5 moves to an inspection position. The next two presses of 5 visit two other safe viewpoints. All camera marks and shutters are presentation state.

## Future fittings

The [round-trip study](../../../docs/evidence/spec002/T109/roundtrip.json) records the 24 named mounts for PR081–104 in both native and exported rooms. The Canopy’s 15 suggested surface points for PR105–119 are screen rays into its unaltered source. Replace architectural stand-ins where appropriate. Preserve the Canopy's live spans, six native controls and gated reply. These measurements give T117 starting points. T117 still owns the individual prop models and final fit checks. The small resident studies use removable `C07_resident_CH01`, `C08_resident_CH20` and `C08_resident_CH21` collections. The five named cast marks include the Bailiff and BPDU Courier. T111, T113 and T114 retain the separate character assignments.

Original geometry, finishes, lettering and lighting by John Capobianco / Network Quest, 2026. Models and study records are CC BY 4.0. Scripts are Apache-2.0. No external fonts, linked libraries, borrowed Layer 1 assets or third-party textures.
