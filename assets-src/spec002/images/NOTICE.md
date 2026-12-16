# Painted scenery for the Iron City

December 13, 2026 UTC · [36 original paintings](scene-layers.json) · [Game views and verification](../../../docs/evidence/spec002/T119/verification.md)

Credit **John Capobianco / Network Quest** for the original game and art direction. Codex assisted with composition, prompts, selection, camera placement, integration and verification. OpenAI’s built-in image generator produced all 36 PNGs. The project offers the material it controls under [CC BY 4.0](../../../LICENSE-ASSETS). Credit the project and identify any changes you make. The [exporter](export-scene-layers.mjs), adapters and tests use [Apache 2.0](../../../LICENSE).

## Sources

Each room uses three separate text-only generations. The 33 new pictures were generated on December 13 UTC. The Canopy uses three December 12 paintings from [its original record](canopy/NOTICE.md). Its speaker portraits have a separate purpose. See the [rights inventory](../../../docs/evidence/spec002/source-rights.md) and [December 12 tool terms record](canopy/NOTICE.md#tool-terms-reviewed-december-12) for the attribution and scope of the project’s rights. The service did not expose the applicable account agreement. The project does not claim exclusivity over generated material.

The [scene register](scene-layers.json) links each untouched original, exact submitted request, local event label, UTC interval, normalized output hint, gameplay export, placement and registered camera. The return logs describe the tool result. The accompanying PNG carries the original image payload. No model revision or seed was exposed. Game views, camera surveys and prior paintings guided the written prompts. No reference images were supplied, and there were no edits to the returned PNGs.

| Room | Distance | Middle or near left | Near or near right |
| --- | --- | --- | --- |
| [Threshold Customs](C01/) | [Rift](C01/distance.png) | [Grille](C01/middle.png) | [Parcel chute](C01/near.png) |
| [Frame Foundry](C02/) | [Roof vents](C02/distance.png) | [Cooling racks](C02/middle.png) | [Service hatch](C02/near.png) |
| [Brass Address Exchange](C03/) | [Bell district](C03/distance.png) | [Gallery windows](C03/middle.png) | [Bellrope](C03/near.png) |
| [The Seal’s Quay](C04/) | [Tide pools](C04/distance.png) | [Lantern barges](C04/middle.png) | [Piling](C04/near.png) |
| [District Dyers](C05/) | [Dye terraces](C05/distance.png) | [District awnings](C05/middle.png) | [Swatches](C05/near.png) |
| [Tagbridge](C06/) | [Ravine](C06/distance.png) | [Derricks](C06/middle.png) | [Bridge support](C06/near.png) |
| [The Root Court](C07/) | [Suspended roots](C07/distance.png) | [Jury balconies](C07/middle.png) | [Bailiff’s curtain](C07/near.png) |
| [Rooftop Aviary](C08/) | [Slate roofs](C08/distance.png) | [Relay towers](C08/middle.png) | [Feathered parapet](C08/near.png) |
| [Spanning Tree Canopy](canopy/records/) | [Lower Tramways](canopy/originals/tramways.png) | [Haulage drum](canopy/originals/haulage.png) | [Chain mooring](canopy/originals/mooring.png) |
| [Chain Ferry](C10/) | [Tidal basin](C10/distance.png) | [Chain sheds](C10/middle.png) | [River foam](C10/near.png) |
| [Hall of Echoes](C11/) | [Reflected arches](C11/distance.png) | [Listening gallery](C11/middle.png) | [Witness curtain](C11/near.png) |
| [Wilderness Postern](C12/) | [Wilderness road](C12/distance.png) | [Mail vaults](C12/middle.png) | [Delivery bags](C12/near.png) |

## Reproduction and placement

From the project root use the pinned Node runtime, cwebp 1.6.0 and FFmpeg 9.0.1. The command compares each file with its recorded SHA-256, including the room export and camera survey. It encodes each full image in memory at quality 90, method 6 and alpha quality 100. It prints the event ID, output size, digest and counts of transparent and dense alpha samples for each cutout. The two counts use alpha 0 and alpha 224–255 respectively.

```sh
node assets-src/spec002/images/export-scene-layers.mjs
```

In a disposable copy, append `--write` to restore the 33 new WebPs. The three Canopy files are always read-only in this exporter. Use the [Canopy exporter](canopy/export.mjs) for those. A new generation needs its own record.

The [room adapter](../../../src/ui/iron-art.ts) and [Canopy adapter](../../../src/ui/canopy-art.ts) keep the source aspect ratios. Panoramas occupy the openings between the beams. Camera-relative cutouts frame the ironwork. The main room camera supplies perspective cues through scale, occlusion and colour. Native controls, magnified readings and the deck switches stay independent of the paintings.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
