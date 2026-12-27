# Spec007 · Build plan for The Endless Wilderness

**Design edition** · December 16, 2026, refined through 50 passes on December 17 and updated for the [December 19 owner decisions](spec.md#session-2026-12-19--exploration-and-pacing) on `007-network-endless-wilderness`. [Episode specification](spec.md) · [Iron City plan](../002-data-link-iron-city/plan.md) · [Governing constitution](../../.specify/memory/constitution.md).

This plan schedules a combined Underworld, Iron City and Endless Wilderness build. It also schedules the three-volume player library and its evidence. This schedule defines the work. Track actual execution in [tasks.md](tasks.md). The original planning review log and December 19 assessment record design work only.

**Local implementation.** The December 19 owner instruction initiates Spec007 under a 360-assignment ceiling. The Spec006 release dependency has been met (C3). Derive `tasks.md` with checkboxes, file targets and dependency order. Keep each EW-T number. Produce `research.md`, `data-model.md`, `contracts/` and `quickstart.md` during G0. Keep publication, external service operations, source release and commerce outside this local authorization.

**Precedence when documents disagree.** Apply them in this order:

1. the constitution;
2. the spec's owner requirements (Design assumptions and owner direction);
3. the rest of the spec;
4. this plan.

The spec's engineering defaults, including "Defaults added during refinement", bind only until the owner rules on them at EW-T002. The planning review log is history: it explains why text changed, but a log row never overrides the spec or plan text it describes. Report any conflict found during G0 to the owner instead of resolving it silently.

## Starting decision

**Inherited state.** The [combined edition shipped December 17](../../docs/implementation/spec006/READINESS.md). The [December 19 shared frame release](../../docs/evidence/spec006/post-launch/frame/release.md) identifies client `b8b65da2` and service `ab6c0b77`. G0 must reconcile the selected local revision with both, including the shared controls and visible targets. Keep [open Spec006 follow-up](../../docs/implementation/spec006/HANDOFF.md) distinct from the release decision. The owner initiated Spec007 locally after approving the design review.

**Feature selection.** The inherited [feature selector](../../.specify/feature.json) pointed to Spec006 on the 007 branch. The local start selects `specs/007-network-endless-wilderness` and retains 006 among integrated features. Verify the resolved directory with `.specify/scripts/bash/check-prerequisites.sh --paths-only --json` before any task command.

**December 19 scope.** The walking graph permits an early harbor visit. To keep exploration open while protecting the required lessons, separate road access (EW-A01) from signing (EW-A07/08). The approved [origin routes](spec.md#how-the-letter-reaches-the-harbor) change actions and consequences within the same rooms. Preserve earlier proofs, the one slot, the media minima and all 250 design IDs. Stage deeper exercises separately and time the adventure with the full core route (EW-A06/12).

**Constitution check at intake.** All of these are design checks.

| Principles | Status | Basis |
| --- | --- | --- |
| C1–C4, C7–C10, C15 | PASS | The Wilderness contract, named cast, graduated hints, evidence-based repair, declared models and separate owner stages. |
| C5, C11, C13 | PASS | Source, reuse and audition requirements. The Count Downula originality fix. |
| C6, C12 | PASS | One recoverable, server-owned slot plus choice records. |
| C14 | PASS | Equivalent keyboard and text actions and measured browser gates. |
| C8 | PASS by design | The Blend reconciliation: The Lost, the Border Guardian Phoenix and Black Hole variants. The stale C8 table numbering needs a separate PATCH correction, which this plan schedules as an owner-approval item at EW-T002. It is not an implementation task. |

The post-design check below maps each obligation to work and evidence.

## Technical design and project structure

Use the shipped TypeScript/Vite client, Three.js presentation, JSON Schema Draft 2020-12 with semantic validation, Vitest, Playwright/axe and the PHP/PDO SQLite service. G0 rechecks the locked Node, npm, PHP and package versions against the runtime record of the selected Spec006 candidate. Keep dedicated storage, Google and GitHub sign-in, and the independent public build. Every puzzle is an authored simulation that runs in the browser. No puzzle performs infrastructure discovery or live network access.

| Proposed work area | Existing seam | Design and evidence |
| --- | --- | --- |
| Episode content | `content/spec002/`, `src/app/content.ts`, `src/content/registry.ts` | Add `content/spec007/` containing: an episode catalog; namespaced rooms, objectives and items; the walk graph with region gates; scenario fixtures for each NW rule; source and claim records; dialogues; and guide mapping. Validate cross-references and address-family consistency before a room is entered. |
| Layer 3 domain | `src/domain/` (Spec002 Ethernet/bridge model) | Add `src/domain/network/`. It holds pure IPv4 and IPv6 packet models, per-VRF/per-family RIB/FIB/adjacency, and declared protocol models stepped in virtual time. It consumes the Spec002 frame and bridge model for link delivery, so that re-encapsulation is computed rather than drawn. |
| State and UI | `src/state/`, `src/ui/`, `src/presentation/` | Commit domain results through the existing safe transitions. Store compact evidence with attempt, configuration and family identity. The Atlas is a derived read-only view. Rendering, hints and sorting cannot change a verdict. |
| Media and library | `assets-src/`, `public/assets/`, `src/manual/`, `public/guides/` | Episode-scoped source and export inventory, room cameras, Volume III, the ASCII edition, the PDF, worksheets and the header bench. Load by room and volume, and audit actual use. |
| Persistence and delivery | `server/src/`, `server/content/`, `tools/`, `release/` | Extend historical readers, semantic policy, choice records, backup and package verification for a three-realm campaign. Test in isolated databases and muted browsers. |

**Forwarding contract.** For a packet arriving at a router, in the declared Cisco-profile order (C10):

1. Validate the physical and link delivery through the Spec002 model.
2. Accept the frame if its destination is the interface MAC, a subscribed group or broadcast.
3. Strip the link header.
4. Validate the IP header: version, length, checksum for IPv4, TTL or Hop Limit.
5. Classify the VRF by ingress interface.
6. Apply the ingress ACL and uRPF where configured. On a NAT *outside* interface, translate the destination (global to local) now, before the lookup.
7. Apply PBR where configured. Otherwise look up the longest match in that VRF's FIB for the packet's family.
8. Resolve the route recursively to a next hop and outgoing link.
9. Decrement TTL or Hop Limit. For IPv4, update the checksum. Discard at zero and generate Time Exceeded.
10. Check egress MTU. IPv4 fragments unless DF is set; DF set gives Fragmentation Needed. IPv6 gives Packet Too Big.
11. Apply inside-to-outside NAT (local to global) where configured, then the egress ACL.
12. Use the cached adjacency or resolve the next hop on that link. Build the new frame and recompute its FCS through the Spec002 frame model. An expired packet never triggers a next-hop request for its own onward delivery.

Every exclusion or drop produces a named reason. Tunnels and labels push and pop declared headers around this pipeline. An invalid model is distinct from a well-formed packet that is legitimately dropped.

**Declared protocol models.** Each protocol is a *bounded authored model*, not an implementation:

- **RIP:** synchronous rounds of distance vectors with split horizon and poison options.
- **OSPF:** adjacency stages from a fixed checklist. Flooding is abstracted to a "synchronized LSDB" event, and SPF is real Dijkstra over the declared graph.
- **EIGRP:** a topology table with FD/RD and the feasibility condition. Queries are an authored trace.
- **IS-IS:** the level and area adjacency rules, DIS election, and an attached-bit default.
- **BGP:** a session finite-state machine from a fixed fault list, and best-path order over declared attributes.
- **FHRP:** priority/preempt election and hold-timer expiry in virtual time.
- **PIM:** an RPF check and tree construction over the declared graph.
- **MPLS:** label tables per LSR.
- **NDP/ARP:** cache state machines.

Each model is versioned, profiled and listed with its limitations in `research.md`. A case outside a model's scope is an authoring error.

**Independent oracle.** Before implementing each NW family:

- pin the source edition and section;
- version the supported profile;
- provide the initial state, action, exact expected event sequence, residual state and valid alternatives.

**Source retrieval status at planning.** The RFC Editor, IANA, CompTIA and Cisco exam-topics URLs returned HTTP 200. The seven Cisco configuration and tech-note pages and the ISO/IEC 10589 page refused automated retrieval (HTTP 403), so their content was not re-read during planning. Several also point at IOS XE 16 books. EW-T005 retrieves each one in a browser, then records title, release, section, retrieval date and an archived copy. A page that no longer supports its claim is replaced by the pinned IOS XE release's equivalent before its NW deck is approved.

Keep these fixtures independent of the evaluator and the walkthrough. A second technical reviewer signs or requests changes. Freeze the fixture hashes and retain superseded expectations with their reasons. Graph calculations (SPF, DUAL, best path, VLSM, checksums) need a second, independently written calculation. G0 can approve families separately. G1 uses only approved fixtures.

**W01 review vector · corrected December 19.** Continue the [C12 capture](../../docs/evidence/spec002/T100/letter.json) produced by the [Postern handoff](../../src/state/hall-gateway.ts) and [shared encoder](../../src/domain/neighbor-resolution.ts). The earlier 40-byte example in the planning log describes a different packet. The shipped letter has IPv4 total length 30, ID 1, protocol UDP, source `192.0.2.31` and destination `198.51.100.7`. These are the two headers around Gary's TTL decrement.

```text
TTL 64 (arriving)  45 00 00 1e 00 01 00 00 40 11 8e 74 c0 00 02 1f c6 33 64 07
TTL 63 (departing) 45 00 00 1e 00 01 00 00 3f 11 8f 74 c0 00 02 1f c6 33 64 07
UDP and NQ         9c 40 9c 41 00 0a 00 00 4e 51
```

Each header verifies to zero. Both untagged Ethernet II frames carry EtherType `08 00`, the same UDP bytes and 16 zero bytes of Ethernet padding outside the IP packet. The 64-byte arriving frame carries destination MAC `02:00:00:00:10:01`, source `02:00:00:00:10:31` and FCS `b2 b9 48 2d` in capture order. The proposed departure carries destination `02:00:00:00:30:02`, source `02:00:00:00:30:01` and FCS `32 1b 53 eb`. G0 independently reproduces both frames, including padding and FCS, before NW01 is coded. Only the arriving frame comes from Iron City.

**Other planning-checked values.** G0 must reproduce each of these independently:

- the NW02 VLSM table;
- the NW09 SPF results: C5/E7/B8/D9, then the post-failure B10 and D11 ECMP;
- the NW11 feasibility table and the classic metric 3,328;
- the NW16 MAC `01:00:5e:01:01:01` shared by `239.1.1.1` and `239.129.1.1`;
- the NW17 values 1476/1436;
- the NW18 values 16001 and 50 bytes;
- the NW19 canonical forms, including `2001:db8::ff00:42:8329` and `2001:db8::1:0:0:1`, and EUI-64 `0200:5eff:fe00:530a`;
- the NW21 group `ff02::1:ffcd:1234` and MAC `33:33:ff:cd:12:34`;
- the NW23 synthesis `2001:db8:23:64::c633:6407` in the documentation-only, network-specific prefix (the earlier well-known prefix example is for notation only);
- the NW03 MACs `0000.0c07.ac1e` and `0000.5e00.011e`.

**Topology and troubleshooting displays.** A fixture owns its read-only command cards: router, VRF, family, virtual timestamp and the renderable rows. A renderer may label a card IOS-XE-style only for the declared profile. Compare each row independently with the event or table in the same snapshot. The FAQ may show solutions. Hover text cannot reveal them early.

**Crossover adapter.** The Spec002 pattern is reused and extended to three layers. Take an explicit snapshot of the ticket, configuration, attempt and observation time, and of the scoped verdict from the existing Spec001 optical/copper evaluator or the Spec002 bridge evaluator. The Layer 3 evaluator assesses its own premise. The objective combines the verdicts with separate reasons and independent negative controls. A reading is invalidated when a medium, port, VLAN, route or address family changes. A composite verdict never masquerades as a previously approved single-layer predicate. Loan stations run the same evaluators on local copies of the fixtures.

## Campaign migration and rollback

The Spec002 v2 campaign snapshot and the server-owned choice record are the base. Spec006 extends them with the direct-start marker and commerce boundaries. [Iron City plan, one-slot migration](../002-data-link-iron-city/plan.md#one-slot-migration-and-rollback)

1. **Add the wilderness ledger.** Add an episode-keyed `spec007` ledger to the campaign snapshot as an additive schema revision. Pin the v1 and v2 readers and their historical semantic policies. Key the supported schemas by compatible version pairs. A direct Level 3 start adds an `entry: "direct"` marker for `spec007`, following L2-10, with pristine earlier halves. Old readers and writers refuse a marked or newer slot, which preserves it.
2. **Read, then migrate.** Validate the existing slot first. Migrate in memory and backfill only facts justified by the old state. Distinguish a [signed service verdict](../../src/state/postern.ts) from a filed C12 handover. A compact city verdict alone cannot prove a visit or a transmission. The [maximum v2 example](../002-data-link-iron-city/contracts/examples/save-v2-maximum.json) contains IC-E1 and O08 with no C12 transmission. O08 can also record acknowledgement of a shutdown. Check the recomputed `posternReading` for `kind === 'service'`, `earned` and a validated `lead` before a normal crossing. Keep the archive test separate.
3. **Open the door.** Enable the proposed `spec002:FD-WILDERNESS` only when the Wilderness is installed, the active city run has a signed service verdict (IC-E1 or IC-E2) and the handover has been filed. IC-E3 keeps the door shut in both directions. Keep the title route and safe resume available independently of the door. Commit location and realm together. A failed load preserves the previous safe anchor. Show all three realms in one slot summary and test return without duplicate rewards.
4. **Measure capacity.** Twenty-four rooms of evidence and two address families enlarge the snapshot. Re-measure the worst legitimate snapshot against the Spec002 T041 admission design and the December 10 bounded-parts decision. If it does not fit, propose a revised contract to the owner before writing. Compact the evidence by referencing fixture hashes instead of copying tables.
5. **Validate on both runtimes.** Across the TypeScript and PHP validators, check matching episode, content, profile and family IDs; a known room and position; outcomes; ownership; revision; and bounds. Check retained operation receipts before the policy check and again inside the final transaction.
6. **Stage readers before writers.** During rollback, support both persisted versions or hold new writes. A rollback drill must include an already-saved wilderness adventure, a signed accord and a simultaneous old-client attempt. Restoring an older database over newer legitimate progress is unacceptable.

**Route composition.** Record each Wilderness run's origin and source run reference, if applicable, in its own ledger. Derive it from the selected entry and validated history. For the Dead Letter, require current IC-E3 and the most recent validated archived service verdict in this adventure. Use the title and an isolated field exercise. Preserve every earlier realm and distinguish actual receipts from supplied examples. The independent direct start retains its pristine-earlier-realms rule. An existing expedition resumes with its original context, even after a later city replay. Check current access separately. Never copy a city ledger into a route or modify locked history.

Compose four origin-specific interactions, the two accord paths and four verdict scenes from common material. Key the follow-up by run, origin and the actual verified observations. Show the current city status separately from the historical dispatch. The underlying NW rules, scoring and recovery controls stay common. Rehearse the three dimensions together without authoring 32 separate campaigns.

**Run commitments (EW-B1/EW-B2).** Bind the accord and the verdict to a wilderness run. Spec007 introduces a *run segment* boundary at W09 for Return to the Observatory. The accord moves once, from unassigned to Link-State or DUAL. The verdict moves once, from open to an accord-eligible ending. Store the warning version, the confirmed option, the evidence reference and the operation ID. Validate the chapter, actor, accord, current proofs and allowed transition on commit. The same operation returns the original result, and conflicting requests cannot create a second signature.

**Hearing eligibility.** Derive the missing set from the 23 qualified objective IDs and their valid proofs. Keep the docket readable on an early visit. Apply the same rule in guest memory, client preparation and the server's signing transaction. Resolve an existing operation receipt first. For a new EW-B2 signature, check the current run, active segment, signed accord, O01–O23 and the verdict-specific delivery evidence or closure report together. A count, an Atlas visit or an archived proof cannot substitute for a missing ID. Reject an incomplete submission without signing, awarding O24, issuing the Invitation or changing the slot. Reconcile an older snapshot with an already accepted signature under EW-SAVE.

**Return to the Observatory.** This retires the active segment from W09 onward. It keeps O01–O08 and the X1, X2, X3 and X8 completions as current, because they are in the earlier segment. O09 and X4–X7 are retired with the segment. It fences writes from the superseded segment. **Replay the Wilderness** retires the whole run. Preview the eligible new dispatch or replay the original exercise as a historical case if no new dispatch is available. Check current crossing rights independently. Both operations are deliberate and idempotent, previewed, and preserve the prior run on cancel or failure. Restore reconciles a snapshot with the authoritative signatures and the active segment, without a checkpoint picker. Guests keep their choices in memory. On sign-in, the existing explicit load/replace decision binds the guest's run and choices together.

**Matrix.** The migration tests cover:

- empty slot;
- Underworld-only;
- each IC-E1/IC-E2/IC-E3 city run;
- IC-E3 after IC-E1 or IC-E2 with a full receipt, a compact verdict or no matching archive, including attempted reuse of another adventure's record;
- a later city replay after a Wilderness start, including a barred return, title resume, unchanged locked history and a failed load;
- Level 2 direct start, with and without later Level 1 play;
- Level 3 direct start;
- explored-wilderness-then-returned;
- signed accord without a verdict;
- each legal verdict;
- Return to the Observatory followed by a restore of a pre-return snapshot;
- Replay the Wilderness;
- two tabs racing opposite accords;
- a lost response at each fork;
- an old Spec006 client against a three-realm slot;
- loss of Level 1 or Level 2 access while Level 3 is owned;
- deletion and logout.

Exercise real Google and GitHub sign-in on separate designated accounts.

## Player library production

Drive the Wilderness Atlas from the verified walk graph, authored anchors and actual furnished cameras. Export 24 full 1280 × 720 plates plus 24 thumbnails. Derive the routing-domain, AS, VRF and IPv6 overlays from the selected scenario snapshots, with text tables generated from the same routes. A walk edge can be open while the link it shows carries no route.

Extend lookup by qualified ID and explicit volume URL to the third volume. Keep the legacy hashes, download names and Volume I/II paths. A bad wilderness bookmark lands on a readable Volume III contents page. Extend the package allowlist for the third manual, its room images, bench, PDF, worksheets and ASCII.

**Name consistency.** Use the same names for the four origins, two accords, two replay points and four verdicts in the game, book, ASCII walkthrough, Atlas and print legend. The FAQ shows how to recover a missing proof and how to return when the current Postern is closed.

**Pairing changes with readers at content freeze.**

| Change | Readers to update |
| --- | --- |
| Room or action | Atlas, FAQ |
| Scored NW fact | Manual glossary, FAQ case |
| Edge or gate | Both map layers, foldout |
| Recruit or outcome | Cast list, walkthrough |
| Save change | Help and FAQ in all volumes |
| New artifact | Credits, package manifest |

Generate guide art after final scene and camera approval. Rehearse each indexed solution from the candidate.

## Post-design constitution and dependency gates

| Principles and interview decisions | Spec contract | Build / evidence gate | Design |
| --- | --- | --- | --- |
| C1, C3, C7, C8 · 01–06, 08 | US1–US9, O01–O24, X1–X8, F1–F4, 180–300 minutes | G1 packet ride, G4 story and branches, G6 observed transfer and timing | PASS |
| C4, C9, C10 · 04, 07, 09–13 | NW01–NW24, hints, companions, retry, packet trace, declared models | G0 oracles, G1 diagnostic, G4 endings, G6 EW-A02–07/12 | PASS |
| C5, C11 · 14–19 | EW-MEDIA/EW-ACCESS, two representative rooms, the Dominion art direction | G3 representative rooms, G5 quantity, source and listening, G6 EW-A09/10 | PASS |
| C6, C12 · 21–23 | EW-SAVE, three-realm continuity, one slot, choice records, run segments | G2 reads and writes, G6 SAVE01–13, G7 rollback and real-service evidence | PASS |
| C2, C13 · 20, 23–25 | EW-A11/13, three-volume independent distribution and credits | G0 rights and host, G5 library, G7 packaging and owner release decision | PASS |
| C14, C15 · 01, 03, 20, 25 | EW-ACCESS/PERF, EW-A01–14, staged delivery | G3 accessibility and budget trial, G6 candidate audit, G7 release evidence | PASS |

**The gates.**

- **G0** freezes feasibility and independent learning expectations.
- **G1** demonstrates one real packet crossing a router, a failure and a retest.
- **G2** proves world, identity and save continuity across three realms.
- **G3** proves two finished representative rooms, W05 for IPv4 and W21 for the Dominion, with human review before art scale-up.
- **G4** completes gameplay, both accords and all endings.
- **G5** delivers audited art and audio and Volume III.
- **G6** measures the whole candidate.
- **G7** verifies packaging, migration and rollback, and a separately authorized release.

A dependent task starts only after its prerequisites. A failed gate returns its work for repair.

## Implementation schedule · 250 design tasks

**Estimate.** The gate counts are 30, 25, 25, 20, 65, 50, 22 and 13.

- **Original estimate.** The Spec001 ledger recorded 188 assignments for 168 prepublication tasks, a ratio of about 1.12. Applying it to the 247 tasks through the release decision gives 277, rounded up. Three post-decision first assignments make **280**. The initial proposed 330 ceiling reserved a further 50 starts.
- **Approved ceiling of 360.** The December 19 owner decision supersedes the proposed 330. Name the task part, failed check or review finding for every start.
- **Reforecasts.** Use G2 after the run-segment tests, G3 after the two reference rooms and G4 after the branch rehearsals.
- **Ledger.** Spec007 opens its own handoff and state with a counter at zero. Keep the one-task-per-fresh-agent convention. Record the assignment, task and dependencies, starting revision, actual change, verification and residual issue.
- **At the cap,** report gaps and the current gate, keep the last recoverable candidate and wait for direction. No task row is a completion claim.

Within each gate, work runs top to bottom where an input is produced earlier. Use the pinned local tools and isolated muted browsers. Register every new Playwright spec explicitly. Preserve the owner's foreground and in-memory sessions.

### December 19 assessment · approved loop budget

**Budget about 345 loops with four routes and smaller batches.** The original 280 forecast assumed one first assignment per design row. Keep EW-T001–250 as the parent IDs and count each separately assigned part once. The approved ceiling is 360. The estimate is a forecast.

| Work | Example split before retries | Extra starts |
| --- | --- | ---: |
| G2 · one-slot continuity | Split T059 policy into four parts, T060 capacity into three and T068 commitments into three. | 7 |
| G4 · gameplay | Split T127/131/133/138 into 3/2/3/3 parts. Group T152 practices by four, T153 side quests by four and T154 discoveries by twelve. | 17 |
| G5 · production | Use ten cast groups across T174–178. Split T186/187/188 into 6/5/4 image batches and T190/191/192 into 2/4/6 audio batches, including assets already reviewed in G3 just once. | 26 |
| G2/G4/G6 · branching | Allow two more starts for the archive and title paths at T062–063, four for origin-specific fieldwork and returns at T157, one for combined checks at T161 and one for replay journeys at T222. | 8 |

The first three splits give 300 first assignments and a forecast of 336. The four routes bring that to **308 first assignments**. Using the [Underworld record](../../docs/implementation/state.json), round up `305 × 188 / 168` to **342 through EW-T247**. Add three only for an authorized release to get **345**. With this split, 330 would permit 22 additional starts. The approved **360** allows 52, leaving 15 above the central forecast. Count new assignments, including retries, once at start. A resumed assignment and time waiting for review add none. Keep the 50 planning passes, separate commerce feature and future post-launch work outside this estimate.

The [Iron City notes through assignment 181](../../docs/implementation/spec002/loops/181-T140.md) cover 140 distinct tasks through G5. [T040 alone took 34 starts](../../docs/implementation/spec002/HANDOFF.md). Applying 148/140 with those 33 additional starts removed gives **326** overall. Applying 181/140 unchanged gives **398**. These are sensitivities to concentrated rework. The later city ledger includes combined assignments and commerce work. The [Spec006 register](../006-combined-web-launch/tasks.md) counts investigations and reruns differently.

Revisit the estimate at G2, after the W05/W21 production trial at G3, and at G4. Compare time and retries per accepted batch, missing evidence and first assignments remaining. In G2 include elapsed save time as well as capacity. [Spec006's 20-worker local repeat](../../docs/evidence/spec006/distribution/source-release/performance.md) measured p95 of 4.409 s and 31.193 s at its two largest sizes. The old exception was specific to that build. Keep the two-second target and measure rate waits, validation and recovery separately. If the forecast exceeds the chosen ceiling, report the gap before exhausting it.

### G0 · Feasibility and independent expectations · EW-T001–030

The December 19 instruction authorizes local entry. Fixture work can proceed alongside the host and tool feasibility checks. Resolve discrepancies before coding the affected evaluator.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T001 | Establish the wilderness handoff and evidence ledger | A separate state records zero prior assignments, the selected Spec006 candidate and the open gates. |
| EW-T002 | Record owner items carried from planning | Record the approved fieldwork, four origins, archive behavior, pacing and 360 ceiling. Distinguish defaults for renames, media, replay details and other refinements. Track the separate C8 PATCH request. |
| EW-T003 | Capture the combined campaign baseline | Content and schema versions, Underworld and city IDs, and hashes of save fixtures and guide resources are recorded. |
| EW-T004 | Recheck the toolchain and isolated host capability | A clean install and build, PHP/SQLite, TLS, private storage and backup prerequisites each have a named result. |
| EW-T005 | Freeze the curriculum crosswalk | Each NW rule points to the CCNA v2.0 or Network+ objective or engineer-depth lens, the primary source section, a scope limit and a reviewer. |
| EW-T006 | Inventory licenses and editable-source availability | A sample model, image and audio project can be publicly retrieved and reopened, with terms recorded. |
| EW-T007 | Write the declared-model register | Record each model's scope, profile and limits. Map each NW case to a core story action and observable proof or an optional station. Both groups need independent expectations. |
| EW-T008 | NW01 re-encapsulation deck | An independent tool reproduces both IPv4 headers, both frames with their FCS, the TTL-1 discard and the on-link case. |
| EW-T009 | NW02 addressing deck | An independent calculation reproduces the VLSM table, the alternatives, overlap and misalignment rejections, and the /31 and /32 cases. |
| EW-T010 | NW03 FHRP deck | A reviewer derives the HSRP, VRRP and GLBP MACs, the election and preemption outcomes, and the before/after switch and host tables. |
| EW-T011 | NW04 three-fault deck | Ordered expected states after each repair, the giaddr and pool selection, and the DAI red-herring finding. |
| EW-T012 | NW05 tribunal deck | Installed RIB, FIB choices, two stable flows on different ECMP members, recursion chain and the vendor AD profile. |
| EW-T013 | NW06 static deck | Tracked, untracked and floating outcomes, including a failed primary-only probe while the backup carries service, actual recovery, the single-hop BFD limit and the Null0 loop case. |
| EW-T014 | NW07–NW08 RIP decks | Round-by-round count-to-infinity tables with and without split horizon and poison, the discontiguous-network case and the authentication mismatch. |
| EW-T015 | NW09–NW10 OSPF decks | A second SPF implementation matches the before and after trees. Adjacency fault matrix, election timeline and LSA filtering per area type. |
| EW-T016 | NW11 EIGRP deck | Feasibility table, failover, query trace, variance set and the 3,328 metric reproduced independently. |
| EW-T017 | NW12 IS-IS deck | NET decoding, the adjacency rule matrix, DIS cases and an LLC frame dump with no IP header. |
| EW-T018 | NW13–NW14 BGP decks | Session-fault matrix, next-hop and AS_PATH cases, a best-path walk for each attribute step, and the RPKI validity table. |
| EW-T019 | NW15 policy deck | VRF tables, NAT translation rows, ACL first-match cases, redistribution tags, PBR, and strict and loose uRPF. |
| EW-T020 | NW16 multicast deck | MAC mapping and overlap, snooping egress sets, shared and source trees, RPF drop and the SSM case. |
| EW-T021 | NW17–NW18 overlay decks | MTU and MSS arithmetic, the declared ESP overhead verified against the RFC 4303 format, the NHRP trace, label tables with PHP, RD/RT import, SID label and VXLAN overhead. |
| EW-T022 | NW19–NW20 IPv6 addressing decks | An independent RFC 5952 canonicalizer, EUI-64, the scope matrix and Effie's drop case. |
| EW-T023 | NW21 NDP deck | Solicited-node and MAC mappings, NS/NA/RS/RA fields, DAD, the flag matrix and RA guard. |
| EW-T024 | NW22–NW23 IPv6 routing and transition decks | Link-local static routes, the OSPFv3 RID rule, Packet Too Big, the IPv6 rerun of SPF and DUAL, DNS64 synthesis and the NAT64 request and reply on the same binding. |
| EW-T025 | NW24 end-to-end deck | Traceroute per hop in both families, the asymmetric return, the silent-hop finding and the X7 service cases. |
| EW-T026 | Specify crossover acceptance pairs | X1–X8 each have independent per-layer positive and negative results, change invalidation and a loan-station alternative. |
| EW-T027 | Final incident and verdict deck | Cover the eight accord/verdict pairs. For each, omit one O01–O23 proof at a time, keeping the other inputs valid. Include stale, repeated, wrong-run and retired evidence. Check delivery requirements separately from the EW-E4 report and the EW-E3-only X6 requirement. |
| EW-T028 | Freeze the cast, model roster, prop allocation and discovery list | Fifty models, the portrait list and 300 props assigned per room. Every character has a role, a limitation and a reason to meet them. |
| EW-T029 | Confirm crossover room evaluators | R11, R06, R03, C03, C05 and C06 evaluators can be reused with snapshots, or the substitutes are named. |
| EW-T030 | Record the G0 decision | Review locks, source rights, scoped approvals, outstanding dependencies and feasibility against the named candidate. |

### G1 · A packet crosses a router · EW-T031–055

Begin with the approved NW01, NW02 and NW05 decks and a working Spec006 baseline. EW-T055 depends on the whole slice.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T031 | Add the namespaced episode catalog | Spec001 and Spec002 resolve identically. Malformed or duplicate qualified IDs fail validation. |
| EW-T032 | Validate Layer 3 scenario definitions | Dangling interfaces, overlapping subnets within a VRF, and family mismatches each identify the offending field. |
| EW-T033 | Implement IPv4 address and prefix parsing | Equivalent notations normalize. Invalid masks and malformed input receive the declared verdict. |
| EW-T034 | Implement IPv6 parsing and RFC 5952 formatting | The independent canonicalizer agrees on every NW19 case. Parsing follows RFC 4291 §2.2, so a single-zero `::` such as `2001:db8:19::200:5eff:fe00:530a` is *valid input* but is graded *non-canonical* under RFC 5952 §4.2.2. The double-`::` case is invalid input. |
| EW-T035 | Implement the IPv4 header model | The W01 vector displays its ordered fields. Checksum verification and the incremental update match. |
| EW-T036 | Implement the IPv6 header and extension chain | Hop Limit, Next Header and the Fragment header display and validate. |
| EW-T037 | Implement the per-VRF, per-family RIB | Sources, AD and metrics install and withdraw exactly as the NW05 deck says. |
| EW-T038 | Implement the FIB and longest-prefix lookup | Per-packet choices, the default route and ECMP sets match. |
| EW-T039 | Implement recursion and adjacency | The next hop resolves to a connected route and a link rewrite, and unresolvable next hops are excluded with a reason. |
| EW-T040 | Implement the forwarding pipeline | Ordered steps produce exact events, drops and reasons for the NW01 cases. |
| EW-T041 | Compose with the Spec002 frame model | The departing frame bytes and FCS match the independent vector. Share MAC, padding and FCS handling. Keep the [existing validator](../../src/domain/ethernet-frame.ts) strict. Exercise separate envelope cases for IPv6 with ICMPv6, MPLS and IS-IS over 802.3/LLC before the dependent lessons. |
| EW-T042 | Implement ICMP and ICMPv6 generation | Time Exceeded, Unreachable, Fragmentation Needed and Packet Too Big carry the declared fields. |
| EW-T043 | Define the event transcript | Deterministic replay reproduces the observer, family, VRF, reason and the resulting packet and frame. |
| EW-T044 | Connect the transcript to the packet ride | Pause, step, reverse inspection and replay show matching records and grant no extra progress. |
| EW-T045 | Expose a semantic text console | A keyboard-only player can predict, send and inspect every header field and table row. |
| EW-T046 | Graybox W01 | A guest completes O01 with Look, Talk and Use. The Seal's refusal is observable. |
| EW-T047 | Graybox W02 | The fence plan accepts any valid alternative and rejects the deck's incorrect cases. |
| EW-T048 | Graybox W05 | The tribunal and three packets produce the deck's results. |
| EW-T049 | Wire the notebook and Atlas evidence | Entries record room, attempt, family and configuration. The Atlas redraws from evidence only. |
| EW-T050 | Implement the three hint levels | Method, worked step and answer are each callable, with a separate assistance history. |
| EW-T051 | Handle an unsupported authored case | Invalid content yields a recoverable authoring error, with no learner failure and no completion. |
| EW-T052 | Implement the W01 door from C12 (in memory) | A filed IC-E1/IC-E2 handover can enter. Reject the maximum v2 example with O08 but no C12 lead, an unfiled lead and IC-E3 even with earlier success. The return lands safely. |
| EW-T053 | Register the muted diagnostic browser suite | Explicit discovery lists focused Chromium and Firefox scenarios for keyboard and pointer. |
| EW-T054 | Rehearse a failure and retest | A wrong next-hop prediction, its explanation and a fresh correct retest are reproduced through the UI. |
| EW-T055 | Record the G1 decision | The playable packet diagnostic passes its named evidence. Episode claims remain open. |

### G2 · Three-realm world and one-slot continuity · EW-T056–080

Use the G1 catalog and frozen historical fixtures. Migration, policy and recovery come before campaign writes are enabled.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T056 | Design the wilderness ledger revision | Minimum and maximum samples include the active run, segments, archived runs, the accord and verdict records and the direct marker. |
| EW-T057 | Retain historical readers | Frozen v1, v2 and Spec006 snapshots validate under their own policies. |
| EW-T058 | Implement the in-memory migration | Every known ID, outcome, caveat, item and note is preserved. Eligibility is derived only from signed city verdicts. |
| EW-T059 | Generate matching client and server policies | Both runtimes agree on the complete O01–O23 set, accord/verdict pairs, unique signatures, retained earlier proofs and active segment. Forged or superseded IDs are rejected. |
| EW-T060 | Measure the worst-case snapshot | Measure the largest legitimate three-realm state, complete save and restore times, request failures, validation cost and rate waits. Check the size and latency budgets. Test any owner-approved revision. |
| EW-T061 | Separate world movement, episode, run and segment | Returning to a room keeps the run. Only the two replay operations reset the specified objectives. |
| EW-T062 | Implement the conditional Postern door | Both eligible service routes open. Unfinished, unfiled and IC-E3 runs stay closed, with a reason. Validate the archive independently for the Dead Letter. |
| EW-T063 | Implement Level 3 title entry and resume | A new direct start has pristine earlier realms. Later play re-anchors without loss under L2-12. The archived case preserves both earlier realms. Resume keeps the existing run and its origin. |
| EW-T064 | Implement return and failed-entry recovery | An eligible W01 to C12 return lands safely. A barred return offers a way back to play. A failed room load restores the origin without duplicated inventory. |
| EW-T065 | Implement region gates | The four gates open on their objectives. Both W24 roads need O18 and O23 together. With other proofs missing, enter, inspect and leave W24 freely. Closed-gate guidance names the missing objective. |
| EW-T066 | Implement Atlas fast travel and its text list | Fast travel moves only between discovered rooms, grants no evidence and preserves safe anchors. The keyboard text list of rooms, exits, closed gates and Atlas states offers the same travel and information. |
| EW-T067 | Extend the slot and replay controls | Ownership, guest choices and exactly what each replay resets are shown, with explicit cancel and confirm. |
| EW-T068 | Implement binding choice records and segments | Account-backed accord, verdict and both replays persist atomically per operation, with ownership and evidence checks. |
| EW-T069 | Exercise competing revisions and opposing choices | Races between two real clients over the slot, the accords, the verdicts and a replay against a stale commit each yield one authoritative result. |
| EW-T070 | Exercise operation replay and old-snapshot restore | Lost responses resolve by receipt. A pre-segment snapshot honors the active segment and signatures. |
| EW-T071 | Exercise older clients and unknown versions | A Spec006 client cannot replace a three-realm slot, erase a signature or revive a retired segment. |
| EW-T072 | Exercise lost access to an earlier level | Owning Level 3 without Level 1 or 2 keeps progress. Return visits are scenic and loan stations teach. |
| EW-T073 | Verify sign-in and logout continuity locally | SAVE01/13 behavior holds for guest cancel and for logout cancel and confirm. |
| EW-T074 | Verify a lost deletion response | Operation-specific status covers completed, unknown and expired, and includes wilderness choice records. |
| EW-T075 | Adapt backup and recovery readers | Restore slot, runs, segments, choices and receipts consistently per owner. |
| EW-T076 | Rehearse a long-lived campaign reload | A migrated player crosses all three realms both ways and resumes a signed accord on a second device. |
| EW-T077 | Rehearse the guest-to-account transfer | Guest wilderness progress binds only through the explicit load/replace decision. |
| EW-T078 | Integrate entitlement boundaries | W01–W03 are free and fully playable, W04–W24 are scenic without access. This is the gameplay side only; commerce belongs to its own feature. |
| EW-T079 | Re-forecast the assignment budget | Compare starts to date, remaining first assignments and likely retries against the owner-selected ceiling. Record a recommendation. |
| EW-T080 | Record the G2 decision | Before/after migration comparisons, one-slot evidence and the remaining real-provider and staging matrix. |

### G3 · Representative rooms: W05 Hall of Living Maps and W21 Lanterns · EW-T081–100

Use the approved NW05 and NW21 oracles and the G2 contracts. These two rooms set the art, dialogue, performance and accessibility quality for IPv4 and for the Dominion before other rooms are produced in batches.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T081 | Model the W05 tribunal fully | RIB, FIB, adjacency, ECMP and recursion views agree with the deck in every step. |
| EW-T082 | Model the W21 NDP exchange fully | NS/NA/RS/RA, SLAAC, DAD and the Seal/Nadia comparison agree with the deck. |
| EW-T083 | Build W05's inspectable stations | Every station has a keyboard action and exposes exact rows. Route source, installed state and reply use separate shapes and words. |
| EW-T084 | Build W21's inspectable lanterns | Every lantern exposes its exact message fields. The glow is never the sole carrier of information. |
| EW-T085 | Author the Hall's dialogue | Ribbit, Fibber, Annie, Ada, Metrick and Longshot distinguish the control plane from the data plane. Dialogue can be skipped and revisited. |
| EW-T086 | Author the Seal's retirement scene | The beach-chair joke, the "handful of glowing fish" exchange and the friendship lines are accurate and skippable. |
| EW-T087 | Build the W05 Blender scene and focal models | The saved editable sources reopen with a registered camera, placed stations and walk anchors. Apprentice and Photon scale are checked in play. |
| EW-T088 | Build the W21 Blender scene and focal models | The same as EW-T087, plus the Dominion palette and rune alphabet established. |
| EW-T089 | Produce the generated layers and portraits for both rooms | Actual generation records exist, with accepted inputs and outputs matching the on-screen assets. Inspected at both desktop sizes. |
| EW-T090 | Rig and export the focal animations | The Seal, Nadia, Fibber and the floating maps animate. The reduced-motion poses keep every clue. |
| EW-T091 | Compose and audition both sound scenes | The Hall theme and the Dominion suite, with effects and selected speech. Sources, captions, controls and listening notes are recorded. |
| EW-T092 | Implement the table and text scenes | With motion, color and audio removed, players can still predict and verify every route and neighbor. |
| EW-T093 | Benchmark both rooms | Cold load, frame rate, triangles, textures and disposal are recorded with named hardware and browser. |
| EW-T094 | Exercise missing-media recovery | Missing images or a lost WebGL context leave semantic stepping, evidence and focus intact. |
| EW-T095 | Check hextet speech and address reading | A screen reader announces addresses group by group, with `::` expansion available on demand. |
| EW-T096 | Review beginner, technical and visual responses | Firsthand observations are specific to the candidate. Misunderstandings about AD versus longest match, and about the Seal's limit, are resolved. |
| EW-T097 | Check the Dominion's art direction against the city | The owner reviews matched views that compare continuity with the earlier realms and the Dominion's distinctness. |
| EW-T098 | Record the representative performance budget | Per-room budgets confirmed or revised, with evidence, before batching. |
| EW-T099 | Freeze the per-room production template | Camera, lighting, verb rail, station grammar and text-table conventions are recorded for batch production. |
| EW-T100 | Record the G3 owner review and decision | The finished rooms, source audit, listening and measurements are reviewed explicitly. Identify the accepted W05 and W21 references. Reforecast using measured production and review effort. |

### G4 · Complete wilderness gameplay · EW-T101–165

This gate depends on G1's packet pipeline, G2's state and G3's references. Each room can consume only approved rule fixtures.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T101 | Author the full walk graph | The 24 rooms, 29 edges, door and gates match the specification. The installed destinations are checked against the Atlas. |
| EW-T102 | Finish W01 | O01 starts from every eligible entry, compares both envelopes and stages the Seal's refusal. Optional Proxy ARP station. |
| EW-T103 | Finish W02 | O02 accepts valid alternatives, and the broadcast secret plays. |
| EW-T104 | Implement the FHRP models | HSRP, VRRP and GLBP elections, preemption, hold timers and gratuitous ARP match the deck. |
| EW-T105 | Finish W03 and X2 | O03 shows the switch table move and the unchanged host mapping. The SVI, subinterface and routed-port stations work. |
| EW-T106 | Implement the DHCP relay model | DORA through a relay with giaddr and pool selection matches the deck. |
| EW-T107 | Finish W04 and X1 | The three faults are repaired in any order, with per-layer proof observed bottom-up. Tests cover the top-down order (helper first) and a mixed order. The DAI red herring is resolved correctly. |
| EW-T108 | Connect the tickets to their earlier-realm rooms | X1 combines fresh snapshots from R11/R06 and C06 with their own reasons. Read-only evaluators are added at `spec002:C03` for X2 and X5, at `spec002:C05` for X3 and at `spec001:R03` for X8. None of them changes Spec001 or Spec002 outcomes, and each loan station is equivalent. |
| EW-T109 | Finish W05 production gameplay | The G3 tribunal integrates with region progress and the Atlas. |
| EW-T110 | Implement static routes, tracking, BFD and Null0 | Every NW06 case matches the deck, including the untracked route at the fallen bridge. |
| EW-T111 | Finish W06 | O06 is verified through failure and recovery. The Black Hole's first redemption plays. |
| EW-T112 | Implement the RIP model | Rounds, timers, split horizon, poison and the metric-16 boundary match. |
| EW-T113 | Finish W07 | The player identifies the breaking update. The lily-pad practice is untimed. |
| EW-T114 | Finish W08 | Discontiguous networks, authentication, passive interfaces and the summary all pass. |
| EW-T115 | Implement the OSPF model | Adjacency checklist, router ID, cost and reference bandwidth, real SPF and ECMP all match. |
| EW-T116 | Finish W09 | O09 covers the adjacency fault and the SPF before and after. The silver-thread practice. |
| EW-T117 | Implement EW-B1 at W09 | Two named warnings with Back focused. Cancel preserves preparation. Confirm signs once. |
| EW-T118 | Implement multi-area OSPF | Election without preemption, priority 0, the LSA types, and area-type filtering and translation all match. |
| EW-T119 | Finish W10, including the Link-State exclusive assignment | O10 and the ABR summary with Null0 on the Link-State Accord. The assignment is closed on DUAL. |
| EW-T120 | Implement the EIGRP model | Topology table, feasibility, failover, query trace, variance and stub all match. |
| EW-T121 | Finish W11, including the DUAL exclusive assignment | O11 and the stub/summary assignment on DUAL. The assignment is closed on Link-State. |
| EW-T122 | Implement the IS-IS model | Adjacency rules, the attached bit, DIS, metrics and the LLC encapsulation view all match. |
| EW-T123 | Finish W12 | O12 and the TLV tablet practice. The Iron City frame view reappears. |
| EW-T124 | Implement the BGP session and policy models | Session faults, next hop, AS_PATH loop, best-path order and RPKI all match. |
| EW-T125 | Finish W13 | O13. The Phoenix appears. Porter's greeting is labeled as a Layer 4 teaser. |
| EW-T126 | Finish W14 | O14. The parliament debate practice exercises each attribute. |
| EW-T127 | Implement VRF, NAT, ACL, PBR, uRPF and redistribution | Every NW15 case matches, including the shared-service leak and the translations. |
| EW-T128 | Finish W15 | O15 uses the accord's IGP for redistribution. The passport office practice. |
| EW-T129 | Implement the multicast model | IGMP, snooping, PIM trees, RPF and the MAC overlap all match. |
| EW-T130 | Finish W16 and X5 | O16. The X5 return to C03 or the loan station. |
| EW-T131 | Implement tunnel encapsulation | GRE, 6in4, the declared ESP profile, NHRP and LISP mapping all match, with MTU checks. |
| EW-T132 | Finish W17 | O17, the 6in4 portal and Gregory's overheard tunnel. |
| EW-T133 | Implement label switching and overlays | MPLS push/swap/pop with PHP, L3VPN RD/RT, SR labels, VXLAN/EVPN, pseudowire and IRB all match. |
| EW-T134 | Finish W18 and X4 | O18 and the X4 VNI mismatch case, fixed only by aligning the VNI. The optional missing-L3-VNI variant is fixed only by the VRF association. |
| EW-T135 | Finish W19 | O19 and the runestone practice. Colonel Colon faints on a double `::`. |
| EW-T136 | Finish W20 | O20, Effie's drop case and the address-choice puzzle. |
| EW-T137 | Finish W21 production gameplay | The G3 lanterns integrate. Compare Neighbours unlocks. |
| EW-T138 | Implement IPv6 routing for each family | Static routes with link-local next hops, OSPFv3, EIGRPv6, IS-IS IPv6, RIPng and MP-BGP all match their decks. The OSPFv3 adjacency is required on both accords. |
| EW-T139 | Finish W22 | O22 uses the accord's IGP in IPv6, plus the Packet Too Big case. |
| EW-T140 | Implement NAT64/DNS64 and dual stack | Synthesis, translation state and the dual-stack comparison all match. |
| EW-T141 | Finish W23 | O23. NPTv6 and SRv6 are labeled views. |
| EW-T142 | Implement X6 across W17 and W23 | The large-packet loss, the filtered-ICMP cause and the MTU or MSS fix are verified both ways. |
| EW-T143 | Implement the final incident | Leak, backbone loss and return-path fault per the deck on each accord. |
| EW-T144 | Implement traceroute and the return path | The per-hop candles and the asymmetric-return verification match the deck. |
| EW-T145 | Implement EW-B2 and its four verdicts | List missing proofs and directions in the docket and its text view. Require EW-B1 and O01–O23 for all four signatures. Require the specified delivery evidence for EW-E1–E3 or the report for EW-E4. Confirm only after a separate warning. |
| EW-T146 | Finish W24, the harbor boundary and the cliffhanger | Delivery, the Quartermaster's bundles and the future boundary, with no simulated transport. |
| EW-T147 | Implement the forward contract F1–F4 | The leads, the Invitation and the harbor door are present. F1 and F2 content is tested for each verdict and address family. A build without Layer 4 finishes every outcome. |
| EW-T148 | Implement X7 | The ping-succeeds, service-fails findings are recorded as a Layer 4 lead without Layer 3 credit. |
| EW-T149 | Implement X3 | Two hosts on the same subnet in different VLANs. Both valid fixes. Loan station. |
| EW-T150 | Implement X8 | PPP LCP/IPCP/IPv6CP and the PPPoE MTU, with the R03 return or loan station. |
| EW-T151 | Verify loan stations for every ticket | Each ticket can be completed without access to an earlier realm. |
| EW-T152 | Build the 24 optional practices | Each teaches, explains, retries and exits through untimed controls. No score gates progress. |
| EW-T153 | Build the 16 side quests | Each completes and exits independently with accurate content. |
| EW-T154 | Place the 36 hidden discoveries | Each is technically truthful, findable and never required. |
| EW-T155 | Integrate companions, recruitment and party | Discover, recruit and upgrade effects for every companion, each with equivalent solo evidence. |
| EW-T156 | Implement the 30 items and ticket rewards | Stable IDs. No required unique item can be lost. Items never substitute for observations. |
| EW-T157 | Integrate origin-specific fieldwork, accord briefings and epilogues | The four origins each change a playable action at W01, W05 or W06 and the W24 return scene. Preserve accord, verdict, source identity and earlier-realm caveats. Archived endings identify their runs. |
| EW-T158 | Implement Return to the Observatory | Retires W09 onward (O09–O24 and X4–X7) and keeps O01–O08 with X1, X2, X3 and X8, previewed, idempotent and fenced. |
| EW-T159 | Implement Replay the Wilderness | Retires the run, starts at W01 and preserves earlier realms and labeled history. |
| EW-T160 | Audit warnings, hints and repeated actions | Back focus, cancel, Escape, held keys and skipped dialogue cannot commit or write. Duplicate confirmations grant no new rewards. |
| EW-T161 | Rehearse every accord and verdict pair | Check all eight eligible cases and 184 single-missing-proof cases (2 × 4 × 23) in the shared client and server policies. Exercise all 32 origin/accord/verdict combinations for correct actions, consequences and equal eligibility. Include EW-E4 with unverified delivery. |
| EW-T162 | Rehearse both replay points | From each signed state, earn a different accord and verdict. Return keeps earned O01–O08 and requires fresh O09–O23. Full replay requires fresh O01–O23. Restore an older snapshot and attempt a signature from a retired segment. Verify that neither restores retired credit. |
| EW-T163 | Rehearse cross-realm free roam and recovery | Backtrack to C12 and R12 after signing, and retry as a guest before a verdict. A direct start then plays earlier levels. |
| EW-T164 | Run a whole-route timing estimate | Time O01–O23 through one O24 signature by region. Include X1, X2, the accord assignment, backtracking and X6 if pursuing EW-E3. Separate optional station time. Keep the internal estimate distinct from EW-T230. |
| EW-T165 | Record the G4 decision | Every mandatory objective and all optional exits have traceable evidence. Rooms are compared against the W05 and W21 references. Reforecast after the branch rehearsals. |

### G5 · Media production and Volume III · EW-T166–215

Use the reviewed W05 and W21 art direction. Produce the remaining source assets in batches by region. Final plates, printed maps, screenshots and walkthroughs depend on accepted placements and G4 controls. Count the G3 assets once.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T166 | Freeze the media inventory and source policy | Each planned ID has class, room or use, source, export, author, rights and review owner. |
| EW-T167 | Finish Region I scenes (W01–W04) | Each reopens in Blender with a working camera, anchored props and a readable packet close-up. Compared in play with W05. |
| EW-T168 | Finish Region II scenes (W06–W08) | As EW-T167, compared with W05. |
| EW-T169 | Finish Region III scenes (W09–W12) | As EW-T167. The desert temples and canopy observatory are distinct. |
| EW-T170 | Finish Region IV scenes (W13–W16) | As EW-T167. Bazaar, parliament, ministry and musical forest. |
| EW-T171 | Finish Region V scenes (W17–W18) | As EW-T167. Labyrinth and railway. |
| EW-T172 | Finish Region VI scenes (W19–W20, W22–W23) | As EW-T167, compared with W21. |
| EW-T173 | Finish Region VII scene (W24) | The harbor, future boundary and ending staging. |
| EW-T174 | Cast models 1–10 | Each has a distinct editable model, an optimized export and observed use, checked beside the apprentice at the gameplay camera. |
| EW-T175 | Cast models 11–20 | As EW-T174. |
| EW-T176 | Cast models 21–30 | As EW-T174. |
| EW-T177 | Cast models 31–40 | As EW-T174. |
| EW-T178 | Cast models 41–50 | As EW-T174. Variants are credited to their base identity. |
| EW-T179 | Props for Region I | The allocated count of distinct new placed props matches the manifest, with geometry, materials and markings inspected. |
| EW-T180 | Props for Region II | As EW-T179. |
| EW-T181 | Props for Region III | As EW-T179. |
| EW-T182 | Props for Region IV | As EW-T179. |
| EW-T183 | Props for Region V | As EW-T179. |
| EW-T184 | Props for Region VI | As EW-T179. The Dominion's crystalline material set. |
| EW-T185 | Props for Region VII and the bench | As EW-T179. |
| EW-T186 | Produce scene layers | At least 72 usable generated layers, with originals, edit provenance and visible scene use. |
| EW-T187 | Produce portraits | At least 75 portraits with generation or derivative records and runtime placements. |
| EW-T188 | Produce inventory and diagnostic illustrations | At least 48, covering 30 items, 3 ticket rewards and the diagnostic plates. |
| EW-T189 | Prove the presentation modes | Real-time focal model, layered scene and rendered sprite each work with the same verbs and text. |
| EW-T190 | Compose the wilderness score | At least 16 original cues, including the Dominion suite, with editable sources and audible review. |
| EW-T191 | Produce ambience and effects | 24 room profiles and at least 80 effects, auditioned with independent controls. |
| EW-T192 | Audition and produce voices | At least 120 lines with scripts, pronunciation checks for acronyms and hextets, captions and provenance. |
| EW-T193 | Audit media in situ | Every counted asset is verified against a shipped use, compared per batch with the references. |
| EW-T194 | Author the Volume III manuscript | Explain the four origins, both accords, replay points and verdicts without spoilers. Distinguish harbor access from the 23 proofs needed to sign. Mark optional engineering stations. |
| EW-T195 | Edit the combined reference sections | Contents, glossary, map key, credits and edition notes agree with the game's terms across all three volumes. |
| EW-T196 | Author the ASCII FAQ for the wilderness | Indexes both accords, all verdicts, both replays and every NW answer. 77 columns. |
| EW-T197 | Finish the optional, recovery and replay walkthroughs | Covers the tickets, practices, side quests, discoveries policy, direct start, cancel, Retry and both replays. |
| EW-T198 | Implement Volume III navigation and bookmarks | Relative URLs, the old hashes and the wilderness deep links survive history and print. |
| EW-T199 | Render the Wilderness Atlas plates | 24 full plates and 24 thumbnails match the approved cameras and placements. |
| EW-T200 | Build the walk atlas and discovery map | Regions, gates, both accord assignments and the future boundary are shown. Discovery is respected. |
| EW-T201 | Build the routing overlays | AS, VRF, IPv6 and pre/post-failure views agree with domain events and text tables. |
| EW-T202 | Produce the route-ticket field sheet | Both landscape Letter pages are legible with the five prompts and the region map. |
| EW-T203 | Produce the field-engineering worksheets | Subnetting, route selection, SPF, DUAL, best path and IPv6 worksheets, with answer keys in the spoiler edition. |
| EW-T204 | Produce the inspection bench | IPv4 header, IPv6 chain and MPLS stack, each with a model, a still and accessible reveal questions. |
| EW-T205 | Connect the in-game contextual guides | Title, game or notebook open the right Volume III page while the unsaved note survives. |
| EW-T206 | Rehearse guide and warning accessibility | Guide text compared with every fork warning. 77-column FAQ, keyboard navigation, print and no-WebGL stills. |
| EW-T207 | Audit edition provenance and credits | Guide art hashes match the final models. All three volumes credit their exact source revisions. |
| EW-T208 | Extend the release inventory for three volumes | The candidate contains all manuals, FAQs, PDFs, worksheets, benches and atlases at tested nested paths. |
| EW-T209 | Write the companion and cast compendium pages | Every character has role, limitation, art and its variants. |
| EW-T210 | Produce the Dominion rune alphabet and legend | A text equivalent exists for every rune. Never the only carrier of information. |
| EW-T211 | Produce the region title cards and transitions | Seven region cards with reduced-motion versions. |
| EW-T212 | Produce the ending sequences | Four endings and two debriefs, each with text, captions and a skip. |
| EW-T213 | Produce the Great Crossing cliffhanger staging | The bundles scene is clearly labeled a future boundary. |
| EW-T214 | Reconcile the media quantities | 24/50/75/300, the image and audio minima and the guide obligations reconciled with evidence. |
| EW-T215 | Record the G5 decision | Matched game views, reopened sources, runtime exports and owner observations reconciled for each batch. |

### G6 · Whole-episode validation and refinement · EW-T216–237

Use a combined G4/G5 candidate with a recorded revision. Isolate browser and API runs from the owner's sessions. Attribute measurements, human feedback and owner decisions separately.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T216 | Freeze the candidate and oracle versions | Source, build and expected-answer sets have attributable immutable identities. |
| EW-T217 | Run complete domain and content validation | Every NW family, error case, graph and malformed fixture reconciles with its independent expectation. |
| EW-T218 | Run the Underworld and Iron City regression suites | Existing cases keep their individual status. New composite cases are identified separately. |
| EW-T219 | Run the network transfer suite | Novel topologies, prefixes and addresses test transfer outside the scripted solutions in both families. |
| EW-T220 | Run campaign migrations and choice reconciliation | PHP and client agree on every matrix row, including segments and direct starts. |
| EW-T221 | Run the API isolation and failure matrix | SAVE01–13, retries, ownership, CSRF, conflict, logout and deletion. |
| EW-T222 | Execute the guest branch, return and replay journeys | Muted fresh runs cover each origin, both accords, every verdict and both replays. Rehearse an early harbor visit, directions back, recovery and signing. Check the archived letter with the city closed and verify that later replay never rewrites the original ending. |
| EW-T223 | Execute the optional and companion journeys | Skip optional tickets, practices, engineering stations, side quests and discoveries on both accords. Confirm that X1 and X2 remain required and skipping X6 excludes only EW-E3. Companions progress independently. |
| EW-T224 | Check all three guide volumes against gameplay | Bookmarks, current-room lookup, downloads, walkthroughs and zero writes. |
| EW-T225 | Run the native browser and narrow-layout matrix | Named desktop engines including native Mac Safari, plus 320/390-pixel reflow. |
| EW-T226 | Conduct a manual accessible traversal | Keyboard, screen reader with hextet reading and the Atlas text list, motion-off step tables, 200% zoom, quiet, reduced motion and low detail. Both forks inspected, cancelled and confirmed. |
| EW-T227 | Measure network and render budgets | Cold shell, worst room, worst uncached room transition (including cross-region fast travel) and sustained frame times, with hardware and profile recorded. |
| EW-T228 | Measure mixed backend load | Twenty isolated staging sessions with the enlarged state: p95, errors and lock contention. |
| EW-T229 | Rehearse failed assets and interrupted saves | Failed room, lost WebGL context, missing audio and expired session each recover honestly. |
| EW-T230 | Conduct a beginner first play | Time the full first route as in EW-T164. Observe whether a beginner can find missing proof and distinguish a core action from an optional station. Ask what closes before confirming. Record transfer answers and hint use separately. |
| EW-T231 | Conduct the technical and editorial review | A network reviewer checks sources and caveats for every NW rule. An editor reconciles the manual, FAQ and maps. |
| EW-T232 | Conduct the originality and rights review | Cast, writing and art are checked against C1/C13, including the Count Downula catchphrase and the folklore figures. |
| EW-T233 | Triage the whole-episode findings | Each issue identifies requirement, candidate, reproduction, effect and owner. |
| EW-T234 | Fix and retest material issues | Corrected candidates have rerun evidence for each affected gate. |
| EW-T235 | Obtain the owner's whole-episode disposition | Attributed to the exact candidate, with exceptions, unmeasured items and remaining work. |
| EW-T236 | Reconcile the forward contract | F1–F4 are present, and a build without Layer 4 content completes every outcome. |
| EW-T237 | Record the G6 decision | EW-A01–14 map to verified, failed or outstanding checks. |

### G7 · Independent build, recovery and release · EW-T238–250

Use the G6-reviewed revision. Packaging and staging require their own authorized stage. Public integration, publication, commerce and production checks require an explicit owner release instruction for Spec007 and a separate commerce feature.

| Task | Work | Close when |
| --- | --- | --- |
| EW-T238 | Build from an independent public checkout | Dependencies, editable sources and all three guide editions resolve without private website files. |
| EW-T239 | Produce and compare separate candidate builds | Archive, manifest and checksum comparisons identify the exact reproducible candidate. |
| EW-T240 | Audit legal and private-data boundaries | Credits and licenses are present. Extraction excludes player data, credentials and operator files. |
| EW-T241 | Rehearse the nested arcade integration | An isolated site fixture serves all three realms, the guides and the deep links at the registered base. |
| EW-T242 | Rehearse the read-before-write rollout | The staged service reads old and new slots before a new client commits wilderness data. |
| EW-T243 | Verify real provider restores | Separate Google and GitHub accounts restore their own three-realm progress. |
| EW-T244 | Rehearse backups and deletion replay | An isolated restore reconciles runs, segments and choices with snapshots and ownership. |
| EW-T245 | Rehearse mixed-version rollback | Slot and choice history survive rollback, and old clients cannot overwrite them. |
| EW-T246 | Test the staged end-to-end journeys | A fresh guest, an eligible city save, a Level 3 direct start and a guide-only visitor each reach their destinations. |
| EW-T247 | Reconcile gate evidence and record the owner's stage decision | The release dossier links candidate, matrix, recovery and limitations. The publication scope and digest, or an explicit hold, are recorded. |
| EW-T248 | Integrate the approved release | Under release authority, the scoped changes match the approved artifact and a rollback copy is retained. |
| EW-T249 | Verify the public player and operator paths | Authorized checks of anonymous guide and game URLs, save isolation and backup monitoring. |
| EW-T250 | Close G7 and archive the handoff | The published candidate, the actual assignment count, the evidence and the disposition are archived. A hold leaves EW-T248–250 pending. |

## Acceptance-to-task index

All task numbers below carry the EW-T prefix. The anchor tasks produce the named behavior. The last column supplies independent acceptance, recovery or human review. If an oracle or a referenced scene changes, repeat the affected check on the new candidate. Shared coordination and gate records apply across the index (001–003, 030, 079–080, 165, 216, 237).

| Spec acceptance | Principal build tasks | Verification and release tasks |
| --- | --- | --- |
| EW-A01 · Entry, walk graph and gates | 031, 049, 052, 056–066, 101, 157 | 076, 161, 163, 220, 222, 246 |
| EW-A02 · NW01–NW08 | 005, 007–014, 032–044, 046–048, 051, 081, 085, 102–114 | 053–055, 217, 219, 231 |
| EW-A03 · NW09–NW14 | 015–018, 115–126 | 217, 219, 230–231 |
| EW-A04 · NW15–NW18 | 019–021, 127–134 | 217, 219, 231 |
| EW-A05 · NW19–NW23 | 022–024, 034, 036, 082, 086, 135–141 | 217, 219, 226, 231 |
| EW-A06 · Optional and crossover work | 007, 026, 028–029, 105, 107–108, 130, 134, 142, 148–156, 209 | 161–163, 218, 223 |
| EW-A07 · Accords, verdicts and replay | 027, 059, 065, 068, 117, 119, 121, 143–145, 157–160 | 161–162, 220–222, 226, 230 |
| EW-A08 · Save and migration | 056–078 | 220–221, 228–229, 242–245 |
| EW-A09 · Media | 028, 087–091, 099, 166–192, 209–213 | 097, 100, 193, 207, 214–215, 231–232, 235 |
| EW-A10 · Access and performance | 045, 060, 083–084, 092–095, 198–206 | 098, 224–229, 234 |
| EW-A11 · Three library volumes | 194–208 | 215, 224, 231, 241, 246 |
| EW-A12 · Teaching and learning | 005–027, 050, 096, 160, 164 | 219, 230–235 |
| EW-A13 · Independent recovery and distribution | 004, 006, 075, 207–208 | 238–250 |
| EW-A14 · Forward contract | 025, 143–148, 212–213 | 161, 222, 236 |

## Planning review log · 50 passes

Each row follows an edit and a document or paper-case check. The final column records what still needs production evidence. Every implementation row in the schedule above starts pending.

| Pass | Assessment | Design revision | Verification during planning | Still to verify |
| --- | --- | --- | --- | --- |
| 01 | The owner's Layer 3 direction, design narrative and four intake answers must become a complete, traceable episode contract without code. | Drafted both documents: clarifications, 9 stories, 24 rooms with 29 edges, 24 NW rules with paper cases, 8 tickets, forward contract, accords, verdicts, replay points, Volume III, media, save, acceptance and a 250-task, 8-gate schedule. | Recomputed the W01 IPv4 checksums (TTL 64 → `8e6a`, TTL 63 → `8f6a`, both verifying to zero). Python's `ipaddress` confirms the NW19/NW23 canonical forms. The VLSM table, SPF/ECMP, DUAL and the multicast, NDP and VXLAN values were checked by hand. Task IDs EW-T001–250 are contiguous. | Remaining passes 02–50 refine the documents. All implementation evidence is prospective. |
| 02 | NW13 gave 60/180 s BGP timers as "the default" without saying whose default it is. RFC 4271 suggests different values. | Labeled 60/180 as the Cisco profile default. Added the RFC 4271 §10 suggested 90 s hold time with keepalives at one third, and the §4.2 rule that the lower proposed hold time wins. | Compared with RFC 4271 §§4.2, 10 and the Cisco BGP profile values. C10 vendor attribution satisfied. | EW-T018 reviewer confirms the timer values for the pinned IOS XE release. |
| 03 | NW05 contradicted itself. The candidate list gave `198.51.100.0/25` one OSPF next hop, but Metrick's ECMP lesson installs two cost-20 paths to that prefix. The `.200` outcome also gave no reason. | Gave the /25 a second OSPF next hop, `203.0.113.26`, with cost 20 on both paths, and pointed Metrick's sentence at those two paths. Stated that `.200` falls to the /24 because the /25 covers only `.0`–`.127`. Picked `.26` to avoid `203.0.113.20`, which NAT uses. | Ran the `python3 -I ipaddress` longest match. `.7` resolves to the /25, `.200` to the /24, `192.0.2.99` to the default. The /25 broadcast is `.127`. `.26` is in `203.0.113.24/30`. Grep found no other use of `.24`–`.27`. | The EW-T012 oracle fixture for W05 must carry both ECMP next hops. |
| 04 | The index gave EW-A06 no X1 or X2 task, though X1 and X2 are required: EW-T105 and EW-T107 were missing. Only X1 had a task connecting it to earlier realms. X2 and X5 at C03, X3 at C05 and X8 at R03 had no evaluator task. | Added EW-T105 and EW-T107–108 to the EW-A06 principal tasks. Widened EW-T108 to cover every earlier-realm room: read-only evaluators at C03, C05 and R03, which leave Spec001 and Spec002 outcomes unchanged, each with an equivalent loan station. The task count stays 250. | Grepped the plan for X1–X8 implementing tasks: 105, 107, 108, 130, 134, 142, 148, 149 and 150 now all appear in or under the EW-A06 index. The task row count is still 250. | G0 EW-T029 confirms each earlier-realm evaluator, or a named substitute, before implementation. |
| 05 | The CCNA v2.0 crosswalk for the IPv4 and L2/L3 boundary row cited 2.1a/d only, though W02 teaches router-on-a-stick 802.1Q subinterfaces (2.1.b). It cited 4.7b DAI but not 4.7a, though the W04 red herring turns on a missing DHCP snooping binding. | Changed the exam lens to 2.1a/b/d with routed ports, subinterfaces and SVIs named, and to 4.7a/b with the snooping dependency stated. | Compared with the extracted v2.0 text: 2.1.a L2/L3 physical, 2.1.b 802.1Q trunk, 2.1.d SVI, 4.7.a DHCP snooping, 4.7.b DAI. Grepped spec lines 245 and 258 to confirm the taught content. | EW-T005 freezes the crosswalk against the pinned v2.0 PDF. |
| 06 | C8 canon check. The Lost is the Outage manifestation resolved by diagnosis and repair, the Phoenix is the Pathfinder's helper with an explicit W23 variant, and the Black Hole's redemption is the Null0 summary. All three are consistent. One defect: the final incident said a leaked /25 made the Parliament "prefer" it, which suggests BGP best path chooses between a /24 and a /25. | Restated the leak. AS 64510 announces a bogus more-specific `198.51.100.0/25`. Longest prefix match draws traffic to it, not the BGP decision process. RPKI marks it Invalid against the NW14 ROA because a /25 exceeds maxLength 24, whatever origin the leak carries. | Re-read constitution C8: the guardian and helper pairs, The Lost, and variants rather than inconsistent identities. Compared with RFC 6811 §2: a covered route that exceeds maxLength is Invalid. The NW14 ROA `198.51.100.0/24 maxLength 24 AS64498` was confirmed at spec line 411. | EW-T027 encodes the leak in the verdict deck on both accords. |
| 07 | Gating ambiguity. The region-gate text said W23–W24 and W18–W24 open after O23 and O18 "respectively", then said W24 needs both. O18 and O23 each claimed to open one road. An implementer could open W18–W24 on O18 alone. | Made it one rule: both roads into W24 stay closed until O18 and O23 are both complete, then open together. The O18 and O23 unlock cells were rewritten to match. | Grepped every mention of W18–W24, W23–W24 and the new "roads into W24" phrase: the gate list and both objective rows agree. The internal edge count of 29 is unchanged. | EW-T065 asserts both W24 edges are closed with exactly one of O18 or O23. |
| 08 | Playtime arithmetic. The seven region budgets summed to 185–310 minutes, outside the 180–300 target that EW-A12, EW-T164 and the gate table use. | Region I is now 25–40, since W01 reuses the Iron City letter and arrival is short. Region VII is now 10–15, since W24 reuses earned tools. Added a sentence that the ranges sum to the target. | `python3 -I` parsed the region table: minimums 180, maximums 300. Grep found no other per-region minute figures. | EW-T164 and EW-T230 measure the actual per-region times. |
| 09 | NW08 fact check against RFC 1058 and RFC 2453. The RIPv1 discontiguous case said both sides advertise `172.16.0.0/16` "so traffic goes to the wrong side". With the two routers the room defines, the failure is that neither learns the other's /24. Wrong-side forwarding needs a middle router that holds two equal summaries. | Restated the case. Only classful `172.16.0.0` crosses the `10.0.0.0` boundary with no mask, and the subnets stay mutually unreachable. Wrong-side forwarding is now an optional three-router variant. The NW07 count-to-infinity trace was re-derived and kept: C 1, B 2, then 3, 4 … 16. | Checked against the addressing-considerations sections of RFC 1058 and RFC 2453: no mask, classful interpretation, subnets hidden across a major-net boundary. Section numbers will be pinned in the deck. The NW07 trace was stepped by hand: each exchange adds 1 until 16. | EW-T014 deck reproduces both the two-router and three-router outcomes. |
| 10 | NW06 boundary case said a floating route at AD 1 "would tie or win". A static route at the primary's AD 1 cannot win. It ties, both routes install, and the backup carries live traffic. | Restated it as a tie that creates equal-cost paths with the backup in use. Added why AD 10 floats: above static 1, below the dynamic defaults except connected 0 and EIGRP summary 5, matching the NW05 Cisco AD profile. | Compared with the NW05 profile 0, 1, 5, 20, 90, 110, 115, 120, 170, 200, 255: 10 sits between 5 and 20. Cisco documents that equal-AD static routes to the same prefix are both installed. | EW-T013 deck includes the AD 1 tie as a negative case. |
| 11 | Owner direction: "IPv6 stuff needs to be together". The room table keeps IPv6 lessons in W19–W23, but four IPv6 touches sit outside Region VI with no rule for their status: the W17 6in4 portal, X6's IPv6 half, X8 IPv6CP and the EW-E3 check at W24. An implementer might scatter IPv6 teaching. | Added a binding rule to the owner-direction item. Every scored IPv6 lesson lives in Region VI. The four outside touches are named as signposts that teach no IPv6 rule of their own. Static, RIP, RIPv2, OSPF, EIGRP, IS-IS and BGP were confirmed to have dedicated rooms: W06, W07, W08, W09–W10, W11, W12, W13–W14. | Grepped every IPv6, 6in4, OSPFv3 and EIGRPv6 mention outside lines 465–560 (NW19–NW23). Each is one of the four named signposts, a summary, or a Region VI reference. | EW-T005 records the Region VI scoring boundary in the crosswalk. |
| 12 | NW09–NW10 fact check. The SPF case and the election case are correct. Two vendor values were stated as protocol facts, against C10: the 100 Mb/s reference bandwidth and the E2 seed metric of 20. RFC 2328 makes interface cost configurable, and both numbers are Cisco defaults. | Labeled the 100 Mb/s reference and the seed metric 20 as Cisco-profile vendor defaults, noting that the seed metric applies to most redistributed sources. Stated that RFC 2328 leaves interface cost to configuration. Made E1 precise: it adds the internal cost to the ASBR. | Recomputed SPF with `python3 -I` Dijkstra. Before the failure: C 5, E 7, B 8, D 9, tree A→C, C→B, C→E, B→D. After C–B fails: B 10, D 11 with predecessors {B, E} (ECMP). Checked `reference-bandwidth 100000`: 1 G gives 100, 10 G gives 10. | EW-T015 second SPF implementation reproduces both trees. EW-T007 records the Cisco profile values. |
| 13 | NW11 fact and citation check. The DUAL table, variance and classic metric are correct. The citation "RFC 7868 §§5.3, 5.6" points at the wrong sections: the feasibility condition is §3.3, the DUAL finite-state machine is §3.5, and classic metrics are §5.6.1. | Corrected the citation to §§3.3, 3.5, 5.6.1. The pass 09 RIP sections are now pinned too: RFC 2453 §3.4 (distance vector, including §3.4.3 split horizon), §3.7 (addressing considerations), §3.8 (timers). | Fetched the RFC 7868 and RFC 2453 texts and read their tables of contents. Recomputed 256 × (10⁷/10⁶ + 30/10) = 3,328. Variance: 2 × 30 = 60, Y 40 < 60 installs, and Z 45 is excluded as not feasible since 35 ≥ 30. | EW-T016 deck cites the pinned sections. |
| 14 | NW12 IS-IS checked and correct: NET fields, L1/L2 rules, attached bit, DIS 64 and preemptive, narrow 63, LLC `0xFE`. NW13's diagnosis said a wrong `remote-as` leaves the session "sitting in Active". In fact TCP connects, the OPEN is rejected with a Bad Peer AS NOTIFICATION, and the session cycles through Idle. "Stuck in Active" is the TCP-failure symptom, which teaches the wrong cause. A comma splice also ran two sentences together. | Rewrote the diagnosis: TCP 179 connects, then a NOTIFICATION with OPEN Message Error subcode 2 (Bad Peer AS, §6.2), then Idle and retry. The Cisco summary shows Idle or Active and never Established. Fixed the run-on sentence. | Fetched RFC 4271: §6.2 sets subcode Bad Peer AS for an unacceptable peer AS, and §4.5 / the IANA table lists Bad Peer AS = 2. | EW-T018 session-fault matrix separates the TCP-failure (Active) row from the wrong-AS (NOTIFICATION) row. |
| 15 | NW14 completeness. The Q-over-P case and the RPKI Invalid cases are correct, but the ROV table had no **Valid** row, so a player never saw what passing looks like. The Cisco order ended with an undefined "tie-breakers" and silently omitted AIGP. | Added the Valid case: the /24 from AS 64498. Labeled the wrong-origin Invalid. Marked the list abridged with AIGP omitted. Expanded step 10 to oldest eBGP path, lowest router ID, shortest cluster list, lowest neighbor address. | Compared with RFC 6811 §2: a covered route with matching origin and length ≤ maxLength is Valid, otherwise Invalid, and an uncovered route is NotFound. Checked the Cisco best-path document order. AS 64511 is inside RFC 5398's 64496–64511 range. | EW-T018 best-path walk covers each expanded tie-breaker step once. |
| 16 | NW15 ambiguity. The rule says each village is "translated through its own NAT pool" so that return traffic is unambiguous, but the table showed only one translation. The overlap the room exists to teach was never shown, and an implementer would have to invent BLUE's pool. | Gave RED pool `203.0.113.20` and BLUE pool `203.0.113.21`. Showed both villages' identical inside-local `10.1.1.10:51000` translating to different inside globals, with the VRF on each row. Named the outside local and global address, `192.0.2.50`. NW16 was checked in the same read: 239.1.1.1 and 239.129.1.1 both map to `01:00:5e:01:01:01`, and 2⁵ = 32 groups share each MAC. | `python3 -I` computed both multicast MACs. Grep confirmed `203.0.113.21` was unused, and `.20` is still used only by NAT. RFC 3022 terms checked: inside local, inside global, outside local, outside global. | EW-T019 NAT rows carry the VRF column. |
| 17 | NW17–NW18 fact check. GRE 24/1476/1436, ESP 58–73, IKEv2 500/4500, MPLS null labels and SR label 16001 are correct. VXLAN said the underlay "needs an MTU of at least 1,550 to carry 1,500-byte frames". The number is right, but it arrives there by counting the outer Ethernet header, which is not part of the IP MTU. It also calls the 1,500-byte inner IP packets "frames", which invites a wrong derivation. | Separated the two figures. The on-wire overhead is 50: 14 + 20 + 8 + 8. The underlay IP MTU is 1,550: the inner frame of 1,514 without FCS + 8 + 8 + 20, for 1,500-byte inner IP packets. Stated that the outer Ethernet header is outside the IP MTU. | `python3 -I`: ESP 20+4+4+16+{0..15}+1+1+12 = 58–73. VXLAN 1500+14+8+8+20 = 1550, overhead 50. Compared with RFC 7348 §4 and the Cisco VXLAN MTU guidance. | EW-T021 overlay deck uses the separated derivation. |
| 18 | NW19 fact check. The EUI-64 example gave `2001:db8:19::200:5eff:fe00:530a`. That compresses a single zero hextet, which RFC 5952 §4.2.2 forbids, and it does so in the room whose third table row teaches exactly that rule. | Corrected it to `2001:db8:19:0:200:5eff:fe00:530a`. The compressed form becomes a scored incorrect answer, which Colonel Colon rejects. NW20 and NW21 were checked and correct: link-local source not forwarded, ff02::1 not broadcast, solicited-node `ff02::1:ffcd:1234` and `33:33:ff:cd:12:34`, ICMPv6 133–136, DHCPv6 546/547. | `python3 -I` built the IID from MAC `00:00:5e:00:53:0a` with the U/L flip and `fffe`, giving `0200:5eff:fe00:530a`. The hextets are [2001, db8, 19, 0, 200, 5eff, fe00, 530a]: one zero, not compressible. The prefix form `2001:db8:19::/64` is still canonical. | EW-T022 RFC 5952 canonicalizer must reject single-hextet `::`. Some libraries, Python's `ipaddress` among them, accept that form as valid input, so the oracle needs its own canonical check. |
| 19 | CCNA crosswalk and accord interaction. CCNA 3.3 requires configuring OSPFv3, but on the DUAL Accord W22 rebuilt only with EIGRP for IPv6, so a DUAL player could finish without OSPFv3. NW22 also called EIGRPv6 a mere "exhibit" while that accord requires it for O22. | Added a CCNA 3.3 rule for both accords: every player forms one single-area OSPFv3 adjacency at W22 over link-local addresses with a configured router ID, and the accord decides only which IGP carries the backbone recalculation. EIGRPv6 is relabeled: engineer depth, required on the DUAL Accord, optional on Link-State. O22 proof and EW-T138 were updated to match. | Grepped OSPFv3 in both documents: the crosswalk (3.3), NW22, O22, EW-B1, EW-T024 and EW-T138 now agree. The EW-B1 table's "OSPFv3 at W22" for Link-State still holds as the backbone IGP. | EW-T024 deck includes the OSPFv3 adjacency case for a DUAL-Accord save. |
| 20 | Save and replay ambiguity. Return to the Observatory kept O01–O08 and retired O10–O24, so O09 was neither kept nor retired. The status of tickets completed after W09, and of companions recruited there, was unstated. | Engineering default: O09 is retired too, because the accord may be signed only on O09 proof fresh in the current segment. X4, X5, X6 and X7, whose rooms are W16–W24, are retired. X1, X2, X3 and X8, whose rooms are W03–W06, are kept. Companions stay recruited, because help is never withdrawn (C9). The plan's migration text and EW-T158 match. | Checked each ticket's home room against the segment boundary: X1 W04, X2 W03, X3 W03, X8 W06 (kept); X4 W18, X5 W16, X6 W17–W23, X7 W24 (retired). Grep shows no remaining "O10–O24". | EW-T158 and the migration matrix row "Return to the Observatory followed by a restore of a pre-return snapshot" assert the O09 and ticket split. |
| 21 | Accessibility (C14). EW-ACCESS covers addresses, tables, topologies and packets, but not the Atlas and walking map. The Atlas carries state by visual change alone: a drawn road, a lit settlement, a faded destination, a glowing sky. The signature animations, such as the SPF thread, count to infinity, the label train and the candle traceroute, had no motion-off equivalent. | Added a text Atlas: a navigable list by region with exits, closed gates and their objectives. Each Atlas state gets a text label and a non-color marker, and fast travel works from the list. Each named animated trace now requires a step table that teaches the same rule with motion off. EW-T066 includes the text list. | Re-read C14: color, animation, sound and hover can never be the only route, and quiet or low-detail modes still teach the rule. Grepped plan tasks naming the Atlas: EW-T049, 066, 101, 109, 199. EW-T092 already covers motion-off prediction for routes and neighbors. | EW-T226 and EW-A10 rehearse the Atlas text list with a screen reader. |
| 22 | Media and cast clarity. The 50-model roster held two Hectors (#19, #44), two sloths (#31, #48) and two stags (#28, #44), listed by short names that drop the owner's epithets. Players, captions and stable IDs could confuse them. The envelope figures were also rechecked against Spec002 IC-MEDIA: models 25→50, props 150→300, layers 36→72, illustrations 24→48, cues 8→16, effects 40→80, voice 60→120. Portraits are deliberately 75, not 50, as the spec explains. | Kept every owner name. Restored the full epithets in the roster: Hector the Helpful Heron, Hexadecimal Hector the Sixteen-Horned Stag, SIA the Frozen Sloth, Slaac the Self-Dressing Sloth. Added a look-alike rule: full epithets in text and IDs, with silhouette, palette and pose that differ at thumbnail size. | Searched the owner's pasted design in the transcript: all four names are the owner's. Grep shows the roster still has 50 entries, 1–50 in sequence. Spec002 figures were read from IC-MEDIA lines 215 and 232. | EW-T028 freezes the roster with the look-alike pairs. EW-T232 reviews their distinctness. |
| 23 | Forward contract ambiguity. F1 always "closed" the Postern lead with a verified path and return path, but EW-E4 is signed precisely when the path is *not* verified. F2 recorded "both address families", but EW-E1 and EW-E2 never verify IPv6. An implementer would have to fabricate evidence or guess. | F1 now closes the lead only on EW-E1–E3. On EW-E4 the lead stays open with the player's report attached, and the original line stays as history in every case. F2 records each family only as verified: IPv4 on E1–E3, IPv6 on E3 or an optional check, otherwise "not verified" and never inferred. EW-T147 tests F1 and F2 per verdict and family. | Compared with the EW-B2 verdict definitions at spec lines 672–676: E2 is IPv4 only, E3 adds IPv6, and E4 refuses certification. C10 forbids presenting unobserved results as observed. | EW-T236 reconciles F1 and F2 records for all four verdicts. |
| 24 | Direct-start ambiguity. The loan-station rule covered only "every optional ticket", but X1 and X2 are required for O04 and O03 and use Underworld and Iron City rooms. A Level 3 direct-start player without Level 1 or 2 could be blocked in Region I. That contradicts EW-A06 ("Loan stations teach each ticket") and the "no earlier purchase" direct start. | Extended loan stations to every ticket, required or optional. Named the direct-start case: X1, X2, and X6 for E3. Placed each earlier-realm ticket's loan station in its own wilderness room: X1 W04, X2 and X3 W03, X5 W16, X8 W06. X4, X6 and X7 are wholly in the wilderness and need none. | Compared with the X1–X8 table: only X1, X2, X3, X5 and X8 touch earlier realms. Checked EW-A06 and EW-T151 ("each ticket") and the direct-start paragraph, which states no earlier purchase. | EW-T151 exercises a direct-start save with no Level 1 or 2 entitlement through O03 and O04. |
| 25 | Spec–plan consistency. The structure checks pass: EW-T001–250 contiguous, gate headings 30/25/25/20/65/50/22/13 = 250, 188/168 × 247 = 276.4 → 277. One gap found: the spec says it "defines the gameplay boundary that commerce consumes", but only plan EW-T078 states it (W01–W03 free, W04–W24 scenic). | Wrote the boundary into the spec as an engineering default following Spec005. Without Level 3: W01–W03 are free with O01–O03, including X2 by loan station, and no binding choice. W04–W24 are a byte-preserving scenic tour. Loss of Level 1 or 2 keeps Level 3 playable. The commerce feature moves the line only with owner approval. | `python3 -I` verified ID contiguity, gate ranges and cap arithmetic. Read Spec005 L2-02 (scenic tour byte-identical), L2-08 (free C01–C03, no binding choices) and L2-13 (lost lower level keeps the higher one). EW-B1, the first binding choice, is at W09, outside the free rooms. | EW-T078 and EW-A08 test the free-to-scenic boundary with a guest and a Level 3 direct start. |
| 26 | NW01–NW04 fact check and an X1 contradiction. NW01 (TTL 64→63, TTL-1 discard), NW02 (VLSM sizes 126/62/30/14 and remainder .244/30 + .248/29), NW03 (HSRP 3/10 s, `0000.0c07.ac1e`, VRRP `0000.5e00.011e`) and the NW04 giaddr pool choice are correct. But O04 demanded repairs "in order", while EW-T107 allowed "any valid order". C9 requires equivalent valid solutions, and the faults are independent. | O04 now allows repairs in any order. Each fault is proven at its own layer, and proofs become observable bottom-up. NW04's narrative is labeled the observation sequence, with an example of configuring the helper first. EW-T107 tests top-down and mixed orders. | Checked the C9 text ("Permit equivalent valid solutions"). Each repair's precondition is independent: the fiber, the trunk allowed list and the `ip helper-address` are separate settings. Observation dependencies are natural, because DHCP needs L2 and L2 needs carrier. | EW-T011 deck lists the expected state after each permutation of the three repairs (6 orders). |
| 27 | NW02 grading gap. The table accepts a /30 or /31 bridge link, but the remainder was given only for the /30 case. A player who correctly chose /31 would be graded against the wrong free-space answer. | Added the /31 remainder: `10.20.0.242/31`, `10.20.0.244/30`, `10.20.0.248/29`. Both remainders are graded. | `python3 -I ipaddress.address_exclude` over `10.20.0.0/24` minus the four family blocks and each link choice reproduces both remainders exactly. | EW-T009 deck includes both remainders as equivalent answers. |
| 28 | Plan design gap in the 12-step forwarding contract. NW15 teaches PBR (Polly), but the pipeline had no PBR step. NAT existed only at step 11 (egress), so the shared library's replies, which arrive on the outside interface addressed to `203.0.113.20` or `.21`, would be looked up untranslated and fail. The order was also not attributed to a profile. | Attributed the order to the declared Cisco profile. Step 6 now translates outside-to-inside destinations before lookup. Step 7 applies PBR, otherwise the FIB longest match. Step 11 is inside-to-outside NAT, then the egress ACL. | Compared with Cisco's documented NAT order of operations: inside-to-outside is routing → NAT → output ACL; outside-to-inside is NAT → routing. The step count stays 12. The NW15 RED and BLUE reply paths (pass 16) now resolve. | EW-T019 deck and the G1 pipeline tests include an outside-to-inside reply and a PBR case. |
| 29 | C15 traceability. All C1–C15 are mapped in both constitution tables (six rows cover all 15). Passes 08–26, however, introduced seven engineering defaults that sat only at their point of use. EW-T002 asks the owner to confirm "the engineering defaults" but had no list to confirm against. | Added a "Defaults added during refinement" bullet to the Clarifications defaults: O09 and X4–X7 retired on Return, loan stations for every ticket, the free and scenic line, look-alike epithets, X1 any-order repairs, OSPFv3 on both accords, and the rebalanced budgets. Each links to its section. EW-T002 names the list. | Checked the anchors `#critical-choices-and-replay` and `#cross-realm-quests` against the `###` headings at spec lines 594 and 668. Re-read the post-design table: C1/3/7/8, C4/9/10, C5/11, C6/12, C2/13, C14/15 = 15 principles. | Later passes that add a default must append it to this list. EW-T002 records the owner's disposition of each item. |
| 30 | X ticket fact check. X3, X6, X7 and X8 are correct: the PPPoE MTU is 1,500 − 8 = 1,492, IPv6CP negotiates only the interface ID, and a failed LCP leaves the NCPs closed. X4 said "correcting the mapping and the VRF association both succeed" for a VLAN 50 → VNI 10050/10051 mismatch. A VRF association cannot repair an L2 VNI mismatch, so this taught an invalid fix as an equivalent solution, against C9. | X4's remedy is now aligning the VNI at either end so that both agree. The VRF fix is explicitly not a remedy for this case. Added an optional variant with the L2 VNI matched but the L3 VNI association missing: bridged traffic passes, routed traffic fails, and the VRF association is the fix. EW-T134 tests both. | Compared with RFC 7348 §5 (a VTEP forwards only within the VNI it maps) and RFC 7432/9135 (symmetric IRB uses an L3 VNI per tenant VRF). Bridged and routed outcomes were separated per variant. | EW-T026 crossover pairs list the VRF fix as a negative control for the VNI mismatch. |
| 31 | Missing acceptance coverage. No EW-A criterion covered the walk graph, the four region gates or Atlas fast travel. EW-T065, EW-T066 and EW-T101 had no acceptance to close against. The gate behavior fixed in pass 07 was therefore untested at G6. | Extended EW-A01: all 29 edges and the door traverse both ways; each gate (O04, O08, O17, O18 with O23) stays closed until its objective and names that objective; fast travel reaches only discovered rooms and grants no evidence. The index row is renamed "Entry, walk graph and gates", and EW-T101 is added (065 and 066 were already in 056–066). | Grepped the acceptance table for gate, walk, edge and fast travel: no hit before this pass except "No optional item gates O24". Confirmed EW-T065 and EW-T066 fall inside 056–066. | EW-T222 and EW-T246 exercise the extended EW-A01. |
| 32 | Stories lagged behind the refined contract. US1 had the *Seal* removing the Ethernet envelope, but NW01 assigns that to Gary, the router, and gives the Seal only next-hop resolution. That blurs the L2/L3 boundary the owner asked to make clear. US6 said "the fiber fixes only the first of three faults", which assumed the sequence pass 26 removed. | US1: Gary strips the envelope, and the Seal resolves the next hop on the far link (`203.0.113.2`). US6: no single repair restores service, all three are repaired in any order, and each layer has its own observer. | Compared with the NW01 text (Gary removes the header and FCS, the Seal resolves `203.0.113.2`) and NW04 / O04 after pass 26. US2–US5 and US7–US9 were re-read against NW05, NW09–NW14, NW19–NW21, EW-B2 and GUIDE and are consistent. | EW-T230 beginner observation asks who removed the envelope. |
| 33 | Companions and side quests against the owner's cast. The side quest "The Unequal Eels (ECMP hashing)" contradicts itself, because ECMP means *equal*-cost paths. It also renames the owner's "The Identical Eels — ECMP" from the W05 cast. A player could leave believing ECMP covers unequal costs. The companions table was re-read and is consistent: Downula joins at W07 in the owner's RIP region, Echo at W05, the Phoenix at W13/O14, Nadia at O21. | Renamed the quest "The Identical Eels' Shuffle (ECMP per-flow hashing)", restoring the owner's name. Added the note that unequal-cost sharing belongs to EIGRP variance at W11 (NW11). | Searched the owner's pasted design in the transcript: "The Identical Eels — ECMP" under the Hall cast. Grep shows no other "Unequal Eels". The NW05 and NW11 variance text agrees. | EW-T153 side-quest review checks each quest title against its lesson. |
| 34 | C8 conflict in replay. Return to the Observatory "retires … accord-specific items", but C8 forbids removing a required unique item, and the inventory defines no item as accord-specific. Both W10 and W11 lessons are required on either accord, so the Amulet and the Twin Compass are earned on both. An implementer would invent a category and then delete items. | Removed "accord-specific items" from the Return rule. Added an inventory rule: Return and Replay keep every earned item (C8), because items confer no proof and retired objectives must be re-proved anyway. The 30-item count was rechecked. | Re-read C8: "MUST NOT … remove a required unique item". Grep shows no remaining "accord-specific". Counted the inventory list: 30 entries plus 3 ticket rewards. | EW-T156 and EW-T158 assert item retention across both replay operations. |
| 35 | Forward-contract item ambiguity. The inventory tagged the Quartermaster's Invitation "X7", an optional ticket, but F4 offers it to a later episode as the Layer 4 handoff item. Most players would never receive it, and Spec004/Great Crossing designers could not rely on it. | The Invitation is now granted when any EW-B2 verdict is signed, EW-E4 included, and never by X7 alone. X7 contributes only its F3 `layer4-question` lead. F4 states the grant and that a pre-O24 save simply lacks the item without blocking anything. | Compared with F3 (X7 makes a lead) and F4 (Invitation, never blocking). EW-E4 qualifies because the hearing closes on every verdict. EW-A14 ("a build without Layer 4 completes every outcome") is unaffected. | EW-T147 grants the Invitation once per run at O24. EW-T236 checks it is present for all four verdicts. |
| 36 | Performance gap. EW-PERF copied Spec002's budgets (shell, first room, FPS, triangles, textures), but those were designed for 12 rooms entered once. Twenty-four rooms with Atlas fast travel across regions make uncached room loads routine, and no budget bounded them. | Added a room-transition default: at most 8 MiB of incremental assets per room, interactive within 5 s on the recorded 20 Mb/s / 50 ms profile, a labeled progress state and a text-scene fallback. Prefetch counts against neither the shell nor the first room. Appended it to the refinement-defaults list (pass 29 rule). EW-T227 measures the worst transition. | `python3 -I`: 8 MiB = 67.1 Mb, which takes 3.36 s at 20 Mb/s. Adding about 0.2 s for four 50 ms round trips leaves about 1.4 s for parse and setup within 5 s. The defaults list now has eight items. | EW-T093 G3 benchmark records the W05 and W21 transition sizes to confirm 8 MiB is achievable before scale-up. |
| 37 | Engineer view coverage (CCNA 2.4 "show commands … ping, traceroute"). The card list left out the displays for several scored proofs: the Seal's ARP cache, the NW04 interface and DHCP-binding proofs, VRRP, RIP, DR/BDR, the BGP session state of the pass-14 diagnosis, ACL hit counts, OSPFv3 (CCNA 3.3) and ping. | Expanded the list. Each command is tagged with the NW rule it proves. Added `show ip arp`, `show ip interface brief`, `show ip dhcp binding`, `show vrrp brief`, `show ip rip database`, `show ip ospf interface`, `show ip bgp summary`, `show ip access-lists`, `show ospfv3 neighbor` and `ping`. Layer 2 proofs reuse the Spec002 cards. | Mapped each NW01–NW24 proof column to at least one card. NW17, NW19, NW20 and NW23 are arithmetic or address exhibits that need no CLI card. Every command name is valid IOS XE syntax in the declared profile. | EW-T231 reviewer checks each card's rows against its fixture snapshot. |
| 38 | Implementer ambiguity in G1. EW-T034 did not separate valid IPv6 text from canonical text. After pass 18, an implementer might reject `2001:db8:19::200:5eff:fe00:530a` as malformed input, but RFC 4291 permits `::` for one or more zero groups. Only RFC 5952 output forbids it. A parser that rejected it would mis-grade equivalent typed answers. | EW-T034 now states it: parsing per RFC 4291 §2.2 accepts single-zero `::` as valid input, grading marks it non-canonical per RFC 5952 §4.2.2, and double `::` is invalid input. NW19 says the compressed form is rejected as a canonical answer but parses to the same address. | Fetched RFC 5952: §4.2.2 says "'::' MUST NOT be used to shorten just one 16-bit 0 field." Fetched RFC 4291: §2.2 says "'::' indicates one or more groups of 16 bits of zeros." | EW-T022 oracle carries a valid-but-non-canonical class distinct from invalid. |
| 39 | Implementer ambiguity. The spec required 36 hidden discoveries but gave no allocation, record shape or freeze point. EW-T154 "Place the 36 hidden discoveries" had nothing to check against, and discoveries could cluster in a few rooms or carry no source, against C10. | Engineering default: one discovery per room (24) plus two more in each of Regions I–VI (12) = 36. Each records room, trigger, the fact revealed, a cited source and its compendium entry. The list is frozen at G0 by EW-T028, which is renamed to include it, and the item is added to the refinement-defaults list. | `python3 -I`: 24 + 6 × 2 = 36. Region VII is the single room W24, which keeps its per-room discovery. | EW-T154 checks the placement against the frozen list. EW-T231 checks each fact's source. |
| 40 | Missing warning text. The spec has example warnings for the accord and a verdict, but none for the two replay points, which retire the most progress. GUIDE-04 must reproduce "both replay points", and name consistency (plan, Player library) needs a canonical wording. | Added both warnings in the house pattern: action, what retires (as labeled history), restart room, what is kept, and default focus **Back to preparation**. The text reflects passes 20 and 34: Return retires O09–O24 and X4–X7 and keeps O01–O08, X1–X3, X8, items and companions. Replay retires the whole run and keeps items and companions. | Compared with the warning rules: an untimed separate screen, naming what closes, the lasting change and the cost. Compared with the C8 item rule and the replay-points text after passes 20 and 34. | EW-T206 compares the guide text with these warnings word for word. |
| 41 | Owner direction: the ARP Seal returns and the L2/L3 connection must be clear. The owner-direction item promises "the Seal's arc from W01 to W24", but after W21 the spec never mentions her. The owner's puzzle title "The Retirement of the ARP Seal" could be read as removing her from IPv4 work at W24. | Added "The ARP Seal's arc" to the story. Six beats, W01, W03/X2, W04/X1, W05, W21 and W24, each tied to the next-hop-not-destination rule. W21's "retirement" is defined as being only from the Dominion. At W24 she resolves the IPv4 next hop beside Nadia's IPv6 resolution. | Each beat matches existing scored content: NW01 (`203.0.113.2`, beach chair), NW03 gratuitous ARP, NW04 trunk and DAI, NW05 Annie's rewrite, NW21 and Compare Neighbours, and NW24 dual-family delivery. No new scored rule is added. | EW-T086 and EW-T146 author the W21 and W24 Seal beats. EW-T230 asks the beginner the transfer question about the MAC changing while the IP does not. |
| 42 | CCNA v2.0 crosswalk consistency. The core-objective list still said 2.1a/d and 4.7b/d after pass 05 widened the table to 2.1a/b/d and 4.7a/b. CCNA 4.6 names "standard, extended, numbered, and named" ACLs, but NW15 taught only standard against extended. | Synced the list: 2.1a, b and d with subinterfaces; 4.7a, b and d with DHCP snooping. Spelled out the 4.6 forms. Extended NW15 ACLs with the numbered ranges (labeled Cisco profile), equal matching for named lists, editing by sequence number, and the standard-near-destination, extended-near-source placement rule. | Re-read the extracted v2.0 text: 4.6 is "Configure IPv4 access control lists (standard, extended, numbered, and named ACLs)". Ranges checked: 1–99 and 1300–1999 standard, 100–199 and 2000–2699 extended. The core list now matches the crosswalk table row for row. | EW-T005 freezes both the list and the table, and EW-T019 adds a named-ACL resequence case. |
| 43 | Link and source integrity. All relative links and `#anchors` in both documents resolve, checked by a `python3 -I` heading-slug script across spec, plan and the Spec002 targets. An HTTP check of the external sources found 4 reachable (200) and 8 refused (403): seven Cisco pages and ISO/IEC 10589. Several Cisco links are IOS XE 16 books, older than any pinned release would be. Nothing recorded that these vendor claims were unread at planning. | Added "Source retrieval status at planning" to the plan's independent-oracle section, stating what was and was not retrievable. EW-T005 now browser-retrieves each refused page and records title, release, section, date and archive, or replaces it with the pinned IOS XE release's equivalent before deck approval. | The script found zero missing files and zero missing anchors. `curl -L` status codes were recorded per URL. RFC claims were verified separately in passes 09–18 from fetched RFC texts. | EW-T005 and EW-T007 close the eight vendor and ISO citations. |
| 44 | Owner-requirement completeness. Design assumptions said "the owner has set four requirements" and listed only rooms, IPv6 region, protocol rooms and the Seal. The X1 L1/L2/L3 quest, the L2/L3 integrations, the L3/L4 set-up, IPv4 and IPv6 coverage, the Blend canon, Count Downula and the $9.99 target were all owner decisions too. An implementer reading only this section could treat them as overridable defaults. G4 room coverage was also checked: every room W01–W24 has a finishing task (EW-T102–146). | Replaced the "four requirements" sentence with the full owner list, marked "owner requirements, not defaults" and never to be weakened. Linked to the owner-direction clarifications. | Compared with the owner-direction bullets at spec lines 38–47 and the intake answers in the summary. The anchor `#session-2026-12-16--owner-direction` matches the heading slug (pass 43 script rule). | EW-T002 keeps owner requirements separate from the defaults list. |
| 45 | NW24 fact gap. The traceroute rule explained per-hop Time Exceeded but not how a trace *ends*, so an implementer could not grade the final line. The most natural Layer 3/Layer 4 signpost, port unreachable, went unused. | Added the trace ending: UDP probes draw Port Unreachable (ICMP 3/3, ICMPv6 1/4), and ICMP probes draw an Echo Reply. Framed Port Unreachable as Layer 3 carrying a Layer 4 verdict, noted by the Quartermaster as an F3 lead without credit. | Fetched RFC 792: Destination Unreachable type 3, code 3 = port unreachable. Fetched RFC 4443 §3.1: type 1, code 4 = port unreachable. Time Exceeded types 11 and 3 were re-confirmed. | EW-T025 deck covers both probe styles in both families. |
| 46 | Verdict correctness (C9, C10). EW-E1 let the player certify delivery "over a tracked static path" without dealing with the final incident's leak. A static `198.51.100.0/24` loses to the leaked `198.51.100.0/25` by longest prefix match, whatever its AD of 1. The E1 path would therefore still send the letter into the leak, and E1 could be signed on a route that cannot deliver, teaching the exact AD-versus-prefix error NW05 marks incorrect. | E1 now requires the leak filtered, or a static route at least as specific as the leak (for example the `/32` host route), with delivery proved by observation. The reason is stated in the verdict, linking back to NW05. | `python3 -I ipaddress`: `198.51.100.7` lies in the /24, the /25 and the /32. Longest match picks the /25 over the static /24 and the /32 over both. Compared with pass 06's leak definition (bogus /25 from AS 64510). | EW-T027 verdict deck makes "static /24 only, leak unfiltered" an unsignable E1 case. |
| 47 | Oracle completeness for NW05. The candidates named next hops `.6`, `.10`, `.14` and `.26`, but only `203.0.113.4/30` was given as connected. An implementer building the EW-T012 fixture had to invent R5's interfaces, and the recursion and adjacency views (EW-T039) depend on them. | Declared R5's four connected /30s and its own addresses: `.4/30` (.5), `.8/30` (.9), `.12/30` (.13), `.24/30` (.25). Each next hop is the far end of one. | `python3 -I ipaddress`: each next hop is a usable host of its /30, and the R5 side is the other usable host. Grep confirmed `.5`, `.9`, `.13` and `.25` were not used elsewhere in the spec. | EW-T012 fixture carries the connected table, and EW-T039 resolves each next hop through it. |
| 48 | Implementer ambiguity (Astra GPT6.3). The handoff said how to derive `tasks.md` but not what to do when the spec, plan, defaults and log disagree. After 47 passes the log holds superseded reasoning, for example pass 09's unpinned RFC sections, later pinned in pass 13. The spec now separates owner requirements from engineering defaults. | Added a precedence rule to the handoff: constitution, then spec owner requirements, then the rest of the spec, then the plan. Defaults bind only until the owner's EW-T002 ruling. The review log is history and never overrides document text. G0 conflicts go to the owner rather than being resolved silently. | Checked the rule against C15 (traceability) and the owner direction that planning grants no implementation authority. Pass 44's owner-requirements list and pass 29's defaults list are the referenced sections. | EW-T001 records the precedence rule in the handoff state. |
| 49 | Full spec–plan ID sweep and log traceability. A `python3 -I` sweep found 24 NW definitions, 24 O rows and 24 W rows, all X/EW-A/EW-T/EW-E/F references in range, US1–US9, and EW-A01–A14 all present in the index. Spot-checking the log's "Still to verify" column found three bad references: pass 03 named no task, pass 21 cited EW-T206 (guide accessibility) for the Atlas screen-reader check, and pass 31 cited EW-T220 (migrations) for gate journeys. | Corrected them to EW-T012, EW-T226 and EW-T222/246. Extended EW-T226, the manual accessible traversal, to cover the pass-21 Atlas text list and motion-off step tables, so those requirements have a named verifying task. | The sweep reported no out-of-range IDs. Each corrected task's "Close when" text was read to confirm it covers the check. | None beyond the final consistency check in pass 50. |
| 50 | Final consistency check across both documents. | Status lines now record the refined state: the spec links to this log and says defaults await EW-T002, and the plan's design edition is dated with the refinement. No other text changed in this pass. | `python3 -I` checks. Tasks: EW-T001–250 contiguous, gate counts 30/25/25/20/65/50/22/13. Log: 01–49 contiguous before this row. Walk graph: 29 unique edges over 24 rooms. Region minutes sum to 180–300. Counts: 30 items, 50 roster models, 16 side quests, NW01–NW24, O01–O24, W01–W24, US1–US9, EW-A01–A14 all indexed, every X/F/EW-E/EW-T reference in range. Zero TODO/TBD. Zero broken relative links or anchors. The W01 IPv4 headers still checksum to 0. `git status` shows only `specs/007-network-endless-wilderness/{spec,plan}.md` as new work. | Owner rulings at EW-T002, and G0 verification of the eight vendor/ISO citations (pass 43). |

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
