# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build 45 original sound designs. Bind seven existing Canopy recordings unchanged."""
import argparse
from pathlib import Path
import subprocess
import sys

import numpy as np
import soundfile as sf

from arrange import place, gesture
from studio import (BASE, CANOPY, INDEX, PLACEMENTS, PROFILE, RATE, REGISTER, ROOT,
                    load, output, render, sha, write)


def design(row, sound):
    room = int(row['roomId'][-2:])
    fn = place if row['kind'] == 'ambience' else gesture
    score = fn(sound, row['roomId'])
    decay = [0, .52, .78, .66, .31, .55, .28, .94, .21, 0, .44, 1., .64][room]
    seed = 1230000+sum((i+1)*ord(k) for i, k in enumerate(sound))
    score.update(hz=RATE, credit=row['author'], license='CC-BY-4.0',
                 seeds=dict(body=seed, detail=seed+25000),
                 reflections=[[round(ms*.001*(.46+.54*decay), 7), round(amp*decay, 6)]
                              for ms, amp in [(21,.195), (36,.11), (67,.095), (113,.062)]])
    return score


def build(row, from_edits):
    prior = row['roomId'] == 'spec002:C09'
    root = ROOT if prior else output()
    source, master, web = paths = [root/row[key] for key in ('source', 'master', 'export')]
    name = web.stem
    loop = row['kind'] == 'ambience'
    if prior:
        ref = next(t for t in load(ROOT/CANOPY/'masters/render.json')['tracks'] if t['file'] == name)
        assert sha(master) == ref['masterSha256'] == row['sourceSha256']
        assert sha(web) == ref['exportSha256'] == row['exportSha256']
        summary = {k: ref[k] for k in ['frames', 'sourceLevels', 'trimDb', 'decodedLevels']}
        summary['stems'] = [p for p in row['sourceInputs'] if p.endswith('.flac')]
        summary['sourceHashes'] = {p: sha(ROOT/p) for p in row['sourceInputs']}
        caption, caption_id = row['caption'], row['captionId']
    else:
        if not from_edits:
            write(source, design(row, name))
        score = load(source)
        assert score['id'] == name and score['loop'] == loop and score['chamber'] == row['roomId']
        assert score['hz'] == RATE
        summary = render(paths, score, row['kind'])
        caption, caption_id = score['caption'], row['roomId']+'-sound-'+name
    data = {key: row[key] for key in ('assetId', 'kind', 'title', 'roomId', 'use', 'source', 'master',
                                      'export', 'author', 'rights', 'reviewOwner')}
    data.update(summary, channel='effects', loop=loop, trigger='arrival' if loop else name,
                text=caption, captionId=caption_id, sourceSha256=sha(source), masterSha256=sha(master),
                exportSha256=sha(web), bytes=web.stat().st_size, channels=2, hz=RATE, kbps=112,
                notice=str((CANOPY if prior else BASE)/'NOTICE.md'),
                placement='src/presentation/canopy-cues.json' if prior else str(PLACEMENTS))
    print(name, data['decodedLevels'], flush=True)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-edits', action='store_true',
                        help='Keep the edited source JSON in NQ_SOUND_OUTPUT and remix from it.')
    args = parser.parse_args()
    rows = [t for t in load(ROOT/REGISTER)['assets'] if t['batch'] == 'T123']
    tracks = [build(t, args.from_edits) for t in rows]
    runtime = [dict(assetId=t['assetId'], roomId=t['roomId'], exportPath=t['export'],
                    label=t['title'], text=t['text'], captionId=t['captionId'], trigger=t['trigger'])
               for t in tracks if t['placement'] == str(PLACEMENTS)]
    write(output()/PLACEMENTS, runtime)
    scripts = ['arrange.py', 'studio.py', 'render.py']
    index = dict(assignment='158/T123', episodeId='spec002', date='2026-12-12',
                 credit='John Capobianco / Network Quest. Codex-assisted design and local synthesis.',
                 license='CC-BY-4.0 to the extent project-controlled. Original code Apache-2.0.',
                 register=str(REGISTER), registerSha256=sha(ROOT/REGISTER),
                 review='docs/evidence/spec002/T123/verification.md',
                 process='Seeded stereo synthesis on Mac. Editable events and two PCM24 stems per new sound. No samples.',
                 sourceHashes={str(BASE/name): sha(ROOT/BASE/name) for name in scripts},
                 tools=dict(python=sys.version.split()[0], numpy=np.__version__, soundfile=sf.__version__,
                            libsndfile=sf.__libsndfile_version__,
                            ffmpeg=subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0]),
                 profiles=PROFILE, profileColumns=['LUFS target', 'dBTP soft ceiling', 'MP3 kb/s'],
                 audition=str(BASE/'audition.json'), tracks=tracks)
    write(output()/INDEX, index)
    print('Register', sha(output()/INDEX))


if __name__ == '__main__':
    main()
