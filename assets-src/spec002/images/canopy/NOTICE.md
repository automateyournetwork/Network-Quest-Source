# Painted plates and speaker portraits for the Spanning Tree Canopy

December 12, 2026 · C09 · [Generation and placement manifest](manifest.json) · [Matched game views](../../../../docs/evidence/spec002/T063/comparison/README.md)

Credit **John Capobianco / Network Quest** for the original game, characters and art direction. Codex assisted with composition, prompting, selection, registration, integration and verification. OpenAI’s built-in image generator produced all five original PNGs. The project offers its controlled rights in this art, its input drawings and its documentation under [CC BY 4.0](../../../../LICENSE-ASSETS). Credit the project and identify changes when redistributing or remixing. The [guide capture](guides.mjs), [exporter](export.mjs), runtime and tests use [Apache 2.0](../../../../LICENSE).

## Originals and inputs

Each request file contains the complete submitted prompt and transparency choice. Each return record has the observed UTC interval, output hint with the home directory normalized and a local event label. The service exposed no seed or model revision. The returned image data is preserved in the corresponding unchanged PNG. Paths in the request log are relative to the repository. Local absolute paths for those exact inputs were used at generation time.

| Subject | Reference supplied to the tool | Original and web export | Job |
| --- | --- | --- | --- |
| Lower Tramways | Text only | [PNG](originals/tramways.png) · [WebP](../../../../public/assets/spec002/images/canopy/tramways.webp) | [Request](records/tramways.request.json) · [Return](records/tramways.return.json) |
| Copper haulage drum | Text only | [PNG](originals/haulage.png) · [WebP](../../../../public/assets/spec002/images/canopy/haulage.webp) | [Request](records/haulage.request.json) · [Return](records/haulage.return.json) |
| Chain mooring | Text only | [PNG](originals/mooring.png) · [WebP](../../../../public/assets/spec002/images/canopy/mooring.webp) | [Request](records/mooring.request.json) · [Return](records/mooring.return.json) |
| Spanning Tree | [T061 drawing](../../../../src/ui/canopy-tree.svg) rendered as a [720 × 720 PNG](inputs/tree.png) | [PNG](originals/tree.png) · [WebP](../../../../public/assets/spec002/images/canopy/tree.webp) | [Request](records/tree.request.json) · [Return](records/tree.return.json) |
| Switchmaster | [T061 drawing](../../../../src/ui/canopy-switchmaster.svg) rendered as a [720 × 720 PNG](inputs/switchmaster.png) | [PNG](originals/switchmaster.png) · [WebP](../../../../public/assets/spec002/images/canopy/switchmaster.webp) | [Request](records/switchmaster.request.json) · [Return](records/switchmaster.return.json) |

The two T061 source drawings depict original fictional characters. Chromium rendered each vector at 720 × 720 as an edit target. The T062 gameplay frame guided camera placement. Layer 1 gameplay served as a visual reference only. Neither game frame was uploaded. No third-party photographs, identifiable people, vendor marks or external art were provided.

## Tool terms reviewed December 12

OpenAI’s [Terms of Use](https://openai.com/policies/terms-of-use/) and [Services Agreement §4](https://openai.com/policies/services-agreement/) describe input permissions and output ownership to the extent the law allows. Both list January 1, 2026 as their effective date. The [Service Terms](https://openai.com/policies/service-terms/) updated November 13, 2026 address visual inputs and personal likenesses. The tool did not expose the account-specific agreement. The license above covers what this project controls. The project makes no claim of exclusivity over machine-generated material.

## Reproduction and placement

Run from the repository root in a disposable copy with the pinned Node and Chromium versions and `cwebp` 1.6.0. The first command recreates both guide rasters. The second compares every original, input, request, receipt and runtime export against its recorded digest and regenerates each compressed output in memory. `--write` on the second command saves the verified outputs. New artwork requires a new generation record.

```sh
node assets-src/spec002/images/canopy/guides.mjs
node assets-src/spec002/images/canopy/export.mjs
```

The exporter preserves aspect ratio and encodes each complete image at quality 90, method 6, alpha quality 100. The two near plates keep their transparency. Dimensions, paths and digests are recorded in the [manifest](manifest.json).

The [camera adapter](../../../../src/ui/canopy-art.ts) anchors the skyline to the 1200-unit horizontal survey. A cool filter keeps the distance behind the amber signal glass. Only the two objects at the front follow the bottom of the frame, clear of the character walk marks. The [dialogue adapter](../../../../src/ui/canopy-dialogue.ts) uses one portrait at a time, with the original drawing as the first fallback. The unpainted sky, SVGs and rasterized input guides do not add to the three-layer, two-portrait count.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
