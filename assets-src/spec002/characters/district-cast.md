# From the moorings to the bench

[Seven residents](roster-13-19.json) · [Compare the playable views](../../../docs/evidence/spec002/T113/districts.html) · [Technical review](../../../docs/evidence/spec002/T113/verification.md)

These are CH13 through CH19 in the [allocation](../asset-manifest.json). The [compendium](../../../content/spec002/characters.json) keeps their roles, speech and field notes. Use **C**, select a resident, tab to **Talk** and press Enter. **L 5** reads the station and **U 5** opens it. All seven cues come from the current station reading. The models have no authority over a receipt, charter, save or outcome.

| Editable resident | Signature and support | What to try |
| --- | --- | --- |
| [CH13 · Quay Lamplighter](quay-lamplighter/rig.blend) | A folded hood, stitched lining, wick pouch and caged light. Two boots stand on oak in front of the mooring. | Request a peer address. Raise starts with the ARP call. On the unanswered trial the lamp stays up. A reply turns attention to the Otter’s book. |
| [CH14 · District Dyer](district-dyer/rig.blend) | A smiling brass visor, gathered cap and split apron face the desk vat. The brush pivots above the apprentice’s scarf. | Swap the assignments for Paint. Read the numbered plates to check membership. |
| [CH15 · Voice Finch](voice-finch/rig.blend) | A crest, swept tail, ear cup and speaking tube. Two feet grip a brass perch. Its own two feet rest on the SPARES plaque. | Move the lead to the office socket for Trill. In **Phone bench** send the phone and workstation letters. Only this profile gives the two sources different treatment. |
| [CH16 · Native Ferryman](native-ferryman/rig.blend) | A broad oilskin brim, pale beard, short hawser and banded oar. Tarred boots stand past the east loom. | Select **Plaques**. Read both ends for Sound. West and East give a plain arrival different VLANs. This inspection sends no letter. |
| [CH17 · Tag Weaver](tag-weaver/rig.blend) | An enamel moth with two hinged wing pairs, glowing antenna tips, an open thread loop and a small pierced tag. | Stitch follows a tagged span copy. Try **East only**. The weaver can show the crossing even when the far loom rejects the copy. |
| [CH18 · Root Bailiff](root-bailiff/rig.blend) | A square cap, robes, papers and short rosewood stamp on the right of the scales. | Verify either bridge election for Seal. The common hearing leaves the signed crew’s order separate. |
| [CH19 · BPDU Courier](bpdu-courier/rig.blend) | A winged postal automaton on spring shins, with a vermilion strap and folded dispatch. | Hear the case without Alder for Report. Press **9** for Cedar’s receiving cost and sending port. A bridge report leaves ordinary delivery unconfirmed. |

## Editing and export

Open a native file in Blender 5.2.1 LTS with automatic scripts disabled. The [waterside](../rooms/waterside.md) and [court](../rooms/heights.md) surveys supply the orthographic gameplay cameras. Each covers 20 metres at 29° down on a nominal 1200 × 540 plate. Drawing units are 60 to the metre. The root follows its original survey pin. The local offset puts the feet on the actual deck or plaque and leaves room at the walking marks. Both reference travellers and the survey surfaces remain available for inspection in Blender.

Turn on overlays for **01 · Hinges and pose handles**. Stand begins at frame 1, the second action at frame 21. Each has keys at offsets 0, 8 and 18 at 24 Hz. Keep body, support and falloff fixed, and keep the Falloff vertex alpha on the floor patches. The [adapter](../../../src/ui/iron-cast.ts) chooses a strip from the live readings. Low detail and reduced motion use the settled pose. The room study is hidden when the matching model registers successfully. Text play has no dependency on a GLB.

In a disposable copy at the repository root, reopen the saved masters and reimport the exported geometry with the [exporter](export_cast.py). The command replaces each GLB and survey in that copy. It checks the registered camera, boots, supporting surfaces and all 19 samples per strip. The saved masters are the reproducible inputs.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
C=assets-src/spec002/characters
E=docs/evidence/spec002/T113
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$C/export_cast.py" -- CH13 CH14 CH15 CH16 CH17 CH18 CH19
node "$E/roster.mjs" | cmp - "$C/roster-13-19.json"
node "$E/geometry.mjs" | cmp - "$E/geometry.json"
node "$E/silhouettes.mjs" | cmp - "$E/silhouettes.json"
npm run test:domain -- tests/presentation/district-cast.test.ts --maxWorkers=1
```

For reconstruction only, the [builder](build_cast.py) calls [shared drawing tools](cast.py) and the [seven designs](district_cast.py). Running it replaces the named Blender master including hand edits. In a separate copy use the same Blender options above with `--python "$C/build_cast.py" -- CH13` and repeat one character at a time.

The project supplied the [portrait designs](../../../src/ui/resident-portraits.ts), rooms, dialogue, apprentice and Photon. Codex assisted with original Blender modeling and animation. No external models, textures or image-generation jobs were used. Garments, tools and perches belong to the actors and contribute no prop or portrait counts. The two returning travellers carry their existing credits. Keep attribution and describe modifications under [CC BY 4.0](../../../LICENSE-ASSETS) for original art and writing to the extent controlled by the project. Scripts use [Apache-2.0](../../../LICENSE). Retain applicable [notices](../../../THIRD_PARTY_NOTICES.md).

Copyright 2026 John Capobianco / Network Quest · CC BY 4.0
