# Tramways and speaking portraits

December 12, 2026 · 107 / T063 · `codex/107-T063` · US3 · IC-T063, IC-MEDIA, IC-ACCESS, IC-PERF · IC-A03, IC-A07, IC-A08.

[Compare the game views](comparison/README.md) · [Five actual generation jobs](../../../../assets-src/spec002/images/canopy/NOTICE.md) · [Source and placement manifest](../../../../assets-src/spec002/images/canopy/manifest.json) · [Browser observations](observations.json) · [Hardware profile](hardware.json).

## What changed in play

The assignment began at `50f25357a643c05b524a9a2de81a70bc490cff2f` after [T005](../source-rights.md) and [T062](../T062/verification.md). The matched baseline includes accepted [T061 dialogue](../T061/verification.md) and [T066 table](../T066/verification.md) at `b409bf3171e11b62e299525b923f194c193c3ad4`. Its index hash was `3f35ba9d6e52fcaff0d7e4a2b1b871f4c3f11442d188099eccc9f3c7663564b6`. The new build has index hash `295c37a4168107f395a56fada4a9720552c583eebb07052058ee07ca56574ad2`. The paired views use the entry mark of C09, the intact VLAN 10 exercise at step 0, a synthetic four-objective save and the registered `C09_camera`. The crew is unsigned.

| Game view | Before at 1280 × 720 | After at 1280 × 720 | Before at 1440 × 900 | After at 1440 × 900 |
| --- | --- | --- | --- | --- |
| Look · Cedar C2 | [Room](comparison/before/C09-1280x720-1x.png) | [Room](comparison/after/C09-1280x720-1x.png) | [Room](comparison/before/C09-1440x900-1x.png) | [Room](comparison/after/C09-1440x900-1x.png) |
| Talk · Cedar C2, first line | [Tree](comparison/before/tree-C09-1280x720-1x.png) | [Tree](comparison/after/tree-C09-1280x720-1x.png) | [Tree](comparison/before/tree-C09-1440x900-1x.png) | [Tree](comparison/after/tree-C09-1440x900-1x.png) |
| Talk · Cedar C2, second line | [Switchmaster](comparison/before/switchmaster-C09-1280x720-1x.png) | [Switchmaster](comparison/after/switchmaster-C09-1280x720-1x.png) | [Switchmaster](comparison/before/switchmaster-C09-1440x900-1x.png) | [Switchmaster](comparison/after/switchmaster-C09-1440x900-1x.png) |

The modeled skyline previously ended in solid silhouettes. A little tram now crosses above Birch’s boiler roof. Behind Alder and Cedar, arched viaducts and lighted windows recede into teal haze. The copper winding drum and the chain mooring frame the catwalk. The first placement clipped the mooring’s leaf badge and put the tram roof under Rehearsal. I moved both inward, lowered the skyline and cooled the distance. The near objects are intentionally cut by the bottom edge. They stay clear of the moving cast. At 720 px the upper clock housing still crops sooner than at 900 px.

Both speaker paintings use the project’s original drawings as edit targets. The Tree kept its diamond lamp, leaf brows, folded moustache and brass-rimmed eyes. The Switchmaster kept her three-rivet cap, silver hair, rust scarf and single monocle. At 151 and 188 CSS px their expressions and speaker changes remain visible beside the words. At [390 px](comparison/after/C09-390x844-1x.png) the room uses the adaptive engraving, with portraits on Talk. The portrait occupies less space there.

The [camera adapter](../../../../src/ui/canopy-art.ts) keeps the editable scene and the new paintings independent. It requests the plates in full mode only and swaps them as a complete set. The 1600 × 800 distance layer sits behind the original ironwork. The two 384 × 256 cutouts retain alpha and share a plane geometry near the camera. The [dialogue adapter](../../../../src/ui/canopy-dialogue.ts) requests each 384 × 384 portrait when the speaker appears. The three scene exports total 203,402 bytes and the two portraits add 88,364 bytes. No Blender source or GLB changed. The [T062 survey](../T062/comparison/survey.json) still applies to the room, SHA-256 `3b2b15b6592c54f05b21aeb86d25449173281ed4da839dde5de9ed618f8404a6` for the GLB. The survey’s walk and socket marks, apprentice, Photon, floor contact shadows and live signal housings remained in place in the running export.

## Visual reference

I read `../Network-Quest-spec004/specs/004-polish-underworld/{spec,iron-city-prompt}.md` and followed the sibling `docs/implementation/spec004/HANDOFF.md` and loop 025. I switched Earlier and Candidate in its local comparison viewer and checked the Arrival, Look, Photon, Notebook, Gardens, Workshop and narrow frames. The lamp reflections and planes of distance in the lift guided the tramway lighting. Photon’s warm right-hand cameo guided both portraits. The three-rivet badge and enamel leaf distinguish the city.

I verified both sets of eight linked PNGs in `docs/evidence/spec004/comparison/{before,after}` and all 32 images in each of `.local/{final,025,release}/shots` against their recorded dimensions and SHA-256. The release set available at the final comparison was `ccfeec7d`, index `80a3c1f4af53cb6ef93b7a97a361d282dcb4d7580d53b672c593fc791b495029`, capture manifest `80a6b6d4d27503be7b3663fb70d6772c4598857c4c32dbdbe351b2a782c8e5b8`. I rechecked the changed Workshop view. These references stayed in that worktree. No media, gameplay, payment or reset code crossed branches.

## Verification

- The [source tests](../../../../tests/presentation/canopy-art.test.ts) bind the five production jobs to distinct inputs or text prompts, original PNGs, dimensions, alpha and export digests. Both guides and all five WebPs regenerated byte-for-byte. The source guide, submitted prompt and return log for each job are linked from the [notice](../../../../assets-src/spec002/images/canopy/NOTICE.md). Credit and controlled rights are recorded separately from artistic approval.
- `npm run check`, `npm run build` and all 83 tests across ten focused files passed. Vite retains the existing chunk-size advisory. The stable and change cases exercised DL06 and DL07. No authored case, scoring, decision, save or login behavior changed.
- Muted Playwright Chromium 159.0.8154.6 and Firefox 159.0 passed the [artwork inspection](inspection.mjs) at 1280 × 720, 1440 × 900, 390 × 844 and 320 × 700. The 1280, 390 and 320 profiles also passed with 200% text. Both desktops fit the ordinary frame. The stage occupied 545.4 px (75.8%) and 725.4 px (80.6%). Smaller and enlarged layouts allowed vertical scrolling. All six targets were at least 45 px in both dimensions. Across the endpoint backgrounds, the minimum computed label contrast was 7.55:1 for pale on teal and 7.90:1 for the selected dark label on gold. These values use the lower contrast of the two gradient endpoints against the computed ink. Scoped axe checks of the room and both conversations at 1280 and in the enlarged graphics-blocked 390 profile reported no violations.
- With reduced motion, all three volumes at zero and autosave disabled, W/L/T/U, the six number keys, N, P, Enter and Escape reached the same evidence. At loss the paused table still showed the earlier B2 → C2 report. In low detail and text the prediction persisted and only the returned message confirmed C3. The [T066 driver](../T066/inspection.mjs) checked 80 endpoint readings across four rehearsals in each engine. The [T059 keyboard run](../T059/controls.mjs) and [T062 renderer recovery](../T062/comparison/recover.mjs) also passed in both engines. No scripted save PUT occurred and each synthetic snapshot remained byte-identical.
- The initial retry dropped the model and Firefox could cache a broken image returned with status 200. The revised [failure checks](retention.mjs) held each plate in turn while the player stepped in the table. An abort, a damaged 200 and a 404 now leave the same WebGL canvas, modeled skyline, focus, pin, row and reply. Retry artwork requests fresh bytes. Switching to text or low detail rejects late delivery. A damaged speaker portrait uses its drawing. Loss of the drawing leaves words, speaker and keys. Returning to each speaker recovered the painting in both engines. The blocked [390 px, 200% view](comparison/after/C09-390x844-2x.png) retained the notebook and table and recovered its engraving.

## Measurements and scope

Apple M4 Pro, 48 GiB, macOS 26.6.2, muted headless Chromium 159.0.8154.6 using ANGLE Metal. The isolated local server paced a cold production navigation over one shared 20 Mb/s, 50 ms budget with caching disabled and a synthetic API. The [T062 probe](../T062/inspection.mjs) waited for `data-art=ready` before counting the room. It recorded 756,956 shell bytes and 4,165,130 static bytes through the painted frame. The first portrait transfers occur on Talk.

| View | Measured Mb/s and latency | Navigation to painted room | Full redraws/s | Low redraws/s |
| --- | --- | ---: | ---: | ---: |
| 1280 × 720 | 20.00 · 55.7 ms | 2.860 s | 60.02 | 60.01 |
| 1440 × 900 | 20.00 · 50.6 ms | 2.836 s | 60.00 | 60.02 |

Across 60 measured Walk changes, full detail submitted at most 162,290 triangles and low detail 134,074. The cumulative RGBA allocation estimate was 7,947,208 bytes including mip levels. This measures GL allocations and excludes DOM portrait memory. Switching to low detail released the three maps and returned the modeled skyline. After text mode and the context loss event, both runs showed zero live textures, buffers and programs. This profile covers this artwork build on Metal. T067 owns the joined room including animation and sound. T068 owns the complete recovery journey.

## Reproduce in a disposable checkout

Use the pinned runtimes and run `npm run build`. Follow the [asset commands](../../../../assets-src/spec002/images/canopy/NOTICE.md#reproduction-and-placement) for source checks. The browser commands use disposable Vitest imports, the production build and synthetic fixtures. The measurement copy waits for the painting callback.

```sh
npm run test:domain -- tests/content/tree-{events,stable}.test.ts tests/domain/{spanning-tree,tree-events}.test.ts tests/presentation/canopy-{scene,art}.test.ts tests/state/canopy{,-dialogue,-reading}.test.ts tests/ui/canopy-table.test.ts --maxWorkers=2
root=docs/evidence/spec002/T063
sed "s/canvas[.]canopy-model').waitFor()/canvas.canopy-model[data-art=ready]').waitFor()/" \
  "$root/../T062/inspection.mjs" > "$root/probe.mjs"
for driver in inspection retention probe
do
  echo "import '../../$root/$driver.mjs'" > tests/ui/run63.test.ts
  for engine in metal firefox
  do
    if [ "$driver" = probe ] && [ "$engine" = firefox ]; then continue; fi
    NQ_REVIEW_BROWSER=$engine NQ_C09_METAL=1 NQ_REVIEW_BUILD=dist \
      NQ_CITY_CAPTURES=.local/63-$engine-$driver npm run test:domain -- tests/ui/run63.test.ts --maxWorkers=1
  done
done
```

The individual browser profiles and [performance JSON](hardware.json) contain local run identifiers. The matched screenshots used for review are in [the comparison](comparison/README.md). Native Safari, measured phones, the complete media inventory, remote source retrieval, listening and firsthand player response remain outside this verification. **Owner visual review is pending** for the assembled candidate.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
