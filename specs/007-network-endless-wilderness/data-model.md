# Wilderness campaign data model

## T003 · Two-realm baseline · December 19, 2026

The [inventory](../../docs/evidence/spec007/T003/baseline.json) freezes the inputs to
EW-SAVE, EW-A01, EW-A06–08, EW-A11 and EW-A13–14. The [assignment record](../../docs/implementation/spec007/loops/003-T003.md)
gives the offline checks. T056 will add the Wilderness schema and samples here. Reading
this baseline authorizes no save change.

### Which release to reproduce

| Role | Exact revision | Scope |
| --- | --- | --- |
| Development | `eeedfc8a88261b5bd09917b1063e9175a252868c` | Spec006 parent of the local Wilderness merge `24db66d3475b04a3763a515a881e9e8ca9211c26`. Use its unchanged game and fixtures for local comparisons. |
| [December 19 client](../../docs/evidence/spec006/post-launch/frame/candidate.json) | `b8b65da210d926726a35d89079fb350cdc13b654` | `spec002-2.0.0-b8b65da210d9-8dc83c5eee4d` supplies the shared frame, both volumes and public media links. |
| [December 17 service](../../docs/evidence/spec006/distribution/source-release/candidate.json) | `ab6c0b77e50e6a407f61ce87da97412df865d47e` | `spec002-2.0.0-ab6c0b77e50e-5828fe2f572b` remains the installed service per the [frame release](../../docs/evidence/spec006/post-launch/frame/release.md). Both distribution revisions have identical server trees. |

The web campaign is `network-quest-underworld-iron-city`, mounted at
`/arcade/play/network-quest/`. The package manifest is version 2. Its top-level
`episode`, `contentVersion` and `save` describe the original Underworld. Read the
campaign schema and generated policy for the combined version. The [release record](../../docs/evidence/spec002/release.md)
reports generation **1**, game database 5, web database 8 and the package specifies
ledger 1. Preserve generation one, the existing rights and the server-owned slot.

### Version pairs and anchors

| Save schema | Content | Meaning at the boundary |
| --- | --- | --- |
| 1 | `0.9.1` | Hypothetical historical fixture accepted by the old reader. Validate with its own policy, migrate in memory to 1.0.0 and retain the relocation notice. New writes require current content. |
| 1 | `1.0.0` | [Underworld snapshot](../001-physical-layer-underworld/contracts/save.schema.json). Validate before lifting the world, player, notebook, assistance and ordered outcome history into the campaign. |
| 2 | `2.0.0` | [Two-realm snapshot](../002-data-link-iron-city/contracts/save-v2.schema.json). The Spec006 edition supports the optional Level 2 `entry: "direct"` marker on this same pair. |

Both contracts use JSON Schema Draft 2020-12 plus semantic policies. Preserve unknown
or invalid slots and their original bytes. Block replacement or autosave on an unsupported
read. [Historical migration](../../src/state/migrations/spec001.ts) moves the signal
ledge to `spec001:R12.entry` and the instrument bench to `spec001:R01.entry`. A move
invalidates old measurements while keeping the record. [Campaign migration](../../src/state/migrations/campaign.ts)
starts an unsigned city run with the adventure ID, an empty discovery list and the C01
arrival anchor. Reading or migrating alone does not award an arrival or write a save.

The inventory groups resolved IDs in each realm's `catalogIdsByKind`. Underworld has
1,096 identities including R01–R12, O01–O12, characters, abilities, facts and props.
`saveIdsByKind` preserves its narrower, overlapping policy sets. The city catalog
registers 30 identities covering C01–C12, O01–O08 and DL01–DL10. The separate
`qualifiedContentAndPolicyIds` records 261 literal qualified references including
residents, inventory, anchors, profiles and observers. That list confers no authority
to accept a save. Preserve the exact qualified names, including the distinct
`spec001:O01` and `spec002:O01`. Each world has 14 walk edges and 12 safe anchors.
R11 uses `spec001:R11.preparation`. City arrivals use `spec002:Cnn.entry`.

### One adventure and its records

- The active `episodeId` chooses one safe location. The shared player carries inventory,
  recruits, up to two active allies and compendium entries. Preserve the notebook,
  both realm records, attempts, stale readings, assistance, caveats and order of outcomes.
  The city holds an active run plus archived runs with their own journals and choices.
- The [Iron Threshold](../../src/state/repair-handover.ts) joins R12 to C01 on the
  current attempt's proven E01 or E02. E02 carries `spec001:FACT-repair-maintenance`.
  E03 grants no service handover. A [direct Level 2 start](../../src/app/level-two-access.ts)
  begins in the city with pristine Level 1. Starting Level 1 later removes that marker
  and retains the entire city run. A later ordinary crossing resumes the same run.
- The active charter IC-B1 permits IC-E1 or IC-E3 under `span-works`, IC-E2 or
  IC-E3 under `courier-escort`. IC-B2 records the verdict. Account-backed choices
  and replays use [server-owned records](../../server/migrations/004_city_choices.sql)
  by owner, adventure and run. Keep operation receipts, observation ownership and the
  slot's recorded city epoch. A choice can outlive the snapshot that preceded it.
  Reconcile on restore. Preserve locked city history during Level 1 writes by verifying
  against the committed revision and payload on the server.
- [Save admission](../../server/src/SaveRepository.php) resolves an existing receipt
  before applying current policy and rechecks under the final transaction before any
  provisional error. Retried acknowledgements can predate the current slot. Require
  the reviewed revision and explicit replacement when changing adventures. Keep guest
  state in memory and autosave opt-in at safe moments only. The 262,144-byte request
  limit and 192,000-byte [transfer parts](../../server/src/CampaignSaveParts.php)
  serve one logical image. T060 must measure larger legitimate states.

### What the Postern can prove

The shipped C12 is a future boundary. Preserve its [letter](../../docs/evidence/spec002/T100/letter.json)
to `198.51.100.7` and the gateway's local observation. The proposed
`spec002:FD-WILDERNESS` is absent from the shipped catalog. T052 and T062 must
distinguish the [signed Hall verdict, local receipt and filing](../../src/state/postern.ts).
The legacy maximum example has signed IC-E1 and O08 with **no C12 data receipt**.
It can send the letter again without duplicating O08. A shutdown can also earn O08.
Never infer a transmission from O08, the C12 anchor or the verdict alone.

For an installed Wilderness, check current signed service, a verified local receipt and
filing for an ordinary crossing. IC-E3 closes both directions. Only the latest validated
earlier service verdict in the same adventure may supply the Dead Letter under IC-E3.
When only a compact verdict survives, label the supplied example and leave the old receipt
blank. Preserve both earlier realms. An independent Level 3 start instead requires
pristine earlier realms. Keep the chosen origin with its Wilderness run on resume.
Store any follow-up in Spec007. The [migration matrix](plan.md#campaign-migration-and-rollback)
still needs tests for those distinctions, retired segments, older writers and recovery.

### Fixture and guide keys

`snapshots` hashes the six complete file bodies, four T142 wire images and the compact
JSON serialization of the chained migration input. `fixtureFiles` hashes the supporting
files as stored. The three direct-start examples come from synthetic desktop fixtures.
Their filenames supply no entitlement evidence. The maximum example exercises a compact
IC-E2 archive and current IC-E1. Its size is no capacity guarantee.

`guideResources` uses packaged paths relative to the game base. Preserve
`manual/#atlas/Rnn` and `manual/iron-city/#atlas/Cnn` and both FAQ and field-sheet
names. `bookmarks` lists the 24 exact addresses and FAQ headings. `sourcesByPath`
uses development bytes. `differences` keeps both sets of source references, including
the two FAQs and shared credits. The distribution references media trees
`f153213a` and `fedd7a9c`. Keep the full release revisions in the inventory distinct
from the development references. Guide lookup must remain independent of the slot.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.

## T056 · Three-realm campaign · December 19, 2026

The candidate [campaign contract](contracts/campaign.schema.json) pairs
`saveSchemaVersion` **3** with `contentVersion` **3.0.0**. Both are local engineering
defaults for EW-SAVE and EW-A01/06–08. The schema describes one safe image. It
introduces no reader, new write target or change to generation one. The older
pairs and their policies above remain valid. Register v1 at
`https://network-quest.invalid/specs/001-physical-layer-underworld/contracts/save.schema.json`,
then v2 and v3 at their own IDs. Resolve these resources locally.

### Migration and the active location

Validate the original bytes under the exact earlier pair before lifting anything.
For v1 use the existing anchor migrations and v2 projection first. Preserve the
original read result, explanations, assistance, notes, issued items and chronological
outcomes. For v2 retain the entire image, including the optional root `entry`.
Change just the pair in memory and add `episodes.spec007` with
`earlierEpisodeId` set to the old `episodeId`, `activeRun` null, no archived runs
and an empty collection. Leave the Wilderness marker absent. In particular, the
unsigned C01 shell can still have no discoveries. Only an actual start records W01.
An unknown or mismatched pair or an invalid image keeps its original bytes with
autosave and replacement blocked.

The root `episodeId` chooses exactly one playable location. In either earlier realm
`earlierEpisodeId` agrees with it. While in the Wilderness it preserves the last
earlier selection for validation and return. The active run stores its last safe room,
the matching `spec007:Wnn.entry` and a safe state. Validate the room, anchor, state,
discoveries and gate requirements together. Commit a scene change only after arrival
succeeds. Continue at a debrief is safe. A transition or an active encounter is unsafe.

| Start or later action | Earlier projection | Wilderness record |
| --- | --- | --- |
| Direct city, then a filed crossing | Keep the root `entry` value `direct`, the pristine Underworld and the city selection. | A service origin references the real city run. No Wilderness entry marker. |
| Direct Level 3 | Start from pristine R01 and an unsigned, unvisited C01 with no earlier earnings or outcomes. Select R01 in the earlier view. | Set `episodes.spec007.entry` to `direct` and the first origin to `direct`. |
| Start Level 1 or 2 after a direct Level 3 start | Remove the Wilderness marker. Apply the existing earlier entry rules. A new direct city start uses the root marker. Starting Level 1 clears that marker. | Keep the historical origin, collection and entire ledger. |
| Current shutdown with eligible service history | Retain every earlier record. Neither direction of the door opens. | Start the Dead Letter from the title with the prior service reference and current shutdown reference. |

Project the earlier state for validation using the old pair, the suspended selection,
the original earlier halves and the earlier outcomes in order. The shared
`player.activeAllyIds` still has at most two entries in total. Check every member
against the combined permanent and active rosters first. Only on the validation copy,
remove allies supplied exclusively by the Wilderness collection. Preserve the order
of all others. Earlier recruits, including visiting characters with earlier IDs,
keep their own identity and progress. A Wilderness guide cannot confer an earlier
recruitment. This view must pass the previous reader. Never write it over v3.

### Dispatch and history

A run has its own UUID. A service origin names IC-E1 or IC-E2, the source city
run, the verdict operation and the actual C12 lead. Resolve the signed Hall slip,
charter, repair, transmission and filing on entry under the [Postern rules](#what-the-postern-can-prove).
The Dead Letter names the shutdown run and verdict too. Resolve the most recent
eligible service before that shutdown in this adventure. Use `copy` with the
verified lead or `example` with a null lead when only a compact record survives.
Neither supplies a current city transmission.

Once admitted, validate references against the original records, including a
source since archived. Keep the source's repair and caveats there. Recompute the
current door and access separately. A later shutdown cannot rewrite the origin
or bar title resume of an existing expedition. A direct origin has no city source.
An occupied slot still needs the explicit guest load or replace decision.

Archived runs and segments are oldest first. The final segment of a retired run
stays at its `activeSegment` key inside that retired record. Only the segment of
the current run is live. Each segment has its own UUID, journal, proof references
and two nullable choice records. The journal keeps actual visits, discoveries,
side quests, notes, hypotheses, assistance and ordered observations. Visits after
a return may be recorded in the new journal. Derive the Atlas from the run's
discoveries with current gates checked separately. A map mark never proves a lesson.

### Proof identity and freshness

- A journal row belongs to the enclosing adventure, run and segment. Use unique
  evidence UUIDs, resolving references case-insensitively. Validate each subject,
  room, model, version, profile, input digest, configuration, observation step,
  observer, layer, VRF and family against the appropriate scenario. Check the
  step's exact field keys, units and values. A hash alone proves no observation.
  `atMs` is virtual time. Preserve the original transcript key including its
  zero-based `#index`. An optional practice cannot supply a core room proof.
- Keep local fieldwork, earlier visits and loan instruments distinct. Only X1,
  X2, X3, X5 and X8 have earlier-room instruments. Preserve each source room
  and layer in the Wilderness journal. A loan uses the local room. X6 links
  separate IPv4 and IPv6 observations. Use `basisIds` for ordered earlier
  observations within the same applicable trial. Reject cycles and missing,
  mismatched or superseded inputs for a new proof.
- Compare attempts and configuration revisions in observation order within the
  subject and its authored exercise. An explicit retry starts another attempt.
  A new configuration revision supersedes the previous reading even on restoring
  the same setting. Keep old measurements with their reason. Reject a backwards
  attempt, conflicting revision, stale reading or missing required observer as
  current proof. Multiple witnesses and both families can share a trial.
  An unrelated station, later visit, hint or clock value cannot refresh it.
- `proofs` maps each actually earned O01–O23 or X1–X8 to its terminal observation.
  Check that the row is current and proves that exact subject, with the required
  basis and scope. O03 requires X2 and O04 requires X1. O24 derives from the
  confirmed EW-B2. The durable collection keeps unique items, recruits and
  compendium entries across both replays. It supplies no objective credit.

### Choices, replay and recovery

At confirmation, bind the actor from the authenticated session or the guest's
in-memory adventure, the Wilderness chapter, run, segment, warning version,
option, operation UUID and precise evidence. The first warning edition is 1.
EW-B1 names the fresh O09 proof in this segment and selects Link-State or DUAL.
EW-B2 references that accord operation, the actual W10 ABR or W11 stub and hub
assignment and exactly 23 distinct proof UUIDs, ordered O01 through O23. Check
each against its objective and validate the selected backbone at W15, W22 and
W24. The ticket references bind X1 and X2 on every verdict, adding X6 only on
EW-E3. Optional completions stay in the proof map.

| Signature | Hearing observations at confirmation |
| --- | --- |
| EW-E1 | Tracked static remedy including floating backup and leak protection, plus IPv4 delivery and return. |
| EW-E2 | Filtered leak, observed convergence on the selected IGP and BGP path, plus IPv4 delivery and return. |
| EW-E3 | All EW-E2 evidence plus the IPv6 round trip and verified translation in both directions. |
| EW-E4 | A complete unsafe or unverified path report alone, with no delivery certification. |

Each verdict yields one chronological `outcomeHistory` reference to its run,
segment and operation, O24 and the Invitation. Preserve the actual endpoint,
header and bundle observations under Spec007 for F1–F4. Derive the lead only for
verified families. Leave the onward question open on closure. A supplied letter
or a copy can establish only the field result. X6 and X7 transport questions
give no credit or Invitation on their own.

Both replays require a separate preview and confirmation after the first accord
in the run. As an engineering interpretation, a fresh unsigned segment after
W09 still has that signed predecessor. A new run must reach its own first
accord before either replay becomes available again.

- **Return to the Observatory** records the prior segment ID and operation in
  `return`. Keep the run and origin. Start at W09 with no choices, retaining
  exactly the earned O01–O08 and X1, X2, X3, X8 references. Resolve each
  through every intervening return to its original observation. Never copy a
  retired observation as fresh. Later objectives, X4–X7 and both signatures
  remain only in history. A new accord needs fresh O09.
- **Replay the Wilderness** records the prior run, its final segment and the
  operation in `replay`. Start at W01 with a new run and segment, no proofs
  and no choices. Preview the eligible dispatch or, when none is available,
  repeat the prior origin as a labelled historical exercise. A historical
  exercise grants no current crossing. Preserve every earlier journal, signed
  outcome, item and recruit. Cancellation changes nothing.

A snapshot carries claims. For account play compare them with the server's
owner, adventure, run, segment and choice records. Resolve retained operation
receipts before current policy and recheck in the final transaction. Enforce
one signature per choice per segment and fence superseded writes. An accepted
decision can be newer than the snapshot. Reconcile its original compact references
from the authoritative record, leaving unavailable observations absent. Missing
references cannot support a fresh choice or guest import. Reconciliation, reading,
a signature and a replay are never implicit saves. No client field can assert
server approval. Preserve one revision-controlled slot through bounded transfers
and hold new writes until migration, parity and recovery are verified.

### Worked images

The [examples](contracts/examples/) and [verification](../../docs/evidence/spec007/T056/verification.md)
cover an unstarted ledger, pristine direct entry, both service routes, a copy
and a supplied example under shutdown, an early W24 visit, a return, a historical
replay and four signed endings. The maximum example is a representative complete
campaign with retired history. There is no finite maximum while retaining every
replay. T060 owns capacity and timing. T057–T059 own actual readers and semantic
policy. T068 owns the account transaction.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
