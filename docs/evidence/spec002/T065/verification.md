# C09 · The Quiet Bell

December 12, 2026 · Loop 109 · T065 · US3 · IC-T065, IC-A03, IC-A07, IC-A08 · DL06 and DL07

**Owner listening feedback recorded for the rehearsal. Visual review remains open.** [Play the 36-second rehearsal and the sixteen individual recordings](../../../../assets-src/spec002/audio/canopy/listen.html) locally, or use the [direct rehearsal MP3](../../../../assets-src/spec002/audio/canopy/audition.mp3). The page is silent on opening.

[Matched game views](comparison/README.md) · [Manifest and placements](../../../../assets-src/spec002/audio/canopy/manifest.json) · [Credits and limits](../../../../assets-src/spec002/audio/canopy/NOTICE.md) · [Loop note](../../../implementation/spec002/loops/109-T065.md)

## Listening record

On December 12, 2026 the project owner requested a replay of the [36-second mix](../../../../assets-src/spec002/audio/canopy/audition.mp3). The coordinator played that verified MP3 through macOS `afplay` on the project Mac at the existing volume. The owner responded in the session, **“sounds awesome”**. The player completed the file. The owner gave no separate timestamp, pronunciation or balance comments. The output device was unspecified.

This is feedback on the mix of music, wind, the Tree and Switchmaster and six action sounds. It covers the two spoken passages in the mix. The remaining six voice takes have technical results and are available for individual review. No separate opinion on those six, the visual design or the G3 decision was given. The browser and decode checks below ran silently.

The mix has SHA-256 `935656f9823ddf3ad464e5daa49b511e5770dcf21e4a0794340e08389187461a`. The manifest has SHA-256 `b533b50d7ae393d62fe07bb14664cf3b484c712ac3c0af4bf3ab7ea8fb399443`. The following prompts locate the sounds for further listening.

| [Rehearsal time](../../../../assets-src/spec002/audio/canopy/audition.json) | Listen for |
| --- | --- |
| 0–3 s | Can you distinguish the wind and passing tram from the clockwork? Do the boots at 2 s suggest iron decking? |
| 3.4–24.1 s | Can you tell the Tree from the Switchmaster? Check “C two”, “Bridge Protocol Data Units”, “B P D U’s” and “Vee Lan” without reading along. |
| 12 and 23.04 s | The score and then the wind cross their loop points. Report a gap, click or distracting change of level. |
| 25.4–34 s | A token clicks, the wire slackens, relays catch, paper rushes and the return tray rings twice. Does only the last sound suggest delivery? |
| Tracks 01–16 in the selector | Check the full score and wind turnarounds, action tails and the other six spoken lines. Pay particular attention to “Step once”, “root” and the distinction between VLAN 10 and VLAN 20. |

The [reference mix](../../../../assets-src/spec002/audio/canopy/audition.py) sums the actual web encodes at equal slider gain. It starts 36 seconds into the score and fades at the outer edges. In play the user sets the three levels and chooses when to act. A recorded mix cannot establish native playback quality.

## Originals, derivatives and placement

The [sequence](../../../../assets-src/spec002/audio/canopy/score/events.json) gives Alder a reed, Birch struck hammers and Cedar glass. Ash bass, station air and an escapement hold the pulse. The 32 bars of 6/8 use 431 notes in six parts, with 480 ticks per quarter at 120 quarter notes per minute. The [MIDI](../../../../assets-src/spec002/audio/canopy/score/quiet-bell.mid), [synthesizer](../../../../assets-src/spec002/audio/canopy/compose.py) and two stereo stems preserve the arrangement. The [effects source](../../../../assets-src/spec002/audio/canopy/foley.py) preserves the seed, mechanical envelopes, wind and tram stems. No sample pack, external song or performer imitation was used.

The Tree and Switchmaster share the [approved words](../../../../content/spec002/dialogue/canopy.json) with [T061](../T061/verification.md). Eight fixed lines have distinct recordings. One Tree blend combines 60% Fenrir with 40% Michael, and the Switchmaster blends 70% Heart with 30% Bella. [Kokoro 0.9.4 took the local model and four pinned voices](../../../../assets-src/spec002/audio/canopy/speak.py) through the [delivery settings](../../../../assets-src/spec002/audio/canopy/cast.json). The [record](../../../../assets-src/spec002/audio/canopy/takes/generation.json) includes each generation event, delivery, seed, duration and hash. The raw takes are mono 24 kHz float WAVs. The [mix](../../../../assets-src/spec002/audio/canopy/mix.py) keeps trim intervals, processing and gain targets, with 48 kHz PCM24 FLAC masters and MP3 exports. The script, MIDI, stems, takes and masters form the editable source. Audacity was not used. [T005](../source-rights.md) records the separate prior-project check.

| Game event | Cue and visible counterpart |
| --- | --- |
| Enter C09 | The Quiet Bell, 48 s on Music, and Wind over the viaduct, 23.04 s on Effects. “Bells and wind” remains available if the painting fails. |
| Walk or Use | “Boots on iron” follows the destination. “Token clicks” accompanies a pinned prediction, including the table route. |
| Loss and Settled | “Wire slackens” accompanies loss of A2–C1 or Alder. “Relays catch” follows election. Neither implies an answer. |
| Probe and Return | “Paper rushes” accompanies the test. “Two tray bells” requires both a confirmed result and the matching reply receipt. Reverse and restart clear the caption. |
| Talk | The Tree voices the C2 greeting, witness and selected endings. The Switchmaster reads the fixed BPDU explanation. A changed speaker, wording, key or computed observation cannot reuse a stale take. Dialogue text stays available. |
| Sound and reading | A brass stylus and grooved disc identify a native selector for discovered recordings. Full words, Replay, Pause or Resume and Skip share one instrument. Closing the transcript ends a manual voice. |

The [controller](../../../../src/presentation/canopy-audio.ts) reuses the [room adapter](../../../../src/presentation/room-audio.ts) and the existing volume and caption preferences. It receives presentation events only. No new domain decisions, timing rules, accounts, persistence, payment or reset behavior were introduced. A restored city waits for its mounted room. The earlier build `e383aa35` briefly requested R12 during lazy loading when the three synthetic sliders were high. The corrected build starts exactly the two Canopy loops on that path.

## Automated measurements

The [audit](audit.py) checked the manifest’s twenty source digests, MIDI structure, master and export hashes, channel counts, sample rates, lengths and levels. A fresh offline render reproduced all eight decoded takes, two score and two ambience stems, MIDI, sequence, sixteen masters, sixteen MP3 files and the rehearsal. Float WAV headers contain recording times, so the WAV comparison used the decoded float samples. [Audit results](audit.json) and [per-export measurements](../../../../assets-src/spec002/audio/canopy/masters/render.json) preserve the evidence.

- The sixteen exports total 2,017,440 bytes. The two loops account for 1,284,192 bytes. The private audition and sources stay outside the shipped assets.
- Decoded peaks reached −17.33 dBTP for music, −27.55 for ambience, −15.24 for effects and −4.98 for speech. Summing those linear peaks gives 0.914535 with one source from each group. The reference mix measured −18.07 LUFS and −4.55 dBTP.
- The largest absolute end-to-start step across the two MP3 channels was 0.00007792 for the score and 0.002006 for the wind. These values are below the largest internal adjacent-sample change for each file. Both native players traversed a loop when moved near the end. A person still needs to judge the join.
- Local Whisper base English ran without a supplied transcript. A first render gave “Step wants” for “Step once”. Slower delivery and punctuation produced “Step once” in the second render. The [machine transcript](../../../../assets-src/spec002/audio/canopy/masters/diction.json) still gives “sea too” for C2 in the greeting and “route” for root in the VLAN line. The displayed text follows the original script.

## In the game

The [baseline](comparison/before/C09.json) index is `4510af5872164ba6fc7c711ef840e70bab5e2e6f332dc617d89b73465131c20e` from T064. The [joined build](comparison/after/C09.json) is `d23a34e78288f98700da38b84f5d12be536e59fc52ce7e9d9eebc8e62c576a97`. The [paired views](comparison/README.md) hold camera, lesson and action constant. The [loop note](../../../implementation/spec002/loops/109-T065.md) records the two desktop comparisons and Layer 1 reference identity.

| Evidence | Result |
| --- | --- |
| [Quiet Chromium](quiet-metal.json) and [quiet Firefox](quiet-firefox.json) | In the production Continue flow, all six views per engine had zero Canopy audio requests at zero volume. P opened exact port readings. The caption followed forward steps and disappeared on reverse. Text and low detail kept the same speech, pin and loss. Keyboard Escape restored focus to C2. At 390 px and 200% text with images blocked, “Bells and wind” survived, Step remained usable and Retry restored illustrated mode. |
| [Playback Chromium](playback-metal.json) and [playback Firefox](playback-firefox.json) | All 16 real files advanced in native media elements under process mute. Separate sliders, both outages, dialogue advance, skip, pause, native selector type-ahead, caption toggle, visibility pause, unavailable speech and explicit retry passed. Closing a manual line stopped it. Repeat Continue at full in-game volume started only the correct two loops. Synthetic save bytes remained identical with zero writes. |
| [Lifecycle](lifecycle.mjs) | Both muted engines waited for a gesture, preserved fractional volume settings, wrapped each native loop, released an ended pin, survived departure during startup, restored exactly two known entries on re-entry and released all elements on disposal. |
| [Local listening page checks](listener.mjs) | All 17 entries loaded from local files, matched their displayed hashes, advanced under process mute and stayed paused on selection. Width checks at 1280, 390 and 320 px passed at normal and doubled text. |
| [Unit suite](../../../../tests/presentation/canopy-audio.test.ts) | Content and placement, all 80 leaf observations, the two loss sequences, alternate instances and missing receipt checks passed. The broader run passed 150 tests in 19 files. |

The [inspection driver](inspection.mjs) also checked 44 px minimum controls, scoped axe on the phonograph at 1280 and the 390 px failure view, and horizontal fit at each width. At enlarged text the native selector can abbreviate a label. The speaker, full words and cue title remain readable beside it. T068 retains recovery from loss of an **already running** WebGL context. Real Mac Safari, mobile devices, extended listening and the owner’s visual decision remain open.

## IC-PERF

I repeated the [T062 profile](../T062/inspection.mjs) on the joined build, using an Apple M4 Pro with 48 GiB, macOS 26.6.2 and headless Chromium 159.0.8154.6 on Metal. [Results](performance.json) cover C09 only, from a fresh context with cache disabled and all synthetic sliders at zero. The static files shared a 20 Mb/s queue with 50 ms latency. The local API used a separate delay. Calibration measured 20.001 and 19.990 Mb/s aggregate and 57.13 and 53.38 ms response headers.

| View | Shell bytes | Static bytes through model | Cold navigation to model | Full / low Walk redraws per second | Full / low p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 720 | 761,468 | 4,575,041 | 2.913 s | 60.11 / 59.99 | 18.0 / 18.1 |
| 1440 × 900 | 761,468 | 4,575,041 | 2.878 s | 60.02 / 60.02 | 16.8 / 16.8 |

The slower view was 1280 × 720. Both fit 5 MiB shell, 15 MiB static payload and 12 s loading limits in this check. After warmup, sixty Walk redraws per mode exceeded 30 submissions per second. Full and low submitted up to 162,290 and 134,074 triangles per sampled change. The 7,947,784-byte RGBA8 texture estimate remains below 128 MiB even allowing four times that amount for float formats. Moving to Text released the context, buffers, programs and textures. These are short quiet-mode measurements. The native audio run used local unpaced files. T067 retains the completed-room profile, and the wider campaign and server load gates remain separate. No Blender source or export changed. The pre-existing Vite large chunk advisory remains.

## Reproduction

Use a disposable checkout with the pinned [runtime paths](../../spec001/runtime.md) and synthetic fixture. Run the following from its root. The Vitest wrappers are temporary. They keep the test drivers out of the player bundle. The browser processes stay muted even when the synthetic in-game sliders are raised.

```sh
npm run check && npm run build
npm run test:domain -- tests/presentation/audio.test.ts tests/presentation/*audio-events.test.ts tests/presentation/canopy*.test.ts tests/state/canopy*.test.ts tests/ui/canopy*.test.ts tests/domain/*tree*.test.ts tests/state/*navigation.test.ts tests/state/iron-threshold*.test.ts tests/services/city-restore.test.ts --maxWorkers=2
node tests/ui/canopy.browser.mjs
node docs/evidence/spec002/T065/listener.mjs
node docs/evidence/spec002/T065/lifecycle.mjs
for probe in inspection playback
do
  echo "import '../../docs/evidence/spec002/T065/$probe.mjs'" >"tests/ui/qa65-$probe.test.ts"
  for engine in metal firefox
  do
    NQ_CITY_CAPTURES=".local/review-$probe-$engine" NQ_REVIEW_BROWSER="$engine" npm run test:domain -- "tests/ui/qa65-$probe.test.ts" --maxWorkers=1
  done
done
echo "import '../../docs/evidence/spec002/T062/inspection.mjs'" >tests/ui/qa65-perf.test.ts
NQ_CITY_CAPTURES=.local/review-perf NQ_C09_METAL=1 npm run test:domain -- tests/ui/qa65-perf.test.ts --maxWorkers=1
```

For an offline re-render with the installed model cache, SoundFile, NumPy and FFmpeg 9.0.1, allocate fresh output directories. The [audit](audit.py) also runs without `--rerender` against the existing files. The [catalog recipe](../../../../assets-src/spec002/audio/canopy/catalog.py) and [listening page recipe](../../../../assets-src/spec002/audio/canopy/listen.py) document how to update a future candidate.

```sh
export HF_HUB_OFFLINE=1 OMP_NUM_THREADS=2 NQ_AUDIO_MODELS="$PWD/.runtime/media/models"
export NQ_AUDIO_OUTPUT="$(mktemp -d)" NQ_AUDIO_WEB="$(mktemp -d)"
PY="$PWD/.runtime/media/kokoro-env/bin/python"
AUDIO=assets-src/spec002/audio/canopy
"$PY" "$AUDIO/speak.py" && "$PY" "$AUDIO/mix.py" && "$PY" "$AUDIO/audition.py"
"$PY" docs/evidence/spec002/T065/audit.py --rerender "$NQ_AUDIO_OUTPUT" "$NQ_AUDIO_WEB"
```

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
