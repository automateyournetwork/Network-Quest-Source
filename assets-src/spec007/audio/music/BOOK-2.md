# The Wilderness songbook · From the rails to the harbor

[Notes and listening points](notes-2.json) · [Recordings and levels](mix-2.json) · [Charts](highways.py) · [New instruments](glassworks.py) · [Credit](NOTICE.md) · [File receipts](../music.part-2.json) · [Technical checks](../../../../docs/evidence/spec007/T190/part-2/verification.md) · [Book one](BOOK-1.md)

No person has heard these recordings yet. The notes below say what was written, and what a listener should judge.

| Place and score | Time | What was written | Check by ear |
| --- | --- | --- | --- |
| W17–18 · [The Punch and the Lantern](../scores/W17/rails/events.json) | 36 bars of 4/4 at 120 · 72 s | D minor in the tunnel, F major at the platform. Brushed wheels click in close pairs. A short cornet call gives way to a reed organ at 24 s. | Do the wheels suggest rails or just hiss? Are the punch, exchange and release at 6 s three separate clacks? |
| W19–21 · [Small Lights in Deep Water](../scores/W21/events.json) | 32 bars of 6/8 at 80 · 72 s | The G3 suite, unchanged. | Does it still suit the gates and islands of W19–20? |
| W22–23 · [Beyond the Crystal Globe](../scores/W22/glass/events.json) | 18 bars of 5/4 at 75 · 72 s | A four-note climb starts on A-flat and passes between two glass voices. From 24 s it moves to E. The two keys share A-flat, written G-sharp. | Is the glass airy, or shrill? Does the return at 60 s feel like coming home? |
| W24 · [Last Soundings](../scores/W24/soundings/events.json) | 18 bars of 6/4 at 90 · 72 s | A horn on the left stops halfway through a phrase. One reed replies on the right at 40 s. The horn asks again and the loop leaves it open. | Are question and answer clearly separate? Is the wait tense or just empty? |
| EW-E1 · [The Long Road Home](../scores/W24/long-road/events.json) | 30 bars of 4/4 at 96 · 75 s | F major march. The second drum taps every fourth bar. At 45 s the first watch stops and the second carries the tune. | Can you hear the second drum waiting? Is the quiet five-second drum opening too quiet? |
| EW-E2 · [The Living Wilderness](../scores/W24/living/events.json) | 26 bars of 12/8 at 120 · 78 s | Atlas's motif from the ridge, F♯–B–D–E–F♯, leaves a gap at the end of bar four. At 57 s a new pipe fills that gap. | Can you recognise the ridge tune? Is the filled gap noticeable? |
| EW-E3 · [The Master of Two Worlds](../scores/W24/two-worlds/events.json) | 28 bars of 6/4 at 125 · 80.64 s | Brass counts in twos in E-flat. Crystal runs in threes in G. They trade bars from 46 s and meet in C at 63 s. | Is the race exciting or crowded? Are the highest bells comfortable? |
| EW-E4 · [The Responsible Closure](../scores/W24/closure/events.json) | 24 bars of 4/4 at 60 · 96 s | A B-flat hymn in four parts. A reed reads alone at 32 s. The bar at 48 s is blank. Organ and strings return, close with a full dominant cadence at 76 s, then a quiet amen at 84 s. | Does the blank bar sound deliberate rather than broken? Is the ending as complete and dignified as the other three? |

The four endings play once and stop. They have different tempos, keys, ensembles and tunes. The [note comparison](../../../../docs/evidence/spec007/T190/part-2/distinct.py) can detect a reused tune. It cannot judge whether they feel different. Music never supplies puzzle evidence.

## Make a private edit

Follow the [first book's steps](BOOK-1.md#make-a-private-edition) with part `2` and one of these names: rails, glass, soundings, long-road, living, two-worlds, closure. Chart bars count from zero, while the listening desk counts from one. In a score folder, W17 stems are named track and platform, W22 water and crystal, and in W24 sea and signals, road and watch, forest and path, brass and crystal, chest and record.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
export NQ_AUDIO_WORK="$(mktemp -d /private/tmp/nq-wilderness.XXXXXXXX)"
A=assets-src/spec007/audio
PY=.runtime/media/kokoro-env/bin/python
nice -n 12 "$PY" -IB "$A/music/press.py" 2 --only closure
# Edit the copy at "$NQ_AUDIO_WORK/scores/W24/closure/events.json".
nice -n 12 "$PY" -IB "$A/music/press.py" 2 --only closure --from-events
```

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
