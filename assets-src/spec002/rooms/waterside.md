# Iron City at the water’s edge

[Matched gameplay views](../../../docs/evidence/spec002/T108/harbour.html) · [Checks and measured performance](../../../docs/evidence/spec002/T108/verification.md) · [Production register](../asset-manifest.json)

## Editable architecture

| Registration | Source | Survey | Export | Native objects | Materials | Triangles in all groups | Export bytes |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `spec002:ASSET-ARCH-C04` | [The Seal’s Quay](C04/room.blend) | [C04](C04/survey.json) | [C04](../../../public/assets/spec002/rooms/C04/room.glb) | 3,892 | 62 | 118,448 | 2,872,284 |
| `spec002:ASSET-ARCH-C05` | [District Dyers](C05/room.blend) | [C05](C05/survey.json) | [C05](../../../public/assets/spec002/rooms/C05/room.glb) | 3,878 | 59 | 139,730 | 3,222,412 |
| `spec002:ASSET-ARCH-C06` | [Tagbridge](C06/room.blend) | [C06](C06/survey.json) | [C06](../../../public/assets/spec002/rooms/C06/room.glb) | 3,616 | 55 | 121,880 | 2,869,496 |

Each survey gives the two orthographic cameras, Blender version, SHA-256 of both source and export, groups, and projected anchor positions. The first camera uses the Canopy’s 20 m frame at 29° with a 1200 × 540 working plate. In the native drawing positive X goes east, Y goes north and Z goes up. Sixty units span one metre. In the game a taller view adds space above and below the plate. The second camera centers on the instrument at 3.25∶1.

| Source | Gameplay camera | Tool columns in drawing units | Magnifier and center | Cast anchors | Reserved prop anchors |
| --- | --- | --- | --- | --- | --- |
| Quay | `C04_camera` | 225, 552, 952 | `C04_lens` at (552, 337) | CH02, CH12, CH13 | PR042–054 |
| Dyers | `C05_camera` | 418, 554, 690 | `C05_lens` at (554, 313) | CH14, CH15 | PR055–066 |
| Tagbridge | `C06_camera` | 344, 588, 832 | `C06_lens` at (588, 219) | CH16, CH17 | PR067–080 |

The cast and prop anchors preserve the frozen lot assignments. The ARP Seal with an open ledger, the District Dyer with a wheel key and the Tag Weaver with curved wings and a woven ticket are local room assemblies. Their removable collections let the later character artists replace them. Keep the visible instrument fittings in register when working on the 39 separate T116 props. These three architectural models count only toward T108.

## Working parts

**Quay.** The pier looks through a swinging press at a lapped skiff. A copper roof shelters the peer. A curved gate marks the gateway. The P2 and P3 tabs track the two filed local receipts independently. The seal on the current letter clears on the next letter and shows a question mark on timeout. Only the local handoff is known.

**Dyers.** A bevelled cast frame stands on four feet under each enamel vat. The rising main, service gears and socket stay fixed. Swapping assignments exchanges the contents and the sun 10 and diamond 20 plates. Moving the lead changes its socket independently. A spare is available at the west office. The instrument provides exact port names, addresses and counts, including the east results.

**Tagbridge.** Pinned sheaves take the load of two suspension ropes above the gorge. Two lattices support the approach walks. The west and east stencil shutters stay independent. The hanging shuttle reads Ready, No copy, Untagged, Tag 10 or Tag 20 from the actual span. A visible tag can coexist with an east refusal. The crossing slip retains the admission decision, link counts and bytes.

The [live register](../../../src/ui/waterfront.ts) feeds one set of switches to the main scene, magnifier and equivalent Look text. The registered contacts `walk_entry`, `walk_0`, `walk_1` and `walk_2` each have a corresponding Photon position. Walk 5 alternates the two sides of the instrument. The third mark is reserved. Lamp apertures, deck contacts and bevels are part of the fixed vertex lighting. The live light wash and mobile shadows use the shared [room renderer](../../../src/ui/iron-scene.ts).

## Open and export

Blender 5.2.1 LTS opens every file from local geometry. The optional [builder](workshops.py) uses [the waterfront drawing](waterside.py) and **replaces** a selected native scene. Preserve manual edits before rebuilding. Run only the second command below to export an existing native scene. Replace C04 with C05 or C06 as needed.

```sh
room=assets-src/spec002/rooms
blender --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 --python "$room/workshops.py" -- C04
blender --background --factory-startup --disable-autoexec -noaudio -t 2 --python-exit-code 1 --python "$room/export_workshop.py" -- C04
```

The [exporter](export_workshop.py) reopens the saved source without scripts. It checks both boot soles, all four walk surfaces, the cast, reserved seats, tool columns and camera center before evaluating the bevels and materials. The exported GLB carries self-contained vertex color and separate switch groups. The [original apprentice](../../../public/assets/models/CH01.glb) and [Photon](../../../public/assets/models/CH03.glb) share their existing IDs and licences. They appear in the native preview and load separately in play.

Original Codex-assisted Blender modelling, machining strokes, portraits in relief, lighting and scene design by John Capobianco and Network Quest, 2026. Native scenes, exports and surveys use [CC BY 4.0](../../../LICENSE-ASSETS). Code uses [Apache-2.0](../../../LICENSE). No external textures, stock art or fonts are needed for these models.
