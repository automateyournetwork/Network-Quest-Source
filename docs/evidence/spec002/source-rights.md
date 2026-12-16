# T005 · Source rights and editable media

> This is a historical rights record. The four sample links now open the corresponding files in the distribution. The original sizes, hashes and dates describe the review copies. Use the [distribution register](../../source-derivatives.json) and the two source indexes to verify current files. References to internal reports are retained as plain text.

December 4, 2026 · Software reviewer `codex-exec/006-T005` · Assignment revision `9ac4c7689b35600d3a3d80b75558e9e0a075ee2d` · IC-A11, C5/C11/C13.

The Iron Threshold supplies one shipped model, one image in two editable forms and one two-track audio project. All four files matched their public retrieval receipts, totaling **42,519,131 bytes**. The license inventory and local file checks passed. The coordinator subsequently verified a fresh public download, reopened the scene in Blender and matched the audio project to the recorded native Audacity reopen. [Coordinator verification](#coordinator-verification) T002 release baseline (private historical evidence) · Verifier (private historical evidence)

## Rights inventory

The shipped commit `a6e610ec021c39ba17ddd9547d93aa5cf974066e` and the assignment revision have identical source indexes, media manifests, dependency locks, license registers and player credits. The index pins media commit `33db08b7ba26cdcbcac5460229f8cf484c7db5e8`. It lists 2,067 files, including all 929 source paths declared by the 396 primary records and two additional renditions. The city catalog at the assignment revision registers rooms, objectives and rules. City media will acquire their own asset records as production proceeds. [Source index](../../../assets-src/source-index.json) · [City catalog](../../../content/spec002/catalog.json)

| Material | Terms and attribution | Where to find the evidence |
| --- | --- | --- |
| Original code and production scripts | Apache-2.0. Retain the license and applicable attribution notices and identify modified files. | [Code license](../../../LICENSE) · [Project notice](../../../NOTICE) |
| Original writing, guides, editable art and sound | CC BY 4.0 for rights the project controls. Modification, redistribution and commercial reuse carry the supplied creator credits, project and license links, and an indication of changes. | [Creative-work license](../../../LICENSE-ASSETS) · [Contribution terms](../../../CONTRIBUTING.md) · [Per-asset credits](../../../public/credits/media.html) |
| Dependencies, tools and incorporated material | The lock inventory identifies each package's upstream terms. The distribution register preserves component notices. The MIT Spec Kit scaffold and MPL-covered sources have separate source notices. The music model, voice model, training-data credits and production tools have their own terms. | [Dependency inventory](../../../licenses/DEPENDENCIES.md) · [Source-checkout notices](../../../THIRD-PARTY-NOTICES.md) · [Distribution notices](../../../THIRD_PARTY_NOTICES.md) |
| Generated and composite assets | Use the asset's recorded input permissions, dated output terms, original generation, derivatives and credits. Embedded components keep their attribution. Cited curricula and historical games are research references. Incorporating their materials would require a reuse grant for the specific material. | [Media manifest](../../../assets-src/manifest.json) · [Contributor license guide](../../licenses.md) · [Production provenance](../../../THIRD_PARTY_NOTICES.md#images-models-and-sound) |

`python3 tools/credit-register.py` verified both lock hashes, 109 npm and 45 Composer packages, 203 notice copies, 398 rights-backed renditions, 424 public media files and both player credits registers. These counts describe the inherited release.

## Public samples and terms

The links address the immutable source bytes. T157 downloaded all indexed files anonymously on November 28. T158 independently fetched these four files as part of its 17-file HTTPS audit. Each digest below matched that audit in this assignment. I also compared the three assets' source, export and rights fields with the media commit. All matched, including the bytes of every referenced notice, terms snapshot and input-permission file. Public download record (private historical evidence) · Per-file public receipt (private historical evidence)

| Editable source | Bytes | SHA-256 |
| --- | ---: | --- |
| [R12 Blender scene](../../../assets-src/rooms/R12.blend) | 2,274,782 | `18c48e07761f0e066d5c08f45f2c00aefb881880e46f1004a727e2a5aadf17ab` |
| [Foreground, raw generation](../../../assets-src/images/R12/originals/foreground.png) | 838,794 | `420f868e6dedcc020dcd0725f42f2904986dbc12838d0c816b60286f4a255df2` |
| [Foreground, registered master](../../../assets-src/images/R12/registered/foreground.png) | 18,419 | `3a9477f784cdffc83a34a735e5227ba314918604c3830ff65a903c68baa175ed` |
| [R12 Audacity project](../../../assets-src/audio/T126/projects/r12.aup4) | 39,387,136 | `761c686943a36dce1e3275bd4e9b34e6462f08a516c1da1add0d664042323915` |

- **Architecture** (`spec001:ASSET-ARCH-R12`). John Capobianco, with Codex-assisted modeling and placement. The architecture and lighting use CC BY 4.0. The packed room plates, character models and equipment retain their source credits. The native scene also supplies the architecture GLB. [Room notice](../../../assets-src/rooms/R11-R12-NOTICE.md) · [Hash-bound rights record](../spec001/media-audit/records/ARCH-R12/rights.json)
- **Foreground** (`spec001:ASSET-LAYER-R12-foreground`). John Capobianco / Network Quest directed the artwork. OpenAI image generation used the project's camera guide and earlier room image. The production record identifies both inputs, the prompt and the returned PNG. The registered layer supplies the WebP export. CC BY 4.0 covers project-controlled rights. The November 27 terms record documents the publicly available provider terms and leaves the account-specific agreement unknown. [Generation settings](../../../assets-src/images/R12/foreground.settings.json) · [Image notice](../../../assets-src/images/T119/NOTICE.md) · [Input permissions](../../../assets-src/images/T119/input-permissions.md) · [Dated terms](../../../assets-src/images/T119/terms-review.md)
- **Ambience** (`spec001:ASSET-AMBIENCE-R12`). Credit John Capobianco / Network Quest with Codex-assisted sound design. Original seeded synthesis supplies the air bed and wind chime. Both stems, the Audacity edits and the mix use CC BY 4.0. The score script uses Apache-2.0. The FLACs, project, PCM master and MP3 are individually identified. [Sound notice](../../../assets-src/audio/T126/NOTICE.md) · [Score and source stems](../../../assets-src/audio/T126/records/r12-score.json) · [Export record](../../../assets-src/audio/T126/records/r12-export.json)

## What reopened on December 4

The fetcher attempted a fresh download into an empty temporary directory and exited 1. A direct diagnostic returned `ENOTFOUND` for `raw.githubusercontent.com`. A separate `--audit` attempt also exited 1, and the web reader could not retrieve the pinned samples. For the local checks I extracted the four Git blobs from the media commit into temporary storage. The fetcher's offline check returned `files: 4`, `bytes: 42519131`, `reused: 4`, `downloaded: 0`.

| Source | Observed this run | Earlier native evidence on identical bytes |
| --- | --- | --- |
| Model | Blender 5.2.1 LTS's bundled file reader read through the end of the scene and identified Iron Threshold, frames 1–250, 278 objects, 189 meshes, one camera, four lights and three images. The full Blender background process exited 139 in Metal device detection during startup, before loading the scene. | On November 27 Blender reopened the scene with the fixed camera, three packed plates and 15 resident/equipment placements. Native inspection (private historical evidence) |
| Image | Pillow 13.0.0 fully decoded the original at 1672 × 941 and the registered master at 1600 × 900. Each had an alpha range of 0–255. FFmpeg 9.0.1 independently reproduced both decoded RGBA SHA-256 values. | The November 27 production check ties the registered pixels to the room wedges and web export. Pixel report (private historical evidence) |
| Audio project | Read-only SQLite integrity passed. The project document contains both track names. All 40 sample blocks matched the two lossless stems byte for byte as float PCM, four channels of 2,400,000 samples each. The original score also regenerated both FLACs and the score JSON byte for byte. All decoding went to memory or files. The isolated Audacity studio reported a missing VM configuration. | On November 27 a fresh Audacity 4.0.2 process reopened both named stereo tracks and exported the 48 kHz PCM24 master. The project hash before and after reopening matches today's file. [Native reopen and export](../../../assets-src/audio/T126/records/r12-native.json) |

## Reproduction

From the repository root, run in zsh or Bash. Start with an empty directory for the public check. A successful first fetch reports four downloaded and zero reused. The verifier takes that directory as its argument and uses the two credited source FLACs in the checkout for the audio comparison. [Contributor instructions](../../source-retrieval.md)

```sh
export PATH="$PWD/.runtime/node-v26.13.1-darwin-arm64/bin:$PATH"
sample_dir=$(mktemp -d)
samples=(assets-src/rooms/R12.blend
         assets-src/images/R12/originals/foreground.png
         assets-src/images/R12/registered/foreground.png
         assets-src/audio/T126/projects/r12.aup4)
selection=()
for sample in "${samples[@]}"; do selection+=(--path "$sample"); done
env -i LANG=C "$PWD/.runtime/node-v26.13.1-darwin-arm64/bin/node" \
  tools/fetch-sources.mjs --dir "$sample_dir" "${selection[@]}"
```

To reproduce the local evidence without a transfer, use the following command in a separate empty sample directory with the same file selection.

```sh
sample_dir=$(mktemp -d)
git archive 33db08b7ba26cdcbcac5460229f8cf484c7db5e8 -- "${samples[@]}" | tar -xf - -C "$sample_dir"
```

Run the same checks on either set of bytes.

```sh
node tools/fetch-sources.mjs --verify --dir "$sample_dir" "${selection[@]}"
blender_resources=/Applications/Blender.app/Contents/Resources/5.2
PYTHONPATH="$blender_resources/scripts/modules" "$blender_resources/python/bin/python3.13" \
  -B docs/evidence/spec002/T005/verify.py "$sample_dir"
python3 tools/credit-register.py
npm run test:domain -- tests/tools/source-retrieval.test.ts
```

Independent acceptance can close the remaining observations by downloading the four pinned files anonymously, opening the scene in Blender 5.2.1 with its camera and meshes present, and opening the project in an isolated, silent Audacity 4.0.2 session with both named tracks present. Spec002 media production, visual review, listening and owner disposition have their own later assignments.

## Coordinator verification

On December 4 the implementation coordinator ran the documented anonymous fetch into a new empty directory. All four files downloaded, zero were reused, and verification matched all 42,519,131 bytes to their pinned hashes. Blender 5.2.1 LTS opened the downloaded Iron Threshold scene in background mode and reported its fixed camera and 189 meshes. Both PNGs decoded to their expected pixel hashes. Dated retrieval and content checks (private historical evidence)

The downloaded Audacity project matched the SHA-256 before and after its November 27 native Audacity 4.0.2 reopen. That session recorded both named tracks. The December 4 check independently matched 2,400,000 stereo frames on each track against its source FLAC. These observations satisfy the source-availability and editability question in T005. The native audio observation retains its November date. [Native Audacity record](../../../assets-src/audio/T126/records/r12-native.json)

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
