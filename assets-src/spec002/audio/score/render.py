# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Render seven placements. Reference C09 in place and retain its exact identity."""
import argparse
from pathlib import Path
import subprocess
import sys

import numpy as np
import soundfile as sf

from parts import SCORES
from studio import (ROOT, OUT, BASE, CANOPY, REGISTER, INDEX, PLACEMENTS, PROFILE,
                    RATE, load, write, sha, sequence, render)


def catalog():
    allocated = [row for row in load(ROOT/REGISTER)['assets'] if row['kind'] == 'music']
    assert {row['roomId'][8:] for row in allocated} == set(SCORES) | {'C09'}
    return sorted(allocated, key=lambda row: row['roomId'])


def build(record, events_only=False):
    room = record['roomId'][8:]
    prior = room == 'C09'
    target = ROOT if prior else OUT
    source, master, web = [target/record[key] for key in ('source', 'master', 'export')]
    if prior:
        metadata = load(ROOT/CANOPY/'masters/render.json')['tracks'][0]
        assert sha(master) == record['sourceSha256'] == metadata['masterSha256']
        assert sha(web) == record['exportSha256'] == metadata['exportSha256']
        events = CANOPY/'score/events.json'
        seq = load(ROOT/events)
        mid = CANOPY/'score/quiet-bell.mid'
        summary = {key: metadata[key] for key in ('frames', 'trimDb', 'sourceLevels', 'decodedLevels')}
        summary['stems'] = [str(CANOPY/'score'/(stem['stem']+'.flac')) for stem in metadata['stems']]
        caption, caption_id = record['caption'], record['captionId']
        inputs = list(map(Path, record['sourceInputs']))
        approved = load(ROOT/CANOPY/'manifest.json')['sourceHashes']
        for path in inputs:
            assert sha(ROOT/path) == approved[str(path.relative_to(CANOPY))]
    else:
        score = SCORES[room]()
        mid = Path(record['source'])
        events = mid.with_name('events.json')
        if not events_only:
            write(target/events, sequence(score, record['title']), compact=True)
        seq = load(target/events)
        summary = render(room, seq, source, master, web)
        caption = score.caption
        caption_id = record['roomId']+'-sound-'+web.stem
        inputs = [events, mid, *map(Path, summary['stems'])]
    data = {key: record[key] for key in ('assetId', 'title', 'roomId', 'use', 'author',
                                          'rights', 'source', 'master', 'export')}
    data.update(summary, channel='music', loop=True, trigger='arrival', captionId=caption_id,
                text=caption, meter=seq['meter'], quarterBpm=seq['quarterBpm'], bars=seq['bars'],
                notes=sum(len(t['notes']) for t in seq['tracks']), midi=str(mid), events=str(events),
                sourceSha256=sha(source), masterSha256=sha(master), exportSha256=sha(web),
                bytes=web.stat().st_size, channels=2, hz=RATE, kbps=PROFILE['kbps'],
                sourceHashes={str(path): sha(target/path) for path in inputs},
                notice=str((CANOPY if prior else BASE)/'NOTICE.md'),
                placement='src/presentation/canopy-cues.json' if prior else str(PLACEMENTS))
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-events', action='store_true',
                        help='Use edited events.json files under NQ_SCORE_OUTPUT, preserving those edits.')
    args = parser.parse_args()
    tracks = [build(row, args.from_events) for row in catalog()]
    runtime = [dict(assetId=t['assetId'], roomId=t['roomId'], exportPath=t['export'],
                    label=t['title'], text=t['text'], captionId=t['captionId'])
               for t in tracks if t['placement'] == str(PLACEMENTS)]
    write(OUT/PLACEMENTS, runtime)
    scripts = ['parts.py', 'instruments.py', 'studio.py', 'render.py', 'audition.py']
    index = dict(assignment='116/T122', episodeId='spec002', date='2026-12-12',
                 credit='John Capobianco / Network Quest. Codex-assisted composition and local synthesis.',
                 license='CC-BY-4.0 to the extent project-controlled. Original code Apache-2.0.',
                 review='docs/evidence/spec002/T122/verification.md',
                 register=str(REGISTER), registerSha256=sha(ROOT/REGISTER),
                 process='Original MIDI and editable events, local synthesis, two stems, PCM24 FLAC, MP3.',
                 sourceHashes={str(BASE/name): sha(ROOT/BASE/name) for name in scripts},
                 tools=dict(python=sys.version.split()[0], numpy=np.__version__, soundfile=sf.__version__,
                            libsndfile=sf.__libsndfile_version__,
                            ffmpeg=subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0]),
                 musicProfile=PROFILE, audition=str(BASE/'audition.json'), tracks=tracks)
    write(OUT/INDEX, index)
    print('Register', sha(OUT/INDEX))


if __name__ == '__main__':
    main()
