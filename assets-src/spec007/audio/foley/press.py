# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""Render room sound to NQ_AUDIO_WORK, outside the repository.

  press.py 1 --room W01        render one room (rooms can run side by side)
  press.py 1 --bind            check all rooms, write the mix log and game index
  press.py 1 --bind --install  add the missing files, never replace different bytes

A later part adds its Wnn.py recipes and nothing else. G3 rooms are rendered
again as a check, then keep their issued MP3 byte for byte.
"""
from argparse import ArgumentParser
import importlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
AUDIO = HERE.parent
ROOT = AUDIO.parents[2]
OUT = Path(os.environ['NQ_AUDIO_WORK']).resolve()
if OUT.is_relative_to(ROOT) or ROOT.is_relative_to(OUT):
    raise ValueError('Use a separate temporary directory')
sys.path[:0] = [str(HERE), str(AUDIO)]
import render
from studio import ff, load, sha, write

render.mix.ff = ff
GAME = ROOT/'src/presentation/wilderness/sound'
FIELDS = ('id', 'path', 'bytes', 'sha256', 'frames', 'caption', 'loop', 'event', 'title')


def edition(number):
    rows = [r for r in load(AUDIO.parent/'inventory.json')['assets'] if r['task'] == 'T191' and r['part'] == number]
    assert sorted(r['class'] for r in rows) == ['ambience']*6+['effect']*20
    return rows


def produce(room, rows):
    recipe = importlib.import_module(room)
    clips = []
    for row in rows:
        key = Path(row['target']).stem
        if 'reference' in row:
            issued, = [c for c in load(AUDIO/'reference.json')['rooms'][room]['clips'] if c['id'] == row['id']]
            pcm = render.roomtone(room) if key == 'air' else render.effect(room, key)
            clip = render.render(room, row['class'], key, issued['title'], issued['caption'], issued['event'], pcm)
            assert clip == issued and sha(OUT/clip['master']) == sha(ROOT/row['master'])
            assert sha(ROOT/row['export']) == clip['sha256']
            when = recipe.PLACES.get(key)
        else:
            title, caption, when, make = recipe.CUES[key]
            clip = render.render(room, row['class'], key, title, caption, row['event'], make())
        assert clip['id'] == row['id'] and clip['path'] == row['runtime']
        assert (when is None) == (key == 'air')
        clips.append(dict(clip, when=when, source=row['source'], sourceSha256=sha(ROOT/row['source'])))
    names = recipe.CUES if hasattr(recipe, 'CUES') else {'air': None, **recipe.PLACES}
    assert list(names) == [Path(r['target']).stem for r in rows], room
    write(OUT/f'rooms/{room}.json', clips)


def bind(number, rows, install):
    clips = [c for room in dict.fromkeys(r['roomId'][-3:] for r in rows) for c in load(OUT/f'rooms/{room}.json')]
    records, cues, files = [], [], []
    for row, clip in zip(rows, clips, strict=True):
        assert clip['id'] == row['id'] and clip['sourceSha256'] == sha(ROOT/row['source'])
        assert sha(OUT/clip['file']) == clip['sha256'] and sha(OUT/clip['master']) == clip['masterSha256']
        cue = {k: clip[k] for k in FIELDS}
        cue.update(roomId=row['roomId'], group=clip['group'], **({'when': clip['when']} if clip['when'] else {}))
        cues.append(cue)
        record = dict(clip, export=row['export'], target=row['target'])
        del record['file']
        records.append(record)
        if 'reference' not in row:
            files.append((OUT/clip['master'], ROOT/row['master']))
        files.append((ROOT/row['export'] if 'reference' in row else OUT/clip['file'], ROOT/row['target']))
    for key in ('id', 'path', 'sha256', 'title', 'caption'):
        assert len({c[key] for c in cues}) == len(cues), key
    log, index = f'mix-{number}.json', f'rooms-{number}.json'
    write(OUT/log, dict(
        copyright='Copyright 2026 John Capobianco. CC BY 4.0 to the extent controlled.',
        tools=dict(python=sys.version.split()[0], numpy=np.__version__, soundfile=sf.__version__,
                   libsndfile=sf.__libsndfile_version__,
                   ffmpeg=subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0]),
        benchSha256=sha(HERE/'bench.py'),
        profile={k: render.mix.PROFILE[k] for k in ('ambience', 'effect')}, clips=records))
    write(OUT/index, cues)
    print('Bound', len(cues), 'cues')
    if install:
        files += [(OUT/log, HERE/log), (OUT/index, GAME/index)]
        for src, dst in files:
            if dst.exists() and sha(src) != sha(dst):
                raise ValueError(f'Preserve existing {dst}')
        for src, dst in files:
            dst.parent.mkdir(parents=True, exist_ok=True)
            if not dst.exists():
                shutil.copyfile(src, dst)
        print('Installed', len(files), 'verified paths')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('part', type=int, choices=(1, 2, 3, 4))
    parser.add_argument('--room', nargs='+')
    parser.add_argument('--bind', action='store_true')
    parser.add_argument('--install', action='store_true')
    args = parser.parse_args()
    if args.install and not args.bind:
        parser.error('--install needs --bind')
    rows = edition(args.part)
    homes = list(dict.fromkeys(r['roomId'][-3:] for r in rows))
    for room in (args.room or ([] if args.bind else homes)):
        if room not in homes:
            parser.error(room+' is in another part')
        produce(room, [r for r in rows if r['roomId'].endswith(room)])
    if args.bind:
        bind(args.part, rows, args.install)
