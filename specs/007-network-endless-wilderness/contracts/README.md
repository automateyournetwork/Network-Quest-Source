# Wilderness independent case decks

[The model register](models.json) defines the scope of NW01–NW24 under C1, C4,
C8–10 and C15. Each `id` and integer `version` identifies one teaching model.
Its qualified room and objective preserve the [approved fieldwork](../spec.md#story-progression-and-consequences).
The [task list](../tasks.md) assigns one independent deck per task. Start G1 with
reviewed NW01, NW02 and NW05 decks and the working baseline. G0 still needs all
families. A register entry or a passing schema check gives no scoring approval.

## Reading the register

- `scope`, `profile` and `limits` bound the model. Pin actual inputs in each deck.
  Tables, timers, choices and observer identities belong to isolated authored scenes.
  Identify the specific vendor edition for each Cisco default. Label fictional values.
- `core.action` and `core.proof` carry the objective row. `core.evidence` expands the
  observable consequences. Keep the proof available through untimed actions, text and
  keyboard controls. Log assists separately. No extra arithmetic, command recall,
  station visit, companion, practice result or guide access can be a prerequisite.
- `stations` holds extra exercises. Independently check the expectations of every
  scored variant in both groups. A diagnostic boundary or negative test of a core rule
  does not add a new question to the objective. Keep future transport scenes unscored.
- `reject`, `boundary` and `alternatives` describe checks for valid scenarios.
  `authoringErrors` describes unsupported content. The examples do not exhaust the
  equivalence classes. Derive layout, route and packet facts from the actual input.
- `paperReferences` indexes RFCs named in the [design cases](../spec.md#scored-learning-rules-and-paper-cases).
  Use the model ID to find the edition and scope in the [T005 crosswalk](../research.md).
  Pin the authoritative sections and any necessary replacements in the deck. A planning
  example cannot establish its own answer.
- `crossovers` and `hearing` extend the family decks at T026 and T027. Match X1 and
  X2 to core proofs. For X6 use core scope for EW-E3 and station scope for optional
  runs. A loan station has the same proof obligation as a visit. The other tickets
  stay optional. Preserve the [four origins](../spec.md#how-the-letter-reaches-the-harbor)
  across the [two accords and four verdicts](../spec.md#critical-choices-and-replay).

## Deck format · edition 1

Put one UTF-8 JSON object at `tests/fixtures/spec007/TNNN/cases.json`. Validate
against [cases.schema.json](cases.schema.json) with Draft 2020-12, then check the
references and the model semantics. This miniature boundary prompt illustrates the
format. T009 supplies and independently checks the full allocation exercise.

```json
{
  "schemaVersion": 1,
  "task": "T009",
  "sources": [{
    "id": "point-to-point",
    "edition": "RFC 3021",
    "section": "2.1 and 2.2",
    "reference": "https://www.rfc-editor.org/rfc/rfc3021.html#section-2.1"
  }],
  "profiles": {
    "bridge": {
      "family": "ipv4",
      "topology": { "link": "point-to-point", "ends": ["west", "east"] },
      "tables": {},
      "allowedActions": ["predict-endpoints"]
    }
  },
  "cases": [{
    "id": "NW02.bridge.both",
    "model": "NW02",
    "version": 1,
    "profile": "bridge",
    "scope": "core",
    "variant": "bridge-31",
    "kind": "boundary",
    "sources": ["point-to-point"],
    "initial": { "prefix": "10.20.0.240/31", "assigned": [] },
    "action": { "type": "predict-endpoints", "count": 2 },
    "expected": {
      "outcome": "accepted",
      "events": [
        { "type": "endpoints.shown", "values": ["10.20.0.240", "10.20.0.241"] },
        { "type": "prediction.checked", "count": 2 }
      ],
      "residual": { "assigned": [], "directedBroadcast": null },
      "alternatives": []
    }
  }]
}
```

## What the checks must establish

1. **Ownership and identity.** `task` matches the path and the model's deck.
   A combined deck can contain several families. T026 uses the family under test
   and identifies the ticket and stage in the variant or initial state. T027 uses
   NW24 with the accord and verdict in its inputs. Keep source keys unique within
   a deck and case IDs stable and unique. Resolve every source ID, profile, model
   and version. A source `reference` is a primary URL or a repository-relative
   document path. Record the edition, section and optionally SHA-256 of pinned bytes.
2. **Reproducible input.** `variant` names the authored exercise. A case can
   reference one immutable entry from `profiles` for shared inputs. Read it
   alongside `initial`. Avoid contradictory or implicit overrides. Together give
   the topology, tables, family, permitted actions and starting state needed to
   reproduce the case. Include VRF, packet fields or bytes, declared units, observer,
   timers, tie order and any deterministic flow mapping where applicable. Never use
   a live device, account, secret, ambient time or current save.
3. **One action and its consequences.** `action.type` identifies the intervention,
   submission or probe. A sequence action can carry ordered steps. Compare every
   `expected.events` entry by array position, event type and payload, including
   named drop or refusal reasons. Include timestamps for timed cases. Pin the final
   `residual` state, including retained records, absence of side effects and
   changed or stale observations. Compare sets as sets only where explicitly defined.
   A trace, text table and read-only command card must agree at the same snapshot.
4. **Coverage and outcomes.** Use `positive`, `negative`, `boundary` and
   `equivalent` cases for each scored rule. Keep malformed-content controls separate.
   `accepted` and `rejected` describe the submission. `observed` describes an
   observation without a learner verdict. A correct prediction of a drop can pass.
   `kind` describes the test, so a boundary can pass or fail. Wrong predictions
   expose the actual result and allow inspection and retry.
5. **Alternatives.** List structured equivalent answers, accepted constraints or
   sibling case IDs in `expected.alternatives`. Use an empty array when this prompt
   has no other answer. Give any different action, event order or remaining state
   its own complete case. Never accept only the sample arrangement where several
   solutions work.
6. **Invalid content.** An unsupported or ambiguous author input stops the exercise
   with a recoverable reason and no learner failure, completion or save mutation.
   Use `authoring-error` for both kind and outcome, a named rejection event and
   `expected.reason`. Enclose the deliberately bad input in a well-formed case.
   A wrong learner answer, expired packet or intentionally absent proof is ordinary
   test data. The schema checks the common structure. Family-specific payloads,
   duplicate IDs, references and semantic conflicts need separate checks.
7. **Independent evidence.** A deck or case `evidence` object may hold structured
   observations, cards, derivation inputs or links. Record the actual derivation,
   second calculation, reviewer, decision, commands, results and exact hashes under
   `docs/evidence/spec007/TNNN/`. Keep expected results independent of the game,
   walkthrough and evaluator. Compare a second independently written calculation
   for graph, addressing, metric and byte results. Freeze each supported family
   and its sources before scoring. Preserve rejected or superseded expectations
   with reasons. T030 consolidates the reviewed hashes. Repeat affected checks on
   changes and version changed model semantics separately from the deck format.

## Shared forwarding observations

Use the [declared forwarding order](../plan.md#technical-design-and-project-structure).
Validate physical and link delivery, destination acceptance and decapsulation,
then the IP header. Classify ingress VRF, apply ingress ACL and uRPF, and perform
outside destination translation where configured. Apply PBR or family-specific
longest match and recurse. Decrement TTL or Hop Limit and update the IPv4 checksum.
At expiry discard and record the eligible error before onward resolution. Check
egress MTU, including IPv4 DF, IPv4 fragmentation or IPv6 Packet Too Big. Apply
inside source translation and egress ACL. Use the appropriate adjacency or local
resolution, then write the new frame and FCS. Stop at the actual failure. Track
response traffic independently. Name the router, VRF, family and virtual time on
command cards. Keep Layer 1, Layer 2 and Layer 3 observers separate.

[Contract verification](../../../docs/evidence/spec007/T007/verification.md)
covers the register and format only. Runtime scenarios and campaign snapshots
have separate contracts at T032 and T056.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
