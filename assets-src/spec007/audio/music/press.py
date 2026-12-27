# Copyright 2026 John Capobianco. Code Apache-2.0. Original scores CC-BY-4.0.
"""Render the selected book to NQ_AUDIO_WORK, outside the repository.
Use --from-events for local edits. Never write the issued G3 source.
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
from studio import ff, load, midi, sequence, sha, write
from orchestra import stems

# T091's limiter, encoder, meter and reader run under the score workshop's
# one-CPU FFmpeg wrapper. All output goes to the selected folder.
render.mix.ff = ff


def edition(number):
    all_rows = load(AUDIO.parent/'inventory.json')['assets']
    rows = [r for r in all_rows if r['task']=='T190' and r['part']==number]
    assert len(rows)==8
    return rows


def produce(item, chart, notes, from_events):
    home, key = item['roomId'][-3:], Path(item['target']).stem
    if 'reference' in item:
        # Recompile the original score and verify the issued copy before
        # selecting that exact MP3. Never depend on a substitute encode.
        clip = render.score(home, True)
        issued = load(AUDIO/'reference.json')['rooms'][home]['clips'][0]
        assert issued == clip and sha(ROOT/item['export']) == clip['sha256']
        assert clip['id']==item['id']
        for path in [clip[k] for k in ['events','midi','master','file']] + [s['file'] for s in clip['stems']]:
            assert sha(OUT/path)==sha(AUDIO/path)
        return clip

    folder = OUT/'scores'/home/key
    folder.mkdir(parents=True, exist_ok=True)
    events = folder/'events.json'
    manuscript = getattr(chart, key.replace('-','_'))()
    if not from_events:
        write(events, sequence(manuscript, item['title']), compact=True)
    score = load(events)
    assert score['name']==item['title']
    for part in score['tracks']:
        released = {}
        for at, pitch, length, velocity in sorted(part['notes']):
            if released.get(pitch, 0)>at:
                raise ValueError((part['name'],'restrike before note off',at,pitch))
            released[pitch] = at+length
    edited = folder/'score.mid'
    edited.write_bytes(midi(score))
    tracks = []
    mix = notes.get('space', {})
    for name, samples in stems(score, **mix):
        assert name.isascii() and name.isalpha() and np.max(np.abs(samples))<1
        path = folder/(name+'.flac')
        sf.write(path,samples,render.RATE,subtype='PCM_24')
        tracks.append({'file':str(path.relative_to(OUT)),'sha256':sha(path)})
    pcm = sum(sf.read(OUT/t['file'])[0] for t in tracks)
    clip = render.render(home, 'music', key, score['name'], manuscript.caption, notes.get('event','room'), pcm,
                         midi=str(edited.relative_to(OUT)), midiSha256=sha(edited),
                         events=str(events.relative_to(OUT)), eventsSha256=sha(events), stems=tracks)
    clip['loop'] = mix.get('loop',True)
    return clip


def main(number, from_events, selected, install):
    chart = importlib.import_module({1:'borderlands',2:'highways'}[number])
    notes = load(HERE/f'notes-{number}.json')
    clips, cues = [], []
    rows = edition(number)
    if not selected:
        assert set(notes)=={Path(r['target']).stem for r in rows}
    for row in rows:
        key = Path(row['target']).stem
        if selected and key not in selected:
            continue
        clip = produce(row, chart, notes[key], from_events)
        assert clip['path']==row['runtime'] and clip['id']==row['id']
        assert clip['channels']==2 and clip['hz']==48000 and clip['frames']%1152==0
        cue = {k:clip[k] for k in ('id','path','bytes','sha256','frames','caption','loop','event')}
        cue.update(title=row['title'],roomIds=row['roomIds'])
        cues.append(cue)
        clips.append(clip)
    if selected:
        assert len(selected)==len(clips)
        return
    assert len({c['sha256'] for c in clips})==8
    # The T091 renderer writes transient web/ files in scratch. Persist
    # the real registered destinations instead, including G3's private copy.
    records = []
    for row, clip in zip(rows, clips):
        record = dict(clip, export=row['export'], target=row['target'])
        del record['file']
        records.append(record)
    report = dict(copyright='Copyright 2026 John Capobianco. CC BY 4.0 to the extent controlled.',
                  tools=dict(python=sys.version.split()[0], numpy=np.__version__, soundfile=sf.__version__,
                             libsndfile=sf.__libsndfile_version__, ffmpeg=subprocess.check_output(
                                 ['ffmpeg','-version'],text=True).splitlines()[0]),
                  musicProfile=render.mix.PROFILE['music'], clips=records)
    log, bindings = f'mix-{number}.json', f'cues-{number}.json'
    write(OUT/log,report)
    write(OUT/bindings,cues)
    if install:
        assert not from_events
        files = [(OUT/log,HERE/log),(OUT/bindings,ROOT/'src/presentation/wilderness/music'/bindings)]
        for row, clip in zip(rows,clips):
            if 'reference' in row:
                files.append((ROOT/row['export'],ROOT/row['target']))
            else:
                for path in [clip[k] for k in ('events','midi','master')] + [s['file'] for s in clip['stems']]:
                    files.append((OUT/path,AUDIO/path))
                files.append((OUT/clip['file'],ROOT/row['target']))
        for src,dst in files:
            if dst.exists() and sha(src)!=sha(dst): raise ValueError(f'Preserve existing {dst}')
        for src,dst in files:
            dst.parent.mkdir(parents=True,exist_ok=True)
            if not dst.exists(): shutil.copyfile(src,dst)
        print('Installed',len(files),'verified paths')


if __name__=='__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('part', type=int, choices=(1,2))
    parser.add_argument('--only', nargs='+')
    parser.add_argument('--from-events', action='store_true')
    parser.add_argument('--install', action='store_true')
    args = parser.parse_args()
    if args.install and (args.only or args.from_events):
        parser.error('Use a complete book for first installation')
    main(args.part, args.from_events, args.only, args.install)
