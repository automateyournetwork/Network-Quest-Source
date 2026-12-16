# Feature specification · The Underworld, from lift to launch

**Feature branch** `004-polish-underworld` · **Created** 2026-12-12 · **Status** Owner-requested increment, pending candidate review

The owner relayed [Matt H’s](https://x.com/MattHProgrammer) praise for the branching adventure and criticism of the web-like interface and model detail. The December 12 direction covers 25 improvement loops including the arcade site, followed by five loops for a soft paid web launch. Players should recognize a place they can explore from the first glance and know what they can do for free before making a purchase.

[Constitution](../../.specify/memory/constitution.md) · [Episode](../../SPEC.md) · [Delivery](../../PLAN.md) · [Library](../001a-player-guides/spec.md) · [Commercial editions](../003-layer-one-monetization/spec.md). Feature 004 is a work number for Layer 1. The Great Crossing remains the future Transport realm in C8. This work neither implements that realm nor replaces any of its commitments.

## User Scenarios & Testing

### US1 · Enter an adventure, P1

The first minute sets expectations. A visitor opens the title, starts a guest adventure, examines both lamps, talks to Photon and opens the notebook without leaving the room frame.

1. At the title, the world, episode, primary action and access terms are identifiable before sign-in. The same menu still provides settings, credits and the free library.
2. In a room the selected verb and target read together. A conversation presents the speaker and their words together. Named scene controls, skip, replay, Escape, focus return and ordinary keyboard exploration work without pointing at art.
3. A visitor sees the same room, characters and puzzle equipment as on ordinary arrival. Walk works on the floor and through exits. Show the other commands as locked and distinguish a missing purchase from an unmet story requirement. Return to the story anchor without changing progress. Quiet, enlarged, reduced-motion and text play retain all essential actions.

### US2 · Inspect believable machines, P1

A player should see why the lift belongs in this cavern. Compare a matching view of the arrival, the apprentice, the lit power housing, the separate link indicator and the workshop with the prior edition.

1. The working platform has depth, joined parts and supports. Equipment and the apprentice show readable modeled detail at play size. Lamps have distinct housings and states.
2. Faces, edges and contact with the floor remain readable as the apprentice moves. Selecting the same object produces the same observation at both detail settings and in the scene list.
3. Failure to load a visual still permits the player to inspect the same evidence, recover the scene and resume.

### US3 · Know what the guide covers, P1

A reader may arrive through a bookmark, a printed map or a downloaded FAQ without having seen the title.

1. The web guide identifies three playable rooms, nine scenic visits, the one-time price before applicable tax, what unlocks, and the purchasing account. A reader can distinguish a story prerequisite from an access boundary.
2. A returning player can find sign-in, saving, launch reset and purchase recovery instructions. A canceled, slow or interrupted checkout never instructs an unverified buyer to pay twice.
3. Room bookmarks, the spoiler index and the blank repair ticket remain useful. The library stays free. A base Steam player sees no checkout invitation or promise of cross-buy.

### US4 · Look beyond the Iron Threshold, P2

Curiosity should be rewarded without suggesting there is a secret door to open today.

1. A reader steps through the three-bridge Canopy example from the Iron City work in progress. Changes in carrier, forwarding and a verified reply are distinct, including in a plain reading.
2. Five short dispatches introduce Layers 3 through 7 by realm, question and learning theme. No dispatch sells, unlocks or schedules another episode. All six can be found from the game and library without touching progress.

### US5 · Visit the arcade, P1

A visitor follows the Network Quest card to its landing, inspects current visuals and the offer, opens a guide or preview, and follows Play to the same edition. The search entry, share image, social descriptions and accessible copy agree. A neighboring arcade game retains its position, art and link.

### US6 · Buy the web episode safely, P1

A buyer signs in, pays once and returns, even after losing the checkout tab. Another account remains free. A complete reversal removes the relevant access while preserving the saved adventure.

1. Before switching, rehearse a funded and reversed purchase on the protected host, restore it and identify the candidate, recovery point and old progress affected. Obtain the owner’s decision on that specific change.
2. At approved launch, keep accounts and preferences, retire only prelaunch Level 1 progress under M07 and keep the game, library, artwork, website offer and recovery jobs consistent.
3. A public visitor can see the commercial edition, sign in and reach the real offer. Distinguish a configured merchant, a live checkout and an observed fulfilled live order. No fabricated order or real-money test charge counts.

### Edge cases

Unavailable payment, blocked pop-ups, loss of a return, account changes, a stale prelaunch tab, failed verification, expired sign-in, unavailable graphics, long status text and narrow views have visible recovery paths. Preserve existing SAVE01–13, cancellation, retry, dispute and deletion behavior. A failed switch must never overwrite a later purchase, reversal, deletion or save.

## Requirements

### Functional requirements

| ID | Player or operator outcome | Check |
| --- | --- | --- |
| U01 | Title, room, travel, verbs, feedback and windows form a single adventure with a clear next action. | Q1 |
| U02 | Meaningful command labels, navigation order, captions, touch targets and keyboard alternatives survive restyling. | Q1, Q6 |
| U03 | The opening set, protagonist and instruments gain physical detail, controlled highlights and grounding. No new interaction or clue depends on a decoration. | Q2 |
| U04 | Free guides, map and FAQ explain access, story limits and the one-slot contract for the applicable edition. | Q3 |
| U05 | Every future realm is identified as a preview. The Canopy uses existing reviewed observations and the other five are prose only. | Q4 |
| U06 | Arcade card, landing, search, links, screenshots, social metadata and artwork agree with the selected build. | Q5 |
| U07 | Check the merchant, price, delivery destination, account isolation and current public edition independently. Preserve M01–10 and V1–6. | Q7 |
| U08 | Present the exact release and impact, rehearse recovery, record the owner’s decision, verify any switch and report real order evidence separately. | Q8 |
| U09 | Each of 25 refinements and five launch assignments records assessment, change, verification and remaining work. | Q6–8 |

### Constitutional scope and traceability

| Rules and interview decisions | Contracts | Evidence |
| --- | --- | --- |
| C1/3/4/7/8/9/10 · 01–13 | U01–05, NQ-01–08/12/13, GUIDE-01–08 | Q1–4, AC01–07/13/18/21 |
| C5/11/13 · 14–19, 24 | U03/06, NQ-09 | Q2/5, AC08–10/16/20 |
| C2/6/12 · 20–23 | U04/06–08, NQ-10/11, M01–10 | Q3/5/7/8, AC11/12/16/17/19, SAVE01–13 |
| C14/15 · 20, 25 | U01–09 | Q1–8, AC14/15/18/20 |

The Underworld keeps its 12 rooms, 25 distinct characters and 150 distinct reusable props, IDs, exits, inventory, allies, packet journey, hints, equivalent routes and recoverable endings. Changes to presentation add no save fields or scored rules. The Canopy is an ungraded example for one fictional topology. It grants no fact, verdict, item or progress and requires no Iron City save reader.

### Persistence, media, access and distribution

Guest play and separate Google and GitHub identities retain a single manually replaceable save with autosave off by default. The one-time commercial reset is governed by M07 alone. Preserve genuine editable art, reopened models, attribution, audible material and existing licenses. The public game builds independently of the private website and requires no player model account. Keep operational and buyer data private. Preserve the desktop and Mac browser baseline, scalable text, quiet mode and the [episode budgets](../../SPEC.md#compatibility-and-provisional-performance-budgets). A phone-sized layout check does not certify device support.

### Key entities

The **story room** records earned progress. A **scenic visit** displays another room temporarily. The **edition** determines the offer. A **grant** belongs to one purchasing account independently of its saved adventure. A **dispatch** describes a future realm. A **candidate** binds a specific game, matching library, scoped website changes and recovery procedure.

## Success Criteria

### Measurable outcomes

- **Q1** At 1280×720 and 1440×900 the complete ordinary frame fits a single screen. At 390 and 768 pixels and 200% text, essential actions remain reachable. Keyboard walkthroughs cover a conversation and return to play.
- **Q2** Compare the same cameras before and after. Inspect at least one improved set, one character and two instruments in the game, reopen edited sources, and preserve original placements, counts and signal meaning.
- **Q3** Account for all 12 atlas rooms and 14 passages, every existing FAQ jump, both printable sides and the three/nine distinction. Preserve existing bookmarks, free reading and the five repair prompts.
- **Q4** Match the Canopy’s intact, interrupted and settled observations to reviewed Iron City evidence. All six future layers have accessible, unpriced, unplayable teasers.
- **Q5** Both public routes have a tested candidate at desktop and phone widths. Verify every featured link and visual, descriptions and unaffected neighbors.
- **Q6** Measure initial bytes, readiness, active rendering and scene bounds against the existing budgets. Record candidate limitations, review status, accessibility, save and journey regression results.
- **Q7** Confirm the active US$4.99 one-time web subtotal plus applicable tax, delivery of the required events, separate account access, funded save and reversal on the protected service. Report the live status separately.
- **Q8** Verify the approved edition at its ordinary URL, recovery, scheduled backup and a live offer. Record the first genuine purchase and matching entitlement if observed. Mark unobserved results explicitly.

### Release evidence

Keep executed results separate from human impressions, review decisions, sandbox receipts and production results. The original review applies to its own candidate. The owner’s soft-launch request initiates release work. M07 and V6 require an exact candidate decision before retiring existing saves. No count implies approval.

## Assumptions

The opening three areas receive the closest visual inspection, with shared improvements throughout Layer 1. The existing commercial web terms govern. Steam distribution, a second playable episode, pricing future layers and outbound promotion are outside this launch.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
