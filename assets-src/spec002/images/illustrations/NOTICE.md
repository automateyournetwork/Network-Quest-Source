# Compendium portraits and instrument plates

December 13, 2026 UTC · [Full register and request paths](../illustrations.json) · [Game comparisons](../../../../docs/evidence/spec002/T120/verification.md)

Credit **John Capobianco / Network Quest** for the original characters, objects and art direction. Codex assisted with prompts, selection, gameplay integration and testing. OpenAI’s built-in image generator produced the paintings. The project offers what it controls in this art and documentation under [CC BY 4.0](../../../../LICENSE-ASSETS). Credit the project and identify any changes. The [exporter](../export-illustrations.mjs), typesetting and verification code use [Apache 2.0](../../../../LICENSE).

## Jobs and rights

The [T106 allocation](../../asset-manifest.json) identifies each game image by subject, purpose, room, source and export path. T120 adds [23 portraits](../portraits/) and 24 instrument paintings. The two December 12 Canopy portraits, their edit targets, original jobs and existing dialogue placements retain their [T063 attribution](../canopy/NOTICE.md). See the [tool terms record](../canopy/NOTICE.md#tool-terms-reviewed-december-12) and [source rights inventory](../../../../docs/evidence/spec002/source-rights.md). The service exposed no account-specific agreement, seed or model revision. The project claims no exclusivity over generated material.

The new jobs used written descriptions only. Project character rigs, engravings and room machinery informed the descriptions. No external references, photographs or image inputs were submitted. Each PNG preserves the returned bytes. The adjacent request contains the full prompt and transparency setting. The return record contains the local event name, UTC request and completion times, returned field names and tool output hint. The hint replaces the local Codex home with `$CODEX_HOME`. The PNG holds the image payload separately. The [discarded address stamp](../rejected/C03/) showed nine blocks. Its request, receipt and original remain for audit. Only the second enamel stamp is exported. The application prints exactly eight type cells on its face.

## Placement and export

Open Compendium with **C**. Select a local Resident to see their portrait and choose Talk. The Switchmaster also appears in the Canopy conversation and at the Exchange. In the Compendium, choose **Instrument plates** or press **P** outside a selector. Press **1** or **2** for the local pages. The field list, captions and text scene expose the readings independently of the images. Measurement values come from room data and the player's recorded observations. The original paint supplies no measurements or verdicts.

Run `node assets-src/spec002/images/export-illustrations.mjs` from the repository root using the pinned Node runtime and cwebp 1.6.0. The exporter checks the register, jobs and inputs, re-encodes all 49 whole images and compares the distributed WebPs byte for byte. Portraits use 384 × 384 and plates 576 × 384 at quality 90 and method 6. In a disposable copy, `--write` restores the 47 new derivatives. The two existing Canopy images remain read-only here.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
