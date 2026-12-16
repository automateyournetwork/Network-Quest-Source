# From the roof to the last post

[Cast register](roster-20-25.json) · [Compare the playable views](../../../docs/evidence/spec002/T114/residents.html) · [Verification](../../../docs/evidence/spec002/T114/verification.md)

The [allocation](../asset-manifest.json) assigns these six residents to C08, C10, C11 and C12. Each has a separate [compendium entry](../../../content/spec002/characters.json). Press **C**, choose the resident and tab to **Talk**. If a portrait fails, the retry control may come first. Press Enter to see their words and field note. **L 5** reads the station in each room, including with the Text scene selected.

| Resident and editable master | What to look for | What to try |
| --- | --- | --- |
| [CH20 · Rooftop Swift](rooftop-swift/rig.blend) | Indigo pinions, a forked tail and a red silk tie. Both feet grip the saddle fixed to the easterly antenna. PR099 supplies the leg tag. | Read the beacons to lift the wings. Check the register separately. |
| [CH21 · Association Keeper](association-keeper/rig.blend) | An owl with a watch chain, brass monocle and bound index on its right wing. Its talons curl over the front crossbar. | Check the register. The Keeper consults the book even for an absent entry. In the wrong district the radio ACK and desk receipt disagree. |
| [CH22 · LACP Chainwright](lacp-chainwright/rig.blend) | A six-footed shell crawler in a foreman’s cap. Follow the alternating links below the claw to the small hanging weight. | Read Po7 to raise the test chain. Compare the two capstans and check the desk separately. |
| [CH23 · Optical Diver](optical-diver/rig.blend) | Lead soles under a canvas suit, a loop of return hose and twin lights behind the riveted faceplate. | Check the members. The Diver turns the lens toward the readings. Lose the second member and follow the remaining data path. |
| [CH24 · Mirror Inspector](mirror-inspector/rig.blend) | A bowler, turned-up collar and polished glass beside the docket. The witness at the opposite end is the existing Recursive. | Send a gateway request during the hearing. The mirror turns on a silent probe and a confirmed one. Check the receiving port. |
| [CH25 · Wilderness Postmistress](wilderness-postmistress/rig.blend) | Silver hair, spectacles and a folded envelope held against the dark coat beside the last post. | On the service route send the letter to the gateway. She presents the local receipt while the road remains closed. |

## Working with the six rigs

Use Blender 5.2.1 LTS with automatic scripts disabled. The native files keep the registered 20 metre orthographic camera, both scale travellers and the local bearing surfaces. The camera looks down 29°. Each drawing unit is one sixtieth of a metre on a 1200 × 540 plate. The model root follows the original pin. Local offsets align the feet and leave room for the player. In particular, the Diver stands one and a half boards north of the pin to clear Photon at the eastern stop.

Turn overlays on to see **01 · Hinges and pose handles**. Scrub frames 1–19 for Stand or 21–39 for the work gesture. Each strip has keys at offsets 0, 8 and 18 at 24 Hz. Keep the support and vertex alpha falloff fixed. The [adapter](../../../src/ui/iron-cast.ts) hides the matching study after validating the actor and both strips. Low detail and reduced motion use the settled pose. The station provides every observation, including missing readings.

In a disposable copy, reopen the saved masters and reimport the exported files. The [exporter](export_cast.py) replaces the GLBs and surveys. Compare the output against the recorded roster, geometry and projected masks.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
C=assets-src/spec002/characters
E=docs/evidence/spec002/T114
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$C/export_cast.py" -- CH20 CH21 CH22 CH23 CH24 CH25
node "$E/roster.mjs" | cmp - "$C/roster-20-25.json"
node "$E/geometry.mjs" | cmp - "$E/geometry.json"
node "$E/silhouettes.mjs" | cmp - "$E/silhouettes.json"
npm run test:domain -- tests/presentation/final-cast.test.ts --maxWorkers=1
```

For a fresh reconstruction, substitute `--python "$C/build_cast.py" -- CH20` with the same Blender options. Repeat separately for each desired resident. The [builder](build_cast.py) calls [the six designs](final_cast.py) and replaces the corresponding master, including any hand edits. Save those edits separately. Reopening saved masters gives the reproducible export inputs.

The project supplied the rooms, travellers, [portraits](../../../src/ui/resident-portraits.ts) and dialogue. Codex assisted with original Blender modeling and animation. These models use no outside assets or generated images. Worn items and supports belong to these actors, with PR099 remaining its own T117 asset. Keep attribution and describe modifications under [CC BY 4.0](../../../LICENSE-ASSETS) for art and writing to the extent controlled by the project. Scripts use [Apache-2.0](../../../LICENSE). Retain the applicable [notices](../../../THIRD_PARTY_NOTICES.md).

Copyright 2026 John Capobianco / Network Quest · CC BY 4.0
