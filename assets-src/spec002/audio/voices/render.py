# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Restore the lossless masters, browser renditions and full cast reel offline."""
import json
import subprocess
import sys

import numpy as np
import soundfile as sf
from reel import ROOT, BASE, OUT, RATE, mix, save, master, encode, assemble

GAME = OUT/'web'
SOURCE = OUT/'takes'
CANOPY = BASE.parent/'canopy'
SCRIPT = ROOT/'src/ui/station-lines.json'
MANIFEST = ROOT/'assets-src/spec002/asset-manifest.json'


def read(file):
    return json.loads(file.read_text())


def render():
    takes = read(SOURCE/'generation.json')
    assert takes['castSha256']==mix.sha(BASE/'cast.json')
    assert len(takes['takes'])==52
    results = []
    for take in takes['takes']:
        name = take['name']
        raw = SOURCE/(name+'.wav')
        assert mix.sha(raw)==take['rawSha256']
        samples, edits = master(raw, take['pitch'])
        # Keep the MP3 and the lossless edit frame-identical. At 48 kHz
        # LAME rounds a very short final remainder up to 47 samples.
        # Finish each new edit with silence to a complete MP3 frame.
        edits['tailPadFrames48k'] = (-len(samples)) % 1152
        samples = np.pad(samples, ((0, edits['tailPadFrames48k']), (0, 0)))
        copy = raw.with_suffix('.flac')
        sf.write(copy, samples, RATE, subtype='PCM_24')
        levels, rate = sf.read(copy, dtype='float32', always_2d=True)
        assert rate == RATE
        web = GAME/(name+'.mp3')
        web.parent.mkdir(parents=True, exist_ok=True)
        details = encode(web, levels, 80)
        result = dict(name=name, masterSha256=mix.sha(copy), masterBytes=copy.stat().st_size,
                      rawSha256=mix.sha(raw), edits=edits, export=details)
        print(name, details['levels'], flush=True)
        results.append(result)
    save(SOURCE/'render.json', dict(python=sys.version.split()[0], numpy=np.__version__,
         soundfile=sf.__version__, ffmpeg=subprocess.check_output(['ffmpeg','-version'],text=True).splitlines()[0],
         master='48 kHz mono FLAC PCM24', tracks=results))


def collect():
    records = read(SOURCE/'generation.json')['takes']
    rendered = read(SOURCE/'render.json')['tracks']
    script = read(SCRIPT)
    canopy = read(CANOPY/'masters/render.json')['tracks']
    fixed = read(ROOT/'src/presentation/canopy-cues.json')
    originals = read(CANOPY/'takes/generation.json')['takes']
    rows = [r for r in read(MANIFEST)['assets'] if r['batch']=='T124']
    takes, entries, sequence = [], [], []
    for row in sorted(rows,key=lambda r:r['roomId']):
        room = row['roomId'][-3:]
        common = {k:row[k] for k in ('assetId','roomId','title','speaker','use','source','master','export','rights','reviewOwner')}
        if room=='C09':
            data = next(t for t in canopy if t['export']==row['export'])
            cue = next(c for c in fixed if c['assetId']==row['assetId'])
            origin = next(t for t in originals if t['lineId']==row['captionId'])
            assert cue['captionId']==row['captionId'] and cue['text']==row['caption']==origin['caption']
            assert data['exportSha256']==row['exportSha256'] and data['masterSha256']==row['sourceSha256']
            raw = CANOPY/origin['path']
            assert mix.sha(raw)==origin['sha256']
            path = ROOT/row['export']
            item = dict(common, captionId=origin['lineId'], caption=origin['caption'], raw=str(raw.relative_to(ROOT)),
                        rawSha256=origin['sha256'], masterSha256=data['masterSha256'], exportSha256=data['exportSha256'],
                        bytes=data['bytes'], frames=data['frames'], levels=data['decodedLevels'], inCanopyMix=row['inListeningMix'],
                        generation='assets-src/spec002/audio/canopy/takes/generation.json', event=origin['eventId'],
                        edits='assets-src/spec002/audio/canopy/masters/render.json', script='content/spec002/dialogue/canopy.json')
        else:
            record = next(t for t in records if t['assetId']==row['assetId'])
            name = record['name']
            data = next(t for t in rendered if t['name']==name)
            cue = next(c for c in script if c['key']==name)
            assert cue['caption']==record['caption'] and cue['speaker']==record['speaker']==row['speaker']
            path=GAME/(name+'.mp3')
            details = data['export']
            item = dict(common, captionId=record['captionId'], caption=record['caption'], raw=row['source'],
                        rawSha256=record['rawSha256'], masterSha256=data['masterSha256'], exportSha256=details['sha256'],
                        bytes=details['bytes'], frames=details['frames'], levels=details['levels'],
                        generation='assets-src/spec002/audio/voices/generation.json', event=name,
                        edits='assets-src/spec002/audio/voices/render.json', script='src/ui/station-lines.json')
            takes.append(dict(cue, roomId=row['roomId'], assetId=row['assetId'], path=row['export'].removeprefix('public/')))
        assert mix.sha(path)==item['exportSha256']
        audio=mix.read(path,1)
        assert len(audio)==item['frames']
        sequence.append((dict(room=room, speaker=item['speaker'], title=item['title'], caption=item['caption'],
                              assetId=item['assetId'], input=item['export'], sha256=item['exportSha256']), audio))
        entries.append(item)
    assert len(takes)==52 and len(entries)==60
    for name in ('captionId','caption','rawSha256','masterSha256','exportSha256'):
        assert len({t[name] for t in entries}) == 60
    save(OUT/'station-takes.json', takes)
    (OUT/'company').mkdir(exist_ok=True)
    assemble('company',sequence)
    save(OUT/'voices.json',dict(task='T124', episode='spec002', credit='John Capobianco / Network Quest and contributors',
         license='CC-BY-4.0 to the extent controlled by the project', terms='assets-src/spec002/audio/voices/NOTICE.md',
         registerSha256=mix.sha(MANIFEST), scriptSha256=mix.sha(SCRIPT), castSha256=mix.sha(BASE/'cast.json'),
         reviewRecord='docs/evidence/spec002/T124/verification.md', hz=RATE, channels=1,
         reel='assets-src/spec002/audio/voices/company/reel.mp3', reelSha256=mix.sha(OUT/'company/reel.mp3'),
         player='assets-src/spec002/audio/voices/company/listen.html', cues='assets-src/spec002/audio/voices/company/cues.json',
         count=len(entries), recordings=entries))


if __name__=='__main__':
    render()
    collect()
