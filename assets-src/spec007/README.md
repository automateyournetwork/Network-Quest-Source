# The Endless Wilderness · media production

[Allocation](inventory.json) · [Source rules](source-policy.json) · [Illustration and sound briefs](briefs.json) · [Room sheet](../../specs/007-network-endless-wilderness/contracts/production.md) · [G3 decision](../../docs/evidence/spec007/T100/verification.md) · [Freeze checks](../../docs/evidence/spec007/T166/verification.md)

## Choose a batch

Run from the development root. These commands read local files and print results.
The first example gives the five slots for T174 part 1. Nadia already exists at W21.

```sh
python3 -IB tools/wilderness-media.py check
python3 -IB tools/wilderness-media.py list T174 1
python3 -IB tools/wilderness-media.py list T179
```

The returned object names the receipt path and includes the register digest,
primary rows under `assets` and separate outputs under `additional`. On an
unsplit task put `part` 1 in its receipt. Keep the register immutable. It
describes 810 designs against the 809 minimum. Henry and Harriet share slot 15
and a skeleton. They have different bodies and IDs. Use the artist brief in
[production.json](../../content/spec007/production.json) by ID. `characters`
joins the 92 compendium entries to models, group portraits, speaking props,
returns and variants. Each group portrait counts once. Compare all three
look-alike pairs at thumbnail size and preserve earlier identity distinctions.

- **Identities.** Preserve the IDs, including case. Keep the registered
  `roomId` and `region` when reusing a prop. The room in a G3 `reference`
  identifies the actual first build. T087 and T088 keep their historical
  room surveys. Review all other reference IDs within their listed G5 parts.
- **Locations.** Paths start at the repository root. `source` names the
  editable input and `export` the web rendition. Resolve `runtime` against
  the game's base URL. `target` is the local public file. For the 29 G3 audio
  rows, `export` still points to the private audition copy. T190–192 install
  only the selected MP3s at `target` and check them byte for byte. Use
  simple per-room runtime maps. Keep this production register, scripts,
  masters, model weights, credentials and local handles out of player data.
- **Credits.** For planned work `author` assigns delivery credit. Confirm
  actual creation, permissions, tools, changes and applicable notices in
  the batch. The `rights` and `reviewOwner` keys resolve in the source
  rules. Name the exact candidate for any human decision. Recheck placed
  derivatives. Preserve the [distribution changes](../../docs/evidence/spec007/T166/inherited.json)
  and both the production and portable hashes for returning assets.
  The `shared`, `additional` and `reference.motion` arrays earn zero extra
  credit. Index source retrieval and the final edition at T193 and T207.

## Share the stage

Use the W05 or W21 [camera contract](../../specs/007-network-endless-wilderness/contracts/production.md#camera-and-light).
Native coordinates are in metres, +Z up and +Y upstage. Web coordinates
are +Y up and +Z toward the viewer. The reference orthographic width is
20 m at 60 px/m. Identify each collection by the qualified ID. Give each
geometry root its listed `node` and glTF `extras.assetId`. Keep a survey
mapping from ID to root, measured bounds, placements, camera and hashes.
Use the `stations` table for the versioned deck, focal prop, practice,
quests and discovery targets. Match the [G4 controls](../../docs/evidence/spec007/T165/index.md)
and retain both picture and text interaction.

| Worker | Files and assembly |
| --- | --- |
| T167–173 | Own each `rooms/Wxx/room.blend`, `survey.json` and `room.glb`. Record placement transforms by ID in the room survey, camera, paired entry and stop marks, hits and labels. Assemble the separate libraries at those marks. Exclude scale guides and duplicate meshes. Verify final placements in play. |
| T174–178 | Own `characters/<slug>/rig.blend`, `survey.json` and `rig.glb`. Start at the local floor contact. Put the shared hippo rig under `henry-and-harriet`, with two distinct roots. Check both against the apprentice. Keep the existing G3 rooms and separate performances untouched. |
| T179–185 | Own `props/Wxx/props.blend`, `survey.json` and `props.glb`. Keep an independently selectable root and pivot per asset. Coordinate world transforms with the room worker. Record the authoring origin and apply its placement exactly once. |
| T186–188 | Match the depth and camera of each layer and the compendium subject of each portrait. Keep prompts, authorized references, original bytes, receipts and editable derivatives together in the appropriate image folder. The 33 item records retain award and sample separately. Use the 15 diagnostic case IDs against the locked decks. |
| T190–192 | Preserve MIDI, stems, master and mix data. Keep six ambience profiles and twenty purposeful effects per T191 part. The voice cues reserve speaker, line ID and purpose. Write and approve exact script, printed words and diction before recording. Keep original auditions separate from pickups. Check both in isolation and in play. |

Treat the Seal’s chair as the existing W21 subtree. T179 uses
`spec007:SUBSET-W01-seals-beach-chair` for W01. T185 uses individual
subsets for the W05 press and W06 funnel at W24, and three W24 models
on the bench. Preserve linked descendants and pivots in each compact
export. Join the source ID, native and parent GLB hashes to its separate
file, observed use and attribution. Avoid a full room download for a
single prop. A pending parent hash must be resolved from the actual batch.

## Deliver evidence

Each part writes the path printed by `list`. Use the project's existing
medium-specific records alongside this common minimum. Keep extensions
for edits, versioned tool settings, hashes, observations and limits.
A file record has `path`, `bytes` and lowercase hexadecimal `sha256`.
All referenced files must exist under the repository root.

| Object | Required fields |
| --- | --- |
| Receipt | `task`, integer `part`, `inventorySha256`, `assets` and any `additional` rows. Use one row per allocated ID. An independent part keeps its own file even after consolidation. |
| Each row | `id`, actual `author`, `rights` key, `method`, `placement`, `source` and `export` file records, nonempty `inputs` and `evidence` arrays of file records. Preserve `node` where assigned. |
| Inputs | Include any named `survey`, `master`, `midi`, `script` or `parentExport`. Pin all further dependencies required by the [source rules](source-policy.json), including each job, take, application version, runtime binding and credit. |
| Evidence | Identify the actual placement, tests, comparison and outcome, including unmet requirements. Reference independent files to avoid a circular hash with the receipt. Keep reviewer, method, date, candidate and remaining work explicit. |

```sh
# After the part has produced its receipt
python3 -IB tools/wilderness-media.py part T174 1
# Final part prints the parent index for the checklist path
python3 -IB tools/wilderness-media.py parent T174
# After saving that index at assets-src/spec007/characters/cast-1.json
python3 -IB tools/wilderness-media.py batch T174 --installed
# Unsplit work uses the parent path directly
python3 -IB tools/wilderness-media.py batch T179 --installed
```

Check every child independently before saving the parent. The parent lists
the ordered part pins and exact member IDs. It never replaces the parts.
When the public copies and derivatives are available, use `--installed`
to require both. Without it, dependent additional outputs can remain open.
The commands test the common structure, file identity and coverage. T193,
T207, T214 and T215 still require full technical and human evidence. A
replacement needs an explicit old-to-new record, reason, preservation of
prior pins and fresh checks of the affected uses and decisions.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
