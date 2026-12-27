# Wilderness room production · edition 1

T099 · December 20, 2026 · EW-A09 with EW-ACCESS, EW-PERF and EW-A10.
Apply this sheet to further rooms only after [T100](../tasks.md) passes.
Compare IPv4 fieldwork with W05 and the Dominion with W21. Keep both
[matched views](../../../docs/evidence/spec007/T097/verification.md) alongside
the [shared frame](../../../docs/evidence/spec006/post-launch/frame/visual-review.md).

## Start a room sheet

Copy these rows into the batch evidence. Take the IDs and art brief from
the [roster](../../../content/spec007/production.json), the proof from the
[objective table](../spec.md#story-progression-and-consequences) and the
model version and cases from the [deck contract](README.md).

| Record | Supply for this room |
| --- | --- |
| Visit | Qualified room, region, objective, NW version and deck hash, origin or accord branch, exits and gate reasons. |
| Encounter | Lead, problem, focal prop, opening caption, predicted change, observable result, correction and retry. Name optional work separately. |
| Stage | Camera, plate dimensions, light settings, entry and stop coordinates, source and export hashes, matching views and any differences. |
| Each station | ID, prop and contact, button label, walk pair, Look rows, Talk speaker, Use action, observed event, still pose and caption. |
| Review | Candidate digest, asset IDs, commands, measurements, reviewer, date, method, failures, repairs and repeat results. Mark untested checks explicitly. |

## Frame the encounter

Give the lead a clear silhouette. Reveal specialists at their stations.
Follow the roster’s four swatches and music direction per region. Check
that the composition still identifies the place in grayscale and silence.

| Region | Sightline and sound |
| --- | --- |
| I · W01–04 · Borderlands | Frame a diagonal road with warm stone and iron. Keep the NQ strip legible inside changing envelopes. Pair a stamping beat with woodwind. |
| II · W05–08 · Cartographer’s Kingdom | Arc vellum and brass around a pivot. Let one latch move at a time against plucked paper and bassoon. |
| III · W09–12 · Forest | Trace a silver web through green-gold canopy, pass and carved desert temple. Thin the harp figure as branches fall. |
| IV · W13–16 · Sovereign Realms | Open opposing banners onto queues and a branching orchestra. Carry market calls into drums and flute. |
| V · W17–18 · Hidden Highways | Follow lantern-lit rails into a tunnel past nested luggage. Time the punch and release to the Victorian rail pulse. |
| VI · W19–23 · Hexadecimal Dominion | Hang opal towers and translucent jellyfish around an open shaft under the aurora. Pair each rune with its plain digit. Use the separate glass harmonics suite. |
| VII · W24 · Edge of the World | Separate outgoing buoy, reply light and filing desk against a dusk horizon. Give Responsible Closure a complete cadence and scene. Mark the ship as future content. |

### Camera and light

Use the registered orthographic camera. Both masters span 20 m at 60 px/m.
Measure projected origins from top left. Blender uses +Y upstage and +Z up.
The GLB uses +Y up and +Z toward the viewer. These are starting rigs.
Record a changed composition and verify it against both desktop views.

| Survey and runtime | Master and downward angle | Native light | Three.js traveller lights · colour and intensity |
| --- | --- | --- | --- |
| [W05_camera](../../../assets-src/spec007/rooms/W05/survey.json) · [Hall](../../../src/presentation/wilderness/hall-scene.ts) | 1200 × 552 · 23.58° | [Four softboxes and amber lamps](../../../assets-src/spec007/rooms/W05/hall.py) over walnut and parchment | Key `#ffdfb8` 2.32, rim `#9dfcf4` 1.36, ambient `#fff1db` 1.42 |
| [W21_camera](../../../assets-src/spec007/rooms/W21/survey.json) · [Lanterns](../../../src/presentation/wilderness/lantern-scene.ts) | 1200 × 500 · 21° | [Four softboxes and local glow](../../../assets-src/spec007/rooms/W21/lagoon.py) with dark water behind Nadia | Key `#ffe1c2` 2.38, rim `#93fff6` 1.42, ambient `#e6eeff` 1.52 |

For art host aspect ratio `r = width / height` and master height `H` in
pixels, centre the view with half-width `max(10, r × H / 120)` metres and
half-height `half-width / r`. Extend the edges to fit the whole plate.
Reproject labels and hits on resize. Both renderers cap pixel ratio at 1.5.
Bake vertex light and occlusion for scenery. Keep shader and bake colours
in sync. Check the live figures against the plate at entry and every stop,
including feet, shadows and clearance around faces. Use separate credited
[scale models](../../../docs/evidence/spec007/review/representatives.md#continuity-references)
for the apprentice (1.775 m), Photon (0.642 m) and returning Seal (2.388 m).

### Controls and targets

Keep the centred title, lift posts, caption above the illustrated rail,
brass selection, underline, focus and shortcuts. Keep Walk, Look, Talk,
Use (W/L/T/U), Inventory, Notebook, Compendium (I/N/C), Party, Scene
and Evidence in [their ten positions](../../../docs/evidence/spec006/post-launch/frame/views/geometry.json).
At ordinary text size the rail is 74 CSS px high. Including the caption,
the W05/W21 stages measure 585/574 px at 1280 × 720 and 765/765 px at
1440 × 900. Allow the W21 title to wrap. Keep instruments inside the room.

Bind each place to one native button and focus stop. Show verb and target
on selection, without hover. Project the physical hits onto the same action.
Test their centres, keyboard activation, touch and Escape back to the opener.
Use 44 × 44 CSS px as the target baseline. Pair `walk_` and `photon_` marks
at entry and every stop. The [Hall](../../../docs/evidence/spec007/T087/verification.md)
uses five lower labels and corresponding plaques. The
[dock](../../../docs/evidence/spec007/T088/verification.md) maps 18 hits to
seven labels. Reserve room for progress, warning and Retry. At 1280 × 720
the [Hall fallback](../../../docs/evidence/spec007/T094/views/W05-fallback.png)
still covers Fibber’s eyes. Keep this polish finding open and check faces
as well as actions on the next fallback pass.

## Build a station

1. **Walk** brings the pair to the prop. **Look** shows a labeled sample
   or the current reading. **Talk** offers the speaker’s method and limit
   with transcript, skip and replay. **Use** names the core task or optional
   exercise. Keep practice separate from proof. Preserve the Scene list.
2. Ask for a prediction before stepping. Show the actual result even after
   a wrong answer. Put the explanation and retry beside it, keep previous
   evidence labeled by attempt and mark stale readings. Test equivalent
   answers. Reject unsupported authored data without penalizing the player.
   Visits, hints, mode changes and trace replays cannot award proof.
3. Use distinct shapes **and words** for source, installed state and observed
   reply. Keep cache and local send separate. Check both
   [wrong-answer paths](../../../docs/evidence/spec007/T096/verification.md)
   when reusing the design.

| Station pattern | What the player can verify |
| --- | --- |
| [W05](../../../docs/evidence/spec007/T083/verification.md) · flag, square seat, hooked arrow | Use Longshot’s desk. Ribbit’s RIB compares sources by administrative distance for the same prefix. Fibber’s FIB uses the longest installed match. Annie’s rack rewrites the envelope. The return press stays empty after a send without a reply. |
| [W21](../../../docs/evidence/spec007/T084/verification.md) · pennant, faceted socket, open shell | Inspect six lanterns and use the friendship dock. The Seal asks for the on-link IPv4 next hop by ARP. Nadia uses IPv6 NDP. Sharing a multicast group does not establish ownership. A local answer leaves distant delivery unverified. |

### Text and step tables

Use [Sound and reading → Text scene](../../../src/ui/wilderness/room-text.ts).
Move the same buttons into **Station / What to check** rows with scoped
headers, attached descriptions, live objective and **Here** after Walk.
Preserve draft, cursor and focus on return to Picture scene. Stack rows on
narrow screens, allow vertical scrolling and provide **Read full caption**.

Drive pictures, stills, command cards and tables from one ordered trace.
Name observer, realm, room, layer, family, VRF where relevant, attempt,
configuration, virtual time and units. Show ordered route rows with
exclusions, adjacency lists with costs, packet headers in wire order and
step rows with action, result and reason. Keep pause, step, skip and replay
available for traces and captions. Use [selectable addresses](../../../src/ui/wilderness/address-groups.ts)
with four octets or eight spoken hextet groups, separate prefix length and
field-specific **Expand ::**. Pair every rune with text.

## Deliver and check the room

- **Sources.** Save and reopen the editable [Blender scene](../../../assets-src/spec007/rooms/W05/README.md)
  in a fresh offline process. Retain collections by ID, camera, pivots and
  anchors. Exclude neutral stand-ins from the optimized GLB. Compare the
  Cycles plate, exported survey, actual in-play placements, packet close-up
  and guide views. Record each ID, author, rights, dependencies, source and
  export digests, runtime use, credit and retrieval check. Count distinct
  placed assets once, including G3. Credit returns separately.
- **Layers and motion.** Register three original generated layers per room
  (distance, middle, near) and portraits with [OpenAI jobs](../../../assets-src/spec007/images/reference.json),
  prompts, references, terms, originals and derivatives. Check alignment
  and visibility by isolating each layer. Retain the native backdrop on
  failure. Bind [editable actions](../../../assets-src/spec007/characters/reference.json)
  to observed events. Compare real-time models, rendered sprites and
  reduced-motion poses against the same row and verbs.
- **Sound.** Keep [scripts, takes, MIDI, stems, masters and exports](../../../assets-src/spec007/audio/reference.json)
  with production method and voice rights. Offer user-initiated playback, independent
  music, ambience, effects and voice levels, exact captions and retry.
  Audition loops, cues and pronunciation alone and in the mix. Reconcile all
  [media minima](../spec.md#presentation-source-assets-and-access) at T214.
- **Access and failures.** Use muted disposable tests. Compare both desktop
  sizes, 390 and 320 CSS px, 200% text, keyboard, touch, quiet, grayscale,
  reduced motion and [text-only play](../../../docs/evidence/spec007/T092/verification.md).
  Check Chromium, Firefox and real Mac Safari. [Interrupt models, layers,
  portraits, speech and WebGL](../../../docs/evidence/spec007/T094/verification.md)
  during a draft and a step. Keep controls, evidence, caption and focus,
  restore the same stop on Retry and release retired resources on every exit.
- **Performance.** At 20 Mb/s and 50 ms retain the [T098 limits](../../../docs/evidence/spec007/T098/verification.md).
  Allow ≤5 MiB compressed shell, ≤15 MiB first room including shell and
  ≤8 MiB compressed per increment. Measure interaction within 12 s cold
  and 5 s for uncached Walk and Atlas. Require ≥30 FPS in ordinary play,
  ≤500,000 visible triangles and ≤128 MiB estimated texture residency.
  Charge code, models, layers, all portraits and optional audio. Report
  prefetch separately. W21 used 6,148,895 incremental bytes with selective
  gzip including binaries. Compressing only JS and CSS projects 8,443,143
  bytes, **54,535 over**. Verify cache and encoding or reduce transfer and
  retest. Keep the media commitments.
- **Review.** Record hardware, renderer, browser, network, bytes, sustained
  frame times and repeated disposal on the integrated build at T227.
  [Short guest walks](../../../docs/evidence/spec007/T093/verification.md)
  measured distinct canvas frames on Chromium Metal and only draw ticks
  on Firefox. SwiftShader missed 30 FPS. Verify real GPU delivery and weak
  renderer fallback separately. Record actual viewing, listening, reader
  speech and learner observations separately from automation. The
  [owner’s pass](../../../docs/evidence/spec007/owner-review-2026-12-20.md)
  covers the presented pair only. The [positive first impression](../../../docs/implementation/spec007/loops/112-T096.md#owner-follow-up--december-20)
  leaves learner understanding unmeasured (T230). Repeat affected checks
  on changed candidates.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
