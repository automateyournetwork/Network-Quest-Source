# The Hall and the lagoon

[Audition register](reference.json) · [Technical readback and listening notes](../../../docs/evidence/spec007/T091/verification.md) · [Build the local listening desk](../../../docs/evidence/spec007/T091/desk.mjs)

**Credit John Capobianco / Network Quest and contributors.** Copyright 2026 John Capobianco. Original writing, compositions, MIDI, sounds, edits and recordings are offered under [CC BY 4.0](../../../LICENSE-ASSETS) to the extent the project controls those rights. Retain the applicable credits, source and license and identify changes. Code uses [Apache-2.0](../../../LICENSE). Production tools and model files keep their own terms. No exclusive rights over generated material are claimed.

## Two manuscripts

**W05 · A Question of Pie.** A small brass horn interrupts the clerk with a pickup. The reed borrows that question eight bars later. The middle eight take the case into B-flat before both witnesses try to speak at once. The little walnut taps keep missing the last measure of the phrase. Listen for the reed below the horn at the very end. 32 bars of 3/4 at 100 quarter notes per minute. [MIDI](scores/W05/score.mid) · [Notes](scores/W05/events.json) · [Rhythm](scores/W05/floor.flac) · [Witnesses](scores/W05/witnesses.flac) · [Master](masters/W05/pie.flac)

**W21 · Dominion Suite, Small Lights in Deep Water.** Three movements share a bass that travels under the pier. In *Surface* the high notes carry a flicker of G-sharp above D. In *Below the listening shoal* the melody sinks an octave. A broken harp and pitched bubbles pull six beats into pairs, then the harmony drops to G natural. In *Two signatures* the opening returns with the low breath still there. 32 bars of 6/8 at 80 quarter notes per minute. The movement starts are 0, 18 and 54 seconds. [MIDI](scores/W21/score.mid) · [Notes](scores/W21/events.json) · [Tide](scores/W21/tide.flac) · [Lights](scores/W21/lights.flac) · [Master](masters/W21/small-lights.flac)

Codex composed these original pieces for Network Quest and wrote the instrument and foley synthesis. Numerical synthesis ran on the local production Mac. No archival game sounds, sound fonts, recordings from performers, sample libraries, third-party music, cloning or music model were used. The Sound Blaster influence is in the FM attacks, short voices and small ensembles. GM programs in the MIDI files are hints for an editor. The synthesis code defines the actual sounds.

The editable [score](book.py) uses eighth-note units, explicit rests, accents, voicings, per-part gain and pan. The [workshop](workshop.py) supplies the patches and sound design. Releases and diffuse echoes of the last bar wrap into the opening. The ambience uses independent, periodic bands of air or water and foley. Every effect can be edited by its file stem. The [mix](render.py) writes each original take, stem mix or effect to a 48 kHz PCM24 FLAC master and a separate MP3 audition export. The score uses the project's earlier [notation](../../spec002/audio/score/parts.py) and [MIDI writer](../../spec002/audio/score/studio.py). Mixing uses the original [Canopy meters](../../spec002/audio/canopy/mix.py) and [voice edit](../../spec002/audio/voices/reel.py). The scores and takes are new. No Audacity session was used.

## Selected speech

The [Hall](../../../content/spec007/dialogue/W05.json) and [lantern](../../../content/spec007/dialogue/W21.json) scripts select seven readings apiece. Each retains its speaker, exact print caption and separate spoken diction. [Casting](voices.json) lists the four-voice blend, pace and pitch for each character. The ARP Seal keeps her [Iron City settings](../../spec002/audio/voices/cast.json). No Iron City recording was copied. Local [CPU generation](record.py) produced [fourteen original takes](auditions/generation.json) and [two alternate readings](pickups/generation.json). Only the alternate of the last line about the IPv6 next hop is selected. Keep the first take for comparison. The other alternate earns no count.

Generation used Kokoro 0.9.4 with hexgrad/Kokoro-82M v1.0 at revision `f3ff3571791e39611d31c381e3a41a3af07b4987`. The local pins and retained rights records were checked before synthesis. The [archived notice](../../audio/auditions/rights/NOTICE.md), [model card](../../audio/auditions/rights/kokoro-model-card.md), [voice list](../../audio/auditions/rights/kokoro-voices.md), [retrievals](../../audio/auditions/rights/retrievals.json) and [tool notices](../../../THIRD_PARTY_NOTICES.md) distinguish Apache-2.0 code and model terms from generated output. The publisher credits Koniwa and SIWIS. Its training statements supply no individual consent records. Preserve the upstream terms and the limits of that evidence. Kokoro, Misaki, spaCy, eSpeak NG preprocessing, torch, NumPy, SoundFile and FFmpeg are production tools. The local Whisper diagnostic produced text only. No runtime model, microphone, voice imitation or online provider is involved.

## Make a private edit

Use the pinned tools and [full reproduction sequence](../../../docs/evidence/spec007/T091/verification.md#reproduce). Work in a new directory. To change notes directly, copy the two scores there, edit an events file and run the following from the project root. Each row holds start tick, MIDI pitch, duration in ticks and velocity. Each quarter contains 480 ticks. The script writes the new MIDI file as well as the rendered music and unmodified sound scenes. Omit `--from-events` to compile the written chart again.

```sh
A=assets-src/spec007/audio
export NQ_AUDIO_WORK="$(mktemp -d /private/tmp/nq-score.XXXXXXXX)"
cp -R "$A/scores" "$NQ_AUDIO_WORK/"
# Edit the copied events.json files before rendering.
.runtime/media/kokoro-env/bin/python -IB "$A/render.py" --from-events
```

The register's `file` is relative to this source directory. Its `path` is the in-memory lookup key for the isolated review build. These clips stay outside the public tree. The script, takes, MP3 copies, layers, MIDI, listening desk and two exercises are different views of the same candidate. Listening and any production use are pending. No other episode’s decision applies here.

SPDX-License-Identifier: CC-BY-4.0.
