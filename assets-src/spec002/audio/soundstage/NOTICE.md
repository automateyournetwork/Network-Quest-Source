# A working day in Iron City

[Local listening desk](listen.html) · [104-second reel](audition.mp3) · [Cue sheet](audition.json) · [Sound register](../ambience-effects.json) · [Reproduction and listening record](../../../../docs/evidence/spec002/T123/verification.md)

Credit **John Capobianco / Network Quest**, 2026. The writing, sound designs, stems, masters, encodes and listening reel are offered under [CC BY 4.0](../../../../LICENSE-ASSETS) for the rights the project controls. Commercial distribution, editing and reuse are permitted with attribution, a license link and an indication of changes. The original software is [Apache-2.0](../../../../LICENSE). No exclusive claim is made to generated material.

Codex designed the events and wrote the synthesis programs under project direction. The project Mac generated the stereo signals locally on December 12, 2026. No recording of a person, external sample, sound font, third-party score, hosted generator, model, training set or Audacity session was used in these designs. The retained [Canopy recordings](../canopy/NOTICE.md) keep their original credits, native sources and file identities. The reel uses only these project recordings. NumPy, SoundFile, libsndfile and FFmpeg with its MP3 encoder are production tools with their own terms. The game distributes the exported audio. See [source rights](../../../../docs/evidence/spec002/source-rights.md), [tool notices](../../../../THIRD_PARTY_NOTICES.md), the [frozen allocations](../../asset-manifest.json) and the [dated register](../ambience-effects.json) for the applicable terms, authors, file paths, tool versions and hashes.

## Listen along the route

The listening desk starts paused. The long recording visits all twelve rooms. Each room starts two seconds before the recorded ambience turns over. The first effect sounds 225 ms after the turn. Remaining effects enter two seconds apart at their original level. A quiet fade at each end joins one room to the next. Select any individual sound to hear the whole game file, or start three seconds before a loop turns. Neither the excerpts nor alternate encodings add to the count.

| Room | What carries through the turn | What the player does |
| --- | --- | --- |
| C01 | Queue murmur and gate bellows | Fit a working connection, roll out the NQ strip and open a stamped handover. |
| C02 | Stack draught and a distant hammer | Seat the strip, send a nicked copy into the basket and press an intact letter. |
| C03 | Gallery ropes and suspended bells | Receive a frame, follow a source to another port and step the clock. |
| C04 | Water and buoy cable | Ask across the quay, wait out a missing reply or stamp an addressed letter. |
| C05 | Vat steam and wet cloth | Swap assignments, move the lead into the office socket and open the phone bench. |
| C06 | Wind in the truss and shifting sleepers | Step beside a tag as it is punched, peeled or stopped at a closed gate. |
| C07 | Papers under the high dome | Unroll a received report, weigh bridge IDs and match the two terminals on a signed order. |
| C08 | Swifts, gusts and loose vanes | Read beacons, check the register and read the patch policy. |
| C09 | Wind over the viaduct | Walk, pin a prediction, follow a loss, wait for convergence and trace the probe and its reply. |
| C10 | Engine and mooring lines | Inspect a down member, watch a qualifying crossing and open the optical ticket. |
| C11 | Footfalls reflected from the gallery | Inspect address and job papers, retest a repaired jack and close the file after confirmation. |
| C12 | Air in mail slots and shifting canvas | Look at the turning sign, open the notebook after judgment and file the handover. |

## Edit and reproduce

[Arrangements](arrange.py) set the modes of oak, brass, iron and glass, the motion of air and the timing and position of each event. In the room JSON, start and duration are seconds, frequency is in hertz and pan runs from left at −1 to right at +1. The two seeded layers retain independent edits. [The studio](studio.py) writes stereo **48 kHz, 24-bit** body and detail stems, reads those lossless signals back and makes the master. The mixer adjusts the sum, limits peaks and checks the decoded 112 kb/s MP3 against the ceiling for its kind. The register retains actual input levels, trims and decoded measurements. The ambience uses a periodic waveform and complete MP3 frames. Reflections wrap through each turn.

From the repository root, use Python 3.12.12, NumPy 2.5.5, SoundFile 0.14.0, libsndfile 1.2.2 and FFmpeg 9.0.1. Each job writes to a private directory. The independent audit compares the resulting 230 files with the source checkout.

```sh
export NQ_SOUND_OUTPUT="$(mktemp -d)" PYTHONDONTWRITEBYTECODE=1
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
PY="$PWD/.runtime/media/kokoro-env/bin/python"
A=assets-src/spec002/audio/soundstage
nice -n 12 "$PY" "$A/render.py"
nice -n 12 "$PY" "$A/audition.py"
nice -n 12 "$PY" "$A/listen.py"
nice -n 12 "$PY" docs/evidence/spec002/T123/audit.py --rerender "$NQ_SOUND_OUTPUT"
```

To change a design, edit the generated event JSON in the temporary directory. Run the following steps in the same shell. The new hashes will differ from the approved source. The builder reads the Canopy's seven original sounds in place. To play the rebuilt desk in the separate directory, copy those unchanged MP3s into the matching directory there.

```sh
nice -n 12 "$PY" "$A/render.py" --from-edits
nice -n 12 "$PY" "$A/audition.py"
nice -n 12 "$PY" "$A/listen.py"
mkdir -p "$NQ_SOUND_OUTPUT/public/assets/spec002/audio"
cp -R public/assets/spec002/audio/canopy "$NQ_SOUND_OUTPUT/public/assets/spec002/audio/"
```

SPDX-License-Identifier: CC-BY-4.0
