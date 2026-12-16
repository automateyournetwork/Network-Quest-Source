# Five witnesses of the Iron City

[Production roster](roster-01-05.json) · [In the game](../../../docs/evidence/spec002/T111/cast.html) · [Placement and access checks](../../../docs/evidence/spec002/T111/verification.md)

John Capobianco / Network Quest, 2026. The [asset license](../../../LICENSE-ASSETS) covers the original art and poses under CC BY 4.0. [Apache-2.0](../../../LICENSE) covers original code. Keep attribution, the applicable [third-party notices](../../../THIRD_PARTY_NOTICES.md) and a description of changes. Codex assisted with Blender modeling, export and integration using project sources. The four new masters have no external libraries or image textures.

## Find a resident

| Allocation and editable figure | On the stage | Clip order |
| --- | --- | --- |
| [CH01 · Switchmaster](switchmaster/rig.blend) | In Root Court the two brass keys hang from the coat. Walk to the scales for the mirror, then explain an election to see the nod. The lenses, hair rolls, raised cap badge and hinged mirror frame are separate pieces. | Stand, Mirror, Nod |
| [CH02 · ARP Seal](arp-seal/rig.blend) | Two paddles hold the registrar above a woven mat. Use the press. On a cache miss the near flipper lifts for a request. The head turns at a reply. The opposite flipper stamps the envelope. Silence holds the seal up. | Stand, Call, Listen, Stamp, Wait |
| [CH03 · Spanning Tree](spanning-tree/rig.blend) | At Cedar C2, pin a prediction and step through the crossing. The little leaf carries a receipt only on a confirmed return. The [accepted witness](spanning-tree/README.md) retains its 22 bones and separate registered replay. | Listen, Loss, Settle, Probe, Return |
| [CH04 · The Recursive](recursive/rig.blend) | Enter an open Hall hearing. The collector stands on a dark ledge between two bearing posts. Walk to bring the two wax seals forward. The beak, double lenses, rim lamps and coat tails are modeled in depth. Question the mirror with R. | Stand, Offer |
| [CH05 · Ledger Moth](ledger-moth/rig.blend) | At the Exchange, walk to the clock. The wing hinges open above the register stack. Four feet support the body while two forelegs hold the bookmarks. Open the compendium and select Ledger Moth to talk. | Stand, Bookmark |

The [allocation](../asset-manifest.json) stays frozen. Each actor occupies one place in the roster. The approved Tree has one model identity and a separate resident key. The two returning travellers are scale guides credited in the [original register](../../manifest.json). Their study meshes stay in the native files. The game loads the original apprentice and Photon separately. Props worn or held by the cast, the witness’s two envelopes, the callable portrait and the live view in the Quay press earn no additional count.

## Edit a new master

Open a saved rig with automatic scripts disabled and enter camera view. The camera looks down 29° across 20 metres. The reference plate is 1200 × 540, or 60 units per metre. The game adjusts vertical coverage to the viewport while retaining the horizontal projection. The resident pin, walks, Photon marks and contact gaps are in the individual surveys for [C07](switchmaster/survey.json), [C04](arp-seal/survey.json), [C11](recursive/survey.json) and [C03](ledger-moth/survey.json). The [Tree survey](../../../docs/evidence/spec002/T064/verification.md) includes its six end marks.

Turn overlays on to expose the empty controls in **01 · Hinges and pose handles**. Each moving assembly is parented to a rotational handle at its pivot. The body stays at its named room pin. The remaining collections separate the moving parts, supporting surfaces and scale guides. Material names, color, roughness, metal and emission remain editable. Preserve the per-vertex alpha layer called `Falloff` on the contact patches.

The timeline markers follow the table, starting at frames 1, 21, 41, 61 and 81 as needed. Each strip has keys at offsets 0, 8 and 18. The exporter samples all 19 instants at 24 Hz. Scrub the last frame for the held pose used in low detail and reduced motion. The Tree follows its original [one-second timing](spanning-tree/README.md).

## Reopen and export

Run in a disposable project copy at its root. The exporter reads each saved master, validates boots and contact surfaces, bakes lighting and merges the colored geometry into one mesh per rigid assembly. A separate transparent ground mesh stays on the pin. It reimports the runtime GLB in Blender and checks clips, vertex colors and triangle counts. Re-exporting replaces the binaries and surveys. Compare those hashes with the roster and update the production record after an intentional change.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
cast=assets-src/spec002/characters
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$cast/export_cast.py" -- CH01 CH02 CH04 CH05
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$cast/spanning-tree/export_rig.py"
npm run test:domain -- tests/presentation/iron-cast.test.ts tests/presentation/canopy-rig.test.ts --maxWorkers=1
```

The [builder](build_cast.py) replaces a native file. Use it only to reconstruct the initial modeled figure in a separate copy. It reads the original furnished room, preserves its camera, marks, support and scale references, then builds the actor with the [drawing tools](cast.py) and [individual performances](performers.py). The [lighting and export script](export_cast.py) follows the project’s Canopy and workshop bakes. For example, this rebuilds just the registrar.

```sh
"$B" --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python "$cast/build_cast.py" -- CH02
```

## Mounting another cast member

The [room adapter](../../../src/ui/iron-scene.ts) loads each entry from the [resident list](../../../src/ui/iron-cast.ts) on demand. Each entry identifies the allocation suffix, directory, clip names and a pose selected from current observations. A room can have several entries. The root mesh carries the asset, resident and anchor identities. The adapter requires a matching pin, a shade mesh and all gestures before hiding an older room study. It keeps the actors out of the tool magnifier. A pose supplies no evidence. The labeled instrument, field notes and speech remain available without graphics.

The C11 GLB currently carries a foreground camera, two stops and city tailoring derived from C07. Its ground survey matches the hearing’s engraved stage. Keep its named C11_CH04 pin when the furnished Hall arrives in T110. Use the room’s camera and travellers once, and mount the CH04 body at the pin. The [T121 assignment](../../../specs/002-data-link-iron-city/tasks.md) reserves a separate rendered witness sheet derived from this figure and that set.

Copyright 2026 John Capobianco / Network Quest · CC BY 4.0
