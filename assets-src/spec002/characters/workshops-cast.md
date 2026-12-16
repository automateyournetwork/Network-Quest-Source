# The first four workshops

[Seven working residents](roster-06-12.json) · [In play](../../../docs/evidence/spec002/T112/workshops.html) · [Technical review](../../../docs/evidence/spec002/T112/verification.md)

The [T106 register](../asset-manifest.json) reserves seven identities for this set. The [compendium](../../../content/spec002/characters.json) supplies their names, jobs and limits. Each saved master contains the original [room camera](../rooms/workshops.md), the room’s survey pin, the walking marks, both reference travellers and the actual counter or deck beneath the feet. Only the named performer and its shadow enter the GLB. The ledger, clothes, fittings and work steps travel with their owners and earn no prop count. The apprentice and Photon retain their shared credits. The [earlier five](cast.md) keep their identities.

| Resident and editable master | Where to look | What prompts a gesture |
| --- | --- | --- |
| [CH06 · Customs Heron](customs-heron/rig.blend) | Between the meter and the carrier lamp, a long bill turns above a folded wing. Two three-toed feet grip the step over the coupling. | Use the bench. Pass and fail both prompt Inspect. A carrier reading alone leaves the neck at rest. |
| [CH07 · Copper Postmouse](copper-postmouse/rig.blend) | At the front edge of the handoff counter, look for a curling tail, a double-buckle bag and the waxed slip. | Walk to the NQ strip to see Present. No slip can prove the integrity of the whole frame. |
| [CH08 · Preamble Drummer](preamble-drummer/rig.blend) | A brass mechanical player faces the room beside the service hatch. A shako, two pivoting arms, felt tips, a laced drum and two steel toes distinguish the player from the press. | Loading the strip cues Count. This rhythmic introduction supplies no scored frame bytes. |
| [CH09 · Padding Tailor](padding-tailor/rig.blend) | Find the bowler with pearl pins and the six red stitches. The tape pivots at the elbow. | Loading the strip cues Measure. The tape and cloth illustrate padding. Read the press for the actual length. |
| [CH10 · CRC Smith](crc-smith/rig.blend) | At the second coupling the goggled smith holds the die opposite a small mallet. | Either specimen with a trace cues Compare. The receiving ledger identifies which one passed. |
| [CH11 · Address Bellringer](address-bellringer/rig.blend) | On the counter between the bells and envelope, the pointed cap turns with the face. Five coils hang from the opposite hand. | An ingress light cues Ring. The actual egresses stay on the doors and in the text. |
| [CH12 · Cache Otter](cache-otter/rig.blend) | A little reader sits between the Seal and the buoy. Two paws meet a padded stool, with its feet on the quay. | Consult follows a received ARP reply or the outgoing envelope. The host book has no switch port column. |

## Edit a character

Open the native file in Blender with automatic scripts disabled. Switch to camera view. The 20 m view looks down 29° with a nominal 1200 × 540 plate. X runs right, Y into the room and Z up. Sixty drawing units equal one metre. Enable overlays to reach the pivot empties in **01 · Hinges and pose handles**. Collections separate the body, moving groups and contact survey. Preserve the `Falloff` vertex alpha on the contact patches.

The root stays at the room pin named in the [roster](roster-06-12.json). The rest of the figure can stand away from that pin. The Heron, Tailor and Smith have fitted saddles supported by the two counter edges, clearing the couplings below them. The Mouse and Bellringer stand on the surveyed counters. The Drummer and Otter each have a different raised step standing on oak. The Otter’s base returns to the dry side of the jetty. The Bellringer's boots are on the counter to keep the approach to the bells open.

Each timeline has two marked strips. Stand starts at frame 1. The work gesture starts at 21. Each lasts 19 samples at 24 Hz including the end frame, with keys at offsets 0, 8 and 18. Low detail and reduced motion hold the last pose. The [room adapter](../../../src/ui/iron-cast.ts) selects a strip from the current view. The [scene](../../../src/ui/iron-scene.ts) owns resources and releases the meshes on exit, graphic failure or a switch to text.

## Reopen and export

Run the following in a disposable copy at the repository root. The [exporter](export_cast.py) uses the saved file, rechecks native sole heights, bakes lighting, batches geometry by pivot and imports the actual export for a second inspection. It writes the GLBs and surveys. Compare their digests before adopting any changes.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
C=assets-src/spec002/characters
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$C/export_cast.py" -- CH06 CH07 CH08 CH09 CH10 CH11 CH12
node docs/evidence/spec002/T112/geometry.mjs
npm run test:domain -- tests/presentation/{iron-cast,workshop-cast}.test.ts --maxWorkers=1
```

For reconstruction only, the [builder](build_cast.py) uses [drawing tools](cast.py) and the [seven individual designs](workshop_cast.py). A build replaces the named native file, including hand edits. Run it one actor at a time in a separate copy. The saved masters are the inputs for reproducible exports.

```sh
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$C/build_cast.py" -- CH06
```

Original designs and poses by Network Quest with Codex-assisted Blender modeling, from project geometry and [authored portrait engravings](../../../src/ui/resident-portraits.ts). No external mesh, texture, royalty-bearing sample or image-generation job entered the seven sources. [CC BY 4.0](../../../LICENSE-ASSETS) covers original art and writing to the extent controlled by the project. Keep attribution and identify changes. [Apache-2.0](../../../LICENSE) covers the scripts. Retain applicable [third-party notices](../../../THIRD_PARTY_NOTICES.md).

Copyright 2026 John Capobianco / Network Quest · CC BY 4.0
