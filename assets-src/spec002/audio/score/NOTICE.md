# Eight turns of the cylinder

[Listen locally](listen.html) · [72-second reel](audition.mp3) · [Cue sheet](audition.json) · [Music register](../score.json) · [Technical and listening record](../../../../docs/evidence/spec002/T122/verification.md)

Copyright 2026 John Capobianco / Network Quest. Credit John Capobianco / Network Quest for these original recordings and arrangements, made with Codex assistance. The score, written material, MIDI, stems, masters and exports are offered under [CC BY 4.0](../../../../LICENSE-ASSETS) to the extent of project-controlled rights. Retain attribution and indicate changes. The original code is [Apache-2.0](../../../../LICENSE). No exclusive copyright is asserted for generated material. Production tools retain their own terms.

Codex wrote the seven new pieces and synthesis programs under project direction. Local numerical synthesis on the project Mac produced all their sounds. They use no recordings from performers, sample packs, music generation service, sound font, training run or third-party melody. General MIDI numbers serve as editor hints. The instrument definitions set the actual timbres. NumPy, SoundFile, libsndfile, FFmpeg and its MP3 encoder are production tools. None of their executables ships in these files. No Audacity project was used. See the [tool notices](../../../../THIRD_PARTY_NOTICES.md), [production register](../../asset-manifest.json) and [source and license checks](../../../../docs/evidence/spec002/source-rights.md).

[The Quiet Bell](../canopy/NOTICE.md) keeps its previous credits and exact MIDI, performances, mix and web file. The rehearsal is a new sequence of short excerpts from the eight room MP3 files. Count the eight pieces once. Stems, the rehearsal and alternate encodings all belong to those pieces.

## The player's ear

| Place | Composition and edit | Bars and pulse | What changes on the way round |
| --- | --- | --- | --- |
| Threshold Customs | [Arrival in Iron](C01/arrival-in-iron.mid) · [events](C01/events.json) | 24 in 4/4, ♩ = 96 | The clerk's reed opens with D–F–A–E. The piston skips its backstroke under a low answer, then the gate opens and the reed climbs. |
| Brass Address Exchange | [Bell Street](C03/bell-street.mid) · [events](C03/events.json) | 32 in 3/4, ♩ = 125 | Two different handbells finish one another's figures above a walking bass. The second takes the downbeat in the middle eight bars. |
| The Seal’s Quay | [Tide of Addresses](C04/tide-of-addresses.mid) · [events](C04/events.json) | 28 in 6/8, ♩ = 100 | A harp rocks across a pair of moorings. A muted horn stretches its tune across four seven-bar phrases. |
| District Dyers | [Warp and Weft](C05/warp-and-weft.mid) · [events](C05/events.json) | 28 in 7/8, ♩ = 125 | Two shuttles trade accents in groups of two and three. A sustained glass chord floats over the short taps. |
| The Root Court | [Weights of Office](C07/weights-of-office.mid) · [events](C07/events.json) | 20 in 4/4, ♩ = 80 | The bassoon turns the horn's answer into its own statement. The low bow holds through the changes in harmony. |
| Spanning Tree Canopy | [The Quiet Bell](../canopy/score/quiet-bell.mid) · [events](../canopy/score/events.json) | 32 in 6/8, ♩ = 120 | Reed, hammers and glass meet above the escapement. The two tray bells for a confirmed reply remain a separate effect. |
| Chain Ferry | [Capstan Round](C10/capstan-round.mid) · [events](C10/events.json) | 36 in 5/8, ♩ = 100 | The oak drum and iron drum swap accents over a moving cable bass. A flute and plucked string take up the round. |
| Hall of Echoes | [Hearing in the Round](C11/hearing-in-the-round.mid) · [events](C11/events.json) | 12 in 3/2, ♩ = 80 | The organ's reply changes notes as it crosses the hall. It comes to rest on a single A, leaving the hearing open. |

## Open and change the music

The seven scores are in [parts.py](parts.py). Each uses eighth-note lengths, explicit rests, note gates and per-part expression. MIDI format 1 and each room's events file keep the parts separate. The event columns are start tick, MIDI pitch, duration in ticks and velocity. The resolution is 480 ticks to a quarter note. Edit the chart for a new arrangement, or edit its exported event list and use the second recipe below. A general MIDI player will approximate voicing. Use the supplied instruments to reproduce these recordings.

[Instruments and acoustics](instruments.py) define the envelopes, synthesis, spatial reflections and seeded reverberation. [The studio](studio.py) renders each room's mechanism or foundation into `works.flac` and its answering voices into `gallery.flac`. Both are stereo 48 kHz, 24-bit PCM. The release of a late note and the reflected sound continue over the bar line. The mix reads both stems back, measures their sum, applies gain and rounds the loudest crests to match the Canopy's music settings. The per-cue trim, input and decoded levels are in [score.json](../score.json).

Run from the repository root with the recorded Python packages and FFmpeg installed. This writes only to a fresh directory and leaves the current recordings untouched.

```sh
export NQ_SCORE_OUTPUT="$(mktemp -d)" PYTHONDONTWRITEBYTECODE=1
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
PY="$PWD/.runtime/media/kokoro-env/bin/python"
A=assets-src/spec002/audio/score
nice -n 12 "$PY" "$A/render.py"
nice -n 12 "$PY" "$A/audition.py"
nice -n 12 "$PY" "$A/listen.py"
nice -n 12 "$PY" docs/evidence/spec002/T122/audit.py --rerender "$NQ_SCORE_OUTPUT"
```

After editing an event file inside that private output directory, render the changed event list with the following commands. An edited cue changes the recording hashes.

```sh
nice -n 12 "$PY" "$A/render.py" --from-events
nice -n 12 "$PY" "$A/audition.py"
```

[Render and catalog](render.py) writes the seven new MIDI files, event lists, stems, masters, MP3 exports, cue register and [compact runtime data](../../../../src/presentation/city-score.json). It reads C09 in place. [Reel assembly](audition.py) reads the exact eight web files, preserves the joins and fades only the outside edges of each nine-second selection. [The listening deck](listen.py) lists all eight pieces. In the source checkout the linked files are already in place. To listen to a separate, newly built deck, mirror the unchanged Canopy MP3 into the same relative location under the new output directory first.

SPDX-License-Identifier: CC-BY-4.0.
