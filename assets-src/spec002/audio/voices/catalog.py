# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Bind render.py's session output to the actual staged source and player files."""
from hashlib import sha256
import json
import os
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parents[3]
TEMP = Path(os.environ['NQ_CAST_OUTPUT']).resolve()
SHEET = 'assets-src/spec002/asset-manifest.json'
VOICES = 'assets-src/spec002/audio/voices/'
CANOPY = 'assets-src/spec002/audio/canopy/'
REVIEW = 'docs/evidence/spec002/T124/'
DAY = '2026-12-13'


def read(file):
    return json.loads((ROOT/file).read_text())


def digest(file):
    return sha256((ROOT/file).read_bytes()).hexdigest()


def catalog():
    cut = read(TEMP/'voices.json')
    slots = {r['assetId']:r for r in read(SHEET)['assets'] if r['batch']=='T124'}
    assert cut['count']==len(slots)==60
    assert cut['registerSha256']==digest(SHEET)
    assert cut['scriptSha256']==digest('src/ui/station-lines.json')
    assert cut['castSha256']==digest(VOICES+'cast.json')
    assert cut['reelSha256']==digest(cut['reel'])
    cues = read(cut['cues'])
    assert cut['reelSha256']==cues['sha256'] and len(cues['cues'])==60
    profile = read(VOICES+'generation.json')
    auditions = read(VOICES+'audition/generation.json')
    assert cut['castSha256']==profile['castSha256']==auditions['castSha256']
    assert profile['files']==auditions['files']
    assert digest(VOICES+'audition/reel.mp3')==read(VOICES+'delivery.json')['auditionSha256']
    rendered = read(VOICES+'render.json')
    identity = ['assetId','roomId','title','speaker','source','master','export','use','rights','reviewOwner']
    sources = [VOICES+name for name in ['session.py','cast.json','delivery.json','phonemes.json',
        'reel.py','render.py','catalog.py','transcribe.py','player.html.in','company-player.html.in','generation.json','render.json',
        'NOTICE.md','audition/generation.json','audition/cues.json','audition/reel.mp3']]
    sources.extend(CANOPY+name for name in ['mix.py','diction.py','speak.py','cast.json','NOTICE.md',
        'takes/generation.json','masters/render.json'])
    sources.extend(['src/ui/station-lines.json','src/presentation/station-takes.json',
        'src/presentation/canopy-cues.json','content/spec002/dialogue/canopy.json'])
    sources.extend('assets-src/audio/auditions/rights/'+name for name in ['NOTICE.md','retrievals.json',
        'kokoro-code-license.txt','kokoro-model-card.md','kokoro-voices.md'])
    attempts = read(VOICES+'retakes.json')['takes']
    sources.extend([VOICES+'retakes.json',VOICES+'retake.py'])
    for r in attempts:
        path = VOICES+r['path']
        assert digest(path)==r['job']['rawSha256']
        if not r['selected']:
            sources.append(path)
    tracks=[]
    for row,cue in zip(cut['recordings'],cues['cues'],strict=True):
        slot = slots.pop(row['assetId'])
        assert all(slot[k]==row[k] for k in identity)
        assert all(row[k]==cue[k] for k in ('assetId','title','speaker','caption'))
        assert row['export']==cue['input'] and row['exportSha256']==cue['sha256']
        assert row['bytes']==(ROOT/row['export']).stat().st_size
        for name in ['raw','master','export']:
            assert digest(row[name])==row[name+'Sha256']
        old = row['roomId']=='spec002:C09'
        take = next(t for t in read(row['generation'])['takes'] if
                    t.get('eventId' if old else 'name')==row['event'])
        assert take['caption']==row['caption']
        turns = 'src/presentation/'+('canopy-cues' if old else 'station-takes')+'.json'
        line = next(c for c in read(turns) if c['assetId']==row['assetId'])
        if old:
            assert line['text']==row['caption'] and line['captionId']==row['captionId']
            assert line['speaker']==take['speaker']
            assert row['export'].endswith('/'+line['file']+'.mp3')
        else:
            assert line['caption']==row['caption'] and line['key']==take['name']
            assert line['speaker']==take['speaker']==row['speaker']
            assert row['export']=='public/'+line['path']
        inputs=[row['script'], row['raw'], row['generation'], row['edits'],
                (CANOPY if old else VOICES)+'cast.json', CANOPY+'mix.py']
        if old:
            inputs.append(CANOPY+'speak.py')
        else:
            inputs.extend(VOICES+name for name in ['session.py','delivery.json','reel.py','render.py'])
            chosen = [r for r in attempts if r['selected'] and r['job']['name']==take['name']]
            if chosen:
                assert len(chosen)==1 and chosen[0]['job']==take
                assert chosen[0]['diagnostic']['webSha256']==row['exportSha256']
                assert chosen[0]['diagnostic']['masterSha256']==row['masterSha256']
                inputs.extend([VOICES+'retake.py',VOICES+'retakes.json'])
        tracks.append(dict(row, kind='voice', author=slot['author'], channel='voice', loop=False,
            trigger='canopy-line' if old else 'station-voice', placement=turns,
            date='2026-12-12' if old else DAY, notice=(CANOPY if old else VOICES)+'NOTICE.md',
            hz=48000,channels=1,kbps=80, captionSha256=take['captionSha256'], delivery=take['delivery'],
            sourceSha256=digest(row['source']),sourceHashes={i:digest(i) for i in inputs},
            rawBytes=(ROOT/row['raw']).stat().st_size,masterBytes=(ROOT/row['master']).stat().st_size,
            cue=cue['number'], at=cue['at']))
    assert not slots and sum(t['date']==DAY for t in tracks)==52
    assert len(set(t['speaker'] for t in tracks))==25
    for key in ['assetId','captionId','captionSha256','rawSha256','sourceSha256','masterSha256','exportSha256']:
        assert len(set(t[key] for t in tracks))==60, key
    data = dict(assignment='160/T124',episodeId='spec002',date=DAY,register=SHEET,
        registerSha256=digest(SHEET),credit='John Capobianco / Network Quest. Codex-assisted scripts, casting and offline production.',
        license='CC-BY-4.0 to the extent project-controlled. Original code Apache-2.0.',notice=VOICES+'NOTICE.md',
        process='Local Kokoro from original scripts, float WAV, mono PCM24 FLAC and 80 kb/s MP3. Eight Canopy takes retained.',
        review=REVIEW+'performances.md',casting=REVIEW+'cast-review.md#owner-casting-decision',
        audition=VOICES+'audition/reel.mp3',auditionSha256=digest(VOICES+'audition/reel.mp3'),
        model=profile['model'],revision=profile['revision'], tools={**profile['toolVersions'],
            **{key:rendered[key] for key in ('python','ffmpeg','numpy','soundfile')}},
        sourceHashes={i:digest(i) for i in sources},reel=cut['reel'],reelSha256=cut['reelSha256'],
        player=cut['player'],playerSha256=digest(cut['player']),cues=cut['cues'],cuesSha256=digest(cut['cues']),
        captions=VOICES+'company/captions.vtt',captionsSha256=digest(VOICES+'company/captions.vtt'),
        count=len(tracks),tracks=tracks)
    (TEMP/'catalog.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    catalog()
