# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Local casting and performance. No network, microphones or playback."""
from datetime import datetime, timezone
from hashlib import sha256
import importlib.metadata
import json
import os
from pathlib import Path
import re
import sys
import time

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[3]
OUT = Path(os.environ['NQ_CAST_OUTPUT']).resolve()
sys.path.insert(0, str(BASE.parent/'canopy'))
os.environ['HF_HUB_OFFLINE'] = '1'
import numpy as np
import soundfile as sf
import torch
from kokoro import KModel, KPipeline
from speak import MODEL, PINS, ID, REVISION, sha

CAST = json.loads((BASE/'cast.json').read_text())


def verify():
    cards = ROOT/'assets-src/audio/auditions/rights/'
    for r in json.loads((cards/'retrievals.json').read_text())['records']:
        file = Path(r['path'])
        if file.parts[0] == '.runtime':
            file = MODEL/'voices'/file.name
        else:
            file = ROOT/file
        assert file.stat().st_size == r['bytes'] and sha(file) == r['sha256']
    assert all(sha(MODEL/path) == digest for path, digest in PINS.items())
    assert len(CAST['roles']) == 25
    assert set(CAST['roles']) == {r['name'] for r in json.loads((ROOT/'content/spec002/characters.json').read_text())['residents']}


def perform(folder, lines):
    verify()
    folder.mkdir(parents=True, exist_ok=False)
    torch.set_num_threads(2)
    model = KModel(repo_id=ID, config=str(MODEL/'config.json'),
                   model=str(MODEL/'kokoro-v1_0.pth')).to('cpu').eval()
    pipeline = KPipeline(lang_code='a', repo_id=ID, model=model, device='cpu')
    actors = [pipeline.load_voice(str(MODEL/f'voices/{v}.pt')) for v in CAST['palette']]
    records = []
    for cue in lines:
        role = CAST['roles'][cue['speaker']]
        assert sum(role['weights']) == 100 and len(role['weights']) == len(actors)
        blend = sum((w/100)*v for w, v in zip(role['weights'], actors) if w)
        speed = cue.get('speed', role['speed'])
        torch.manual_seed(cue['seed'])
        start = datetime.now(timezone.utc).isoformat()
        then = time.monotonic()
        with torch.inference_mode():
            phrases = list(pipeline(cue['delivery'], voice=blend, speed=speed))
        audio = np.concatenate([p.audio.cpu().numpy() for p in phrases])
        assert np.isfinite(audio).all() and .01 < np.max(np.abs(audio)) <= 1
        file = folder/(cue['name']+'.wav')
        file.parent.mkdir(parents=True, exist_ok=True)
        sf.write(file, audio, 24000, subtype='FLOAT')
        row = dict(cue, speed=speed, pitch=role['pitch'], startedUtc=start,
                   generatedSeconds=round(time.monotonic()-then, 3), frames=len(audio), rawSha256=sha(file),
                   decodedSha256=sha256(audio.astype('<f4').tobytes()).hexdigest(),
                   captionSha256=sha256(cue['caption'].encode()).hexdigest(),
                   phonemes=[p.phonemes for p in phrases])
        records.append(row)
        print(cue['name'], round(len(audio)/24000, 2), cue['delivery'], flush=True)
    versions = {p: importlib.metadata.version(p) for p in
                ('kokoro', 'torch', 'spacy', 'soundfile', 'numpy', 'misaki', 'transformers')}
    save(folder/'generation.json', dict(model=ID, revision=REVISION, files=PINS,
         castSha256=sha(BASE/'cast.json'), toolVersions=versions, language='a', device='cpu',
         threads=2, hz=24000, channels=1, format='PCM float32', takes=records))
    return records


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')


def auditions():
    approved = json.loads((ROOT/'content/spec002/characters.json').read_text())['residents']
    lines = []
    for i, speaker in enumerate(CAST['roles']):
        if speaker in ('Switchmaster', 'Spanning Tree'):
            continue
        person = next(r for r in approved if r['name'] == speaker)
        words = re.split(r'(?<=[.!?]) ', person['dialogue'])
        excerpt = ' '.join(words[:2]) if len(words[0]) < 28 else words[0]
        assert person['dialogue'].startswith(excerpt)
        lines.append(dict(name=person['id'].split('CHAR-')[1], speaker=speaker, caption=excerpt,
                          delivery=excerpt.replace('bridge ID', 'bridge I D'), seed=124000+i))
    return lines


def readings():
    plan = json.loads((BASE/'delivery.json').read_text())
    script = ROOT/'src/ui/station-lines.json'
    assert sha(script) == plan['captionSha256'], 'Recheck dialogue before a new session.'
    assert sha(BASE/'audition/reel.mp3') == plan['auditionSha256']
    audition = json.loads((BASE/'audition/generation.json').read_text())
    assert audition['castSha256'] == sha(BASE/'cast.json')
    source = json.loads((ROOT/'assets-src/spec002/asset-manifest.json').read_text())
    reserved = {r['source']:r for r in source['assets'] if r['batch']=='T124' and r['status']=='planned'}
    approved = json.loads(script.read_text())
    assert len(approved)==len(reserved)==52
    lines = []
    for i, cue in enumerate(approved):
        key, speaker, caption = cue['key'], cue['speaker'], cue['caption']
        row = reserved.pop('assets-src/spec002/audio/voices/'+key+'.wav')
        assert row['speaker']==speaker and row['title']==cue['title']
        assert row['roomId']=='spec002:'+key[:3] and not any(t in caption for t in ('{','}'))
        substitutions = plan['words']
        delivery = re.sub(r'\b('+'|'.join(map(re.escape,substitutions))+r')\b',
                          lambda match: substitutions[match.group()], caption)
        performance = dict(name=key, speaker=speaker, caption=caption, delivery=delivery,
                           seed=124100+i, assetId=row['assetId'],
                           captionId='spec002:'+key.replace('/','-tube-'))
        if key in plan['pace']:
            performance['speed']=plan['pace'][key]
        lines.append(performance)
    assert not reserved
    return lines


if __name__ == '__main__':
    if sys.argv[1:] == ['phonemes']:
        # Script inspection only. No model, role tensor, take or sound.
        verify()
        preparer = KPipeline(lang_code='a', repo_id=ID, model=False)
        lines = readings()
        for line in lines:
            phrases = list(preparer(line['delivery']))
            assert phrases and all(p.audio is None and p.phonemes for p in phrases)
            line['phonemes'] = [p.phonemes for p in phrases]
            print(line['name'], *line['phonemes'])
        save(OUT/'phonemes.json', dict(method='Offline grapheme to phoneme preview. No synthesis.',
             choicesSha256=sha(BASE/'delivery.json'), lines=lines))
    elif sys.argv[1:] == ['audition']:
        perform(OUT/'audition', auditions())
    elif sys.argv[1:] == ['production']:
        perform(OUT/'takes', readings())
    else:
        raise SystemExit('Select audition or production. Only record after the cast audition is approved.')
