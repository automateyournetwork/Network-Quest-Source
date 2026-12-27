# Images for the Hall and the lanterns

December 20, 2026 · [T089 register](reference.json) · [Review and placements](../../../docs/evidence/spec007/T089/verification.md)

Credit **Network Quest — John Capobianco and contributors** for the original
characters, writing and art direction. The project offers the rights it controls
in the images and documentation under [CC BY 4.0](../../../LICENSE-ASSETS).
Retain credit, this notice, the source and license links, and identify any changes.
The [exporter](export-reference.mjs), scene integration and tests use
[Apache 2.0](../../../LICENSE). The [project source address](https://github.com/automateyournetwork/Network-Quest-Source)
covers earlier releases. The new Wilderness files are local candidates.

## How the paintings were made

Codex prepared prompts from the [production brief](../../../content/spec007/production.json),
viewed the project’s W05 and W21 Blender plates and earlier Seal, Customs Heron and
Cache Otter portraits, selected outputs, placed the layers and ran technical checks.
The register lists the five design references separately. Only written descriptions
went to OpenAI’s built-in image generator. No image uploads, third-party art, API
scripts, keys, live game service or player data were used.

Each original PNG has a neighboring request with the verbatim prompt and
transparency flag. The return record gives a local event ID, observed UTC times,
returned field names and tool hint with the local Codex home normalized. The
PNG preserves the bytes supplied by the tool. The service did not expose a
seed, model revision or account agreement. The [first Longshot](rejected/longshot.png)
has a stray eye in the telescope. Only the [second](portraits/longshot.png)
appears in dialogue. The twins share one portrait.

Keep the [T006 rights inventory](../../../docs/evidence/spec007/T006/provenance.md#license-and-credit-inventory)
and [earlier tool terms record](../../spec002/images/canopy/NOTICE.md#tool-terms-reviewed-december-12)
with the generation records. Applicable terms depend on the account. The register
links the [Terms of Use](https://openai.com/policies/terms-of-use/),
[Services Agreement](https://openai.com/policies/services-agreement/) and
[Service Terms](https://openai.com/policies/service-terms/).
No claim of exclusive rights, legal clearance or human acceptance is made.
Preserve the separate [Iron City credits](../../spec002/images/illustrations/NOTICE.md)
for the unmodified ARP Seal portrait at the dock. It contributes zero new portraits.

## Reproduction

From the repository root, run `node assets-src/spec007/images/export-reference.mjs`
using the pinned Node runtime and libwebp tools 1.6.0. It checks the roster,
hashes, job records, dimensions, alpha and 19 whole-raster WebP encodes byte
for byte. In a disposable copy, `--write` restores the 19 indexed WebPs.
CSS places and clips the ends of each foreground and the outer garlands.
All labels, addresses and actions stay in the existing game controls.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
