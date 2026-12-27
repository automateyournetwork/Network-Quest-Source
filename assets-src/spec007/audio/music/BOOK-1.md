# The Wilderness songbook · The road to the concert

[Notes and listening points](notes-1.json) · [Recordings and levels](mix-1.json) · [Original charts](borderlands.py) · [Hall manuscript](../book.py) · [File receipts](../music.part-1.json) · [Audition and technical checks](../../../../docs/evidence/spec007/T190/part-1/verification.md)

The way into the Wilderness begins with two strikes of a stamp and a gap where a village ought to be. Listen for that pause when the party reaches the bridge. A missing name in the first pair of rooms becomes a missing step in the second. The unanswered phrase is part of the score. Hearing it never supplies evidence for a puzzle.

| Place and score | Time | A passage to try |
| --- | --- | --- |
| W01–02 · [A Gap in the Ridgeline](../scores/W01/ridge/events.json) | 24 bars of 4/4 at 100 · 57.6 s | Follow the pipe up A–D–F♯, then count through bar four. The village loses its fourth beat. At 19.2 s the low reed takes the melody into the valley. |
| W03–04 · [Watch at the Crossing](../scores/W03/masonry/events.json) | 30 bars of 6/8 at 90 · 60 s | Henry takes a five-bar watch. Harriet enters early at 6 s. Listen for the stone that drops out at 30 s and the overlap of the two calls at 40 s. |
| W05–06 · [A Question of Pie](../scores/W05/events.json) | 32 bars of 3/4 at 100 · 57.6 s | The original Hall waltz goes out along Sir Static’s road. At 14.4 s the second witness borrows the first witness’s question. The two play over one another at 43.2 s. |
| W07–08 · [Rumour in the Reeds](../scores/W07/reeds/events.json) | 40 bars of 5/8 at 100 · 60 s | Ripley dances three steps and two. At 24 s the prince turns that rhythm around. The first steps return at 48 s with brass above the bassoon. |
| W09–10 · [Seats in the Canopy](../scores/W09/silver/events.json) | 28 bars of 9/8 at 125 · 60.48 s | Wire and soft harp strings pluck separate lines. The east harp drops a strand at 19.44 s. Try counting pairs through the three-beat pulse at 30.24 s. The harps agree on a rhythm at 45.36 s. |
| W11–12 · [Two Crowns at Sunset](../scores/W11/crowns/events.json) | 18 bars of 3/2 at 90 · 72 s | The string lines trade a fifth above the mountain pass. At 36 s only the dry sound of the lower staircase remains. Both bows come back at 48 s. |
| W13–14 · [The Longest Sash](../scores/W13/banners/events.json) | 32 bars of 4/4 at 125 · 61.44 s | Listen for the short D-flat climbing into E. The broker’s pipe answers the market call at 15.36 s. The judicial drum takes the floor at 30.72 s. |
| W15–16 · [Two Queues for the Concert](../scores/W15/branches/events.json) | 48 bars of 2/4 at 96 · 60 s | The lower flute follows two bars behind the first. From 40 s they take alternate bars of one tune. The second flute has the final eight bars to itself. |

## Make a private edition

[Press](press.py) uses the existing project notation and MIDI writer, the [local instruments](orchestra.py), [Hall patches and reflections](../workshop.py) and [G3 mixer](../render.py). Notes in the charts last one eighth unless marked with a slash and length. A dash rests. Each vertical bar starts the next measure. Bar numbers in the charts begin at zero. The listening desk counts the first bar as one. Tempos give quarter notes per minute.

A score folder holds editable MIDI Type 1, its event sheet and two 48 kHz stereo PCM24 FLAC stems. A row on an event sheet gives start tick, pitch, duration and velocity. One quarter has 480 ticks. Program numbers suggest instruments for MIDI editors. The numerical patches define the issued timbres. Gains, stereo positions, articulations and start times are per track or note. The room settings in the listening notes mix direct and reflected sound. Both final releases and wall reflections reach into the opening. The two stems sum before the final gain and soft peak limit. Masters stay under [masters](../masters). Web copies go under public/assets/spec007/audio by home room. Paths for events, stems, MIDI and masters in the mix record start in assets-src/spec007/audio. Export and target paths start at the repository root.

To edit a copy, run the following from the repository root. Use a fresh working folder outside the project. Replace the copied events before the second render. Other names in this volume work in place of ridge. Keep the Hall files intact. Its [original private edit route](../NOTICE.md) stays separate.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
export NQ_AUDIO_WORK="$(mktemp -d /private/tmp/nq-wilderness.XXXXXXXX)"
A=assets-src/spec007/audio
PY=.runtime/media/kokoro-env/bin/python
nice -n 12 "$PY" -IB "$A/music/press.py" 1 --only ridge
# Edit the copy at "$NQ_AUDIO_WORK/scores/W01/ridge/events.json".
nice -n 12 "$PY" -IB "$A/music/press.py" 1 --only ridge --from-events
```

## Credit and rights

Network Quest — John Capobianco and contributors. Codex composed seven original works for this project, wrote the arrangements and new numerical instruments, and prepared the editions on the local production Mac. The [Hall](../NOTICE.md) retains its original credit and files. No samples, recordings from performers, voice models, outside music, music-generation service, SoundFonts or Audacity projects were used for these pieces. The earlier Iron City notation, writer and mix tools supplied code only. The Sound Blaster influence is in the short FM attacks and small, independent MIDI voices. Exact production versions and measured levels are in the [mix record](mix-1.json).

Copyright 2026 John Capobianco. Original scores, MIDI, notes, stems, masters and exports are offered under [CC BY 4.0](../../../../LICENSE-ASSETS) to the extent the project controls those rights. Preserve credit, applicable notices and source links and identify changes. No exclusive rights over assisted output are claimed. Code uses [Apache-2.0](../../../../LICENSE). Production tools keep their own terms. See [project notices](../../../../NOTICE) and [tool notices](../../../../THIRD_PARTY_NOTICES.md).

SPDX-License-Identifier: CC-BY-4.0.
