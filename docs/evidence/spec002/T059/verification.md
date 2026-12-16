# T059 · Inspecting the Spanning Tree Canopy

December 12, 2026 · Software reviewer `codex/102-T059` · US3 · DL06, DL07 · IC-A03, IC-A07, IC-A08 · [Loop 102](../../../implementation/spec002/loops/102-T059.md)

## The player's route

Open a prepared C09 campaign and inspect Cedar. Look and **6** open the field notebook at C2. The cable has carrier, the port listens to Bridge Protocol Data Units (BPDUs), and its alternate role leaves it discarding ordinary frames for VLAN 10. The notebook distinguishes the sending bridge’s cost of 4 from Cedar’s calculated 8. Talk to Cedar to hear why its direct C1 path costs 4. Walk along the maintenance catwalk independently of data eligibility. Use places a prediction token. Keys **W**, **L**, **T** and **U** select these actions. Keys **1** through **6** activate A1, A2, B1, B2, C1 and C2 in order. **N** opens the current field notes independently of the verb. Escape or Close notebook returns to the opener. The scene selector retains the chosen end and step.

[The room mount](../../../../src/app/iron-city-exchange.ts) keeps the campaign’s existing decision and replay controls. [The Canopy](../../../../src/ui/canopy.ts) consumes [the same reading](../../../../src/state/canopy-reading.ts) for the plate, native text list and [bound notebook](../../../../src/ui/canopy-notes.ts). No exact return receipt can be inferred from a lit button, a new election or a prediction. The tests use the [T010 sheet](../../../../tests/fixtures/spec002/tree-stable.json) and [T011 change cases](../../../../tests/fixtures/spec002/tree-events.json) independently of the implementation.

| Rehearsal | Result at the speaking bowls |
| --- | --- |
| Lose A2–C1 | The first step withdraws A2 and C1. The old C2 report is marked earlier. When the election settles, C2 forwards as Cedar’s root port. Cedar has cost 8, even when inspecting the lost C1. The probe goes C3 → C2, B2 → B1, A1 → A3. Only the matching echo back at C3 confirms a reply. |
| Lose Alder | A1, A2, B1 and C1 lose carrier. After settlement, B1 and C1 still hold their earlier Alder advertisements. Their powered local bridges now name Birch as root. The echo returns from B3 by B2 and C2. Offline Alder has only earlier records. |
| Crossed cables | The two unbundled cables show four ends. Sender A1 wins before the receiving port ID enters the comparison. The selected root port at Cedar is C2. |
| Two VLANs | With the same three spans, VLAN 10 elects Alder and C2 discards. VLAN 20 elects Cedar and B1 discards. No diagnostic receipt is manufactured for this comparison. |

There is no automatic advance. Step, Previous and Replay remain under the player’s control. Previous from the received echo returns to an unconfirmed probe. Replay clears the token. The exercise has no campaign write or reward.

## Verification on the assembled game

I used a disposable extraction of `25673a34631d7f1c6f03ae33bb420e1285928795` with the ten source, development configuration and test paths from this assignment, pinned Node 26.13.1, npm 11.20.0 and PHP 8.4.28 on an Apple M4 Pro, Darwin 25.6.0. The first sparse copy omitted some existing evidence, manifests and the manual entry. Restoring those tracked build inputs in the isolated copy resolved the missing-file failures. The browser script initially assumed that a programmatic choice focused its select. The corrected test explicitly focuses it before typing a number.

The coordinator’s HTTPS regression exposed a blocked developer import at Customs. [Vite’s existing document list](../../../../vite.config.ts) now admits exactly three further public inputs, `topologies.json`, `canopy-tree.json` and `canopy-outages.json`. The standalone browser check now runs through that configuration. It requires 200 for all three and 404 for the unlisted `sources.json`. A fast Escape and Step exposed a second fault. An asynchronous notebook close handler could steal the player’s newer focus. The deterministic regression failed before the fix. The game now focuses the opener before showing the native dialog and leaves return focus to the browser.

```sh
npm run check
npm run build
npm run test:domain -- \
  tests/state/{canopy-reading,campaign-navigation,iron-threshold-door,iron-threshold-eligibility,iron-threshold-return,exchange-notebook,exchange-hints}.test.ts \
  tests/domain/{spanning-tree,tree-events,link-trace,forwarding-database,bridge-forwarding,vlan-port,ethernet-egress}.test.ts \
  tests/content/{tree-stable,tree-events,scenario-topology,episode-catalog}.test.ts --maxWorkers=1
node tests/ui/canopy.browser.mjs
```

Project checks and the build passed. Vite retained the existing large-chunk advisory. All **279 tests in 18 files** passed, including the ten [new reading cases](../../../../tests/state/canopy-reading.test.ts). The [muted local browser script](../../../../tests/ui/canopy.browser.mjs) passed three consecutive times in Chromium 159.0.8154.6 and Firefox 159.0. The signed guest's campaign capture matched its initial bytes after the four exercises. Both browsers kept the signed charter and Replay Iron City controls available.

The [matched captures and coordinator checks](comparison/README.md) show Continue on a synthetic, four-objective, unsigned C09 campaign through the existing transfer fixture. My separate Chromium comparison matched the placeholder, first playable layout and corrected stage byte for byte at both ordinary desktop sizes. The later focus fix retained those ordinary images. The stable desktop camera shows Look selected at C2 before the first cable loss. The first layout let the notebook shortcut overlap the active action at 1280×720. At 390 px, C1 obscured Cedar. Some enlarged settings wrapped the header words or put the station plaques behind controls. The revised rail uses horizontal illustrations on desktop. The stage now occupies over three quarters of the viewport height at 1280×720 and 1440×900.

| Built index SHA-256 | View |
| --- | --- |
| `e43e3c08ead91a41006332131a902d33f633ceed65d768efed2639ecd776b75a` | C09 before the branch controls |
| `4cb42a991d49973717fbb5e9e2d5262e8e58f1480ff855a959231ed21d7d3f26` | First playable layout |
| `07a2ff9d7d4ff887fe7924010b1d90defdfe3912d37e59b0380e188ac8df809c` | Revised Canopy with native focus return |

In a separate muted local run I checked both desktop sizes, 390×844 and 320×700 at ordinary text and repeated 1280×720, 390×844 and 320×700 at 200% game text. For each size and browser I measured the initial scene, notebook, low detail, text at all five steps, returned illustration and crossed comparison. All 140 observations had zero horizontal overflow, no overlapping measured controls or station signs and no measured button, select or summary smaller than 44 CSS pixels. Narrow and enlarged views can scroll vertically. Reduced motion was on. Music, effects and voice were zero. Blocking the artwork at enlarged 390 px exposed low detail and Retry artwork. The separate coordinator recovery run confirmed focus returned to Scene. In my unthrottled local capture, Continue to the sampled game frame took 137 and 94 ms in Chromium and 137 and 163 ms in Firefox at the two desktop sizes respectively. These are individual observations after the title loaded. T067 owns the cold, throttled and sustained IC-PERF measurements on exported media.

## Reference and provenance

I read the sibling’s `specs/004-polish-underworld/spec.md`, updated Iron City prompt, handoff and loop notes on December 12. I checked capture hashes and pixel bounds under `../Network-Quest-spec004/.local/` and used the following visual references.

| Reference | Verification and decision |
| --- | --- |
| `004/shots/arrival-1280x720.png` and `005/shots/arrival-1280x720.png` | T004 and T005. Each set passed 32 SHA-256 and size checks. The T005 capture index begins `cb2a9935`. Keep the teal frame, brass selection, keycaps and command silhouettes. The Canopy has its own triangular station seal. |
| `006/shots/arrival-1280x720.png` | T006. The 32 captures matched the index beginning `fd0f7e07`. The examples informed the position of room controls. T061 retains portrait dialogue. |
| `010/arrival-1280x720.png`, `010/walk/`, `011/play1280.png`, `011/play1440.png`, `012/small.png` | The T010 and walk sets matched 16 capture hashes and bounds under index `518e91bf`. The T011 and T012 notes document the isolated model checks. The paired goggles, orange scarf, teal coat, field satchel and separate signal housings informed the small engravings. |

The [engraved plate](../../../../src/ui/canopy-cutaway.svg), [moving marker, glass and command art](../../../../src/ui/canopy-etching.ts) and [enamel controls](../../../../src/ui/canopy.css) are original UI work. No Underworld code, assets, checkout or reset behavior were imported. These drawings add no Blender or generated-media inventory count. No Blender source changed. T062–T064 own the real camera, exports and generated layers. T060 retains the crew decision and notebook preparation, T066 the equivalent port table, and T068 the missing-media and context-loss exercise. Safari, physical devices, listening, beginner observations and owner visual approval remain open.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
