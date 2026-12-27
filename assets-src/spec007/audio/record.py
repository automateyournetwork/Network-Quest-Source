# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Audition only. Adapted from the project's Spec002 voices/session.py."""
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
ROOT = BASE.parents[2]
CITY = ROOT/'assets-src/spec002/audio'
pickups = sys.argv[1:] == ['--pickups']
OUT = Path(os.environ['NQ_AUDIO_WORK']).resolve()/('pickups' if pickups else 'auditions')
changes = {'spec007:LINE-W21-joined-place': ('Nadia, mind', 'Nadia. Mind'),
           'spec007:LINE-W21-joined-welcome': ('six one.', 'six, one.')}
os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', NQ_CAST_OUTPUT=str(OUT))
sys.path.insert(0, str(CITY/'voices'))
from session import verify, sha, MODEL, ID, REVISION, PINS, save
import numpy as np
import soundfile as sf
import torch
from kokoro import KModel, KPipeline


def selected(script):
    if isinstance(script, list):
        for child in script:
            yield from selected(child)
    elif isinstance(script, dict):
        if script.get('audition') is True:
            yield script
        else:
            for child in script.values():
                yield from selected(child)


def record():
    verify()  # City pins include every local voice and the archived tool terms.
    roles = json.loads((BASE/'voices.json').read_text())
    previous = json.loads((CITY/'voices/cast.json').read_text())
    assert roles['palette'] == previous['palette']
    for k in ('weights', 'speed', 'pitch'):
        assert roles['cast']['arp-seal'][k] == previous['roles']['ARP Seal'][k]
    OUT.mkdir(parents=True, exist_ok=False)
    torch.set_num_threads(2)
    model = KModel(repo_id=ID, config=str(MODEL/'config.json'),
                   model=str(MODEL/'kokoro-v1_0.pth')).to('cpu').eval()
    pipeline = KPipeline(lang_code='a', repo_id=ID, model=model, device='cpu')
    actors = [pipeline.load_voice(str(MODEL/f'voices/{v}.pt')) for v in roles['palette']]
    records = []
    for room in ('W05', 'W21'):
        script = ROOT/f'content/spec007/dialogue/{room}.json'
        lines = list(selected(json.loads(script.read_text())))
        assert len(lines) == 7
        for line in lines:
            role = roles['cast'][line['speaker']]
            assert sum(role['weights']) == 100
            blend = sum((w/100)*v for w, v in zip(role['weights'], actors, strict=True) if w)
            seed = 709100 + len(records)
            words = roles['diction']
            delivery = re.sub(r'\b('+'|'.join(words)+r')\b', lambda m: words[m[0]], line['caption'])
            if pickups:
                if line['id'] not in changes:
                    continue
                delivery = delivery.replace(*changes[line['id']])
                seed += 100
            torch.manual_seed(seed)
            start = datetime.now(timezone.utc).isoformat()
            then = time.monotonic()
            with torch.inference_mode():
                phrases = list(pipeline(delivery, voice=blend, speed=role['speed']))
            audio = np.concatenate([p.audio.cpu().numpy() for p in phrases])
            assert np.isfinite(audio).all() and .01 < np.max(np.abs(audio)) <= 1
            name = line['id'].split('LINE-')[1]
            file = OUT/(name+'.wav')
            sf.write(file, audio, 24000, subtype='FLOAT')
            records.append(dict(**line, file=file.name, room=room, scriptSha256=sha(script),
                seed=seed, delivery=delivery, startedUtc=start, speed=role['speed'], pitch=role['pitch'],
                generatedSeconds=round(time.monotonic()-then, 3), frames=len(audio), rawSha256=sha(file),
                decodedSha256=sha256(audio.astype('<f4').tobytes()).hexdigest(),
                phonemes=[p.phonemes for p in phrases]))
            print(name, round(len(audio)/24000, 2), delivery, flush=True)
    versions = {p: importlib.metadata.version(p) for p in
                ('kokoro', 'torch', 'spacy', 'soundfile', 'numpy', 'misaki', 'transformers')}
    save(OUT/'generation.json', dict(model=ID, revision=REVISION, files=PINS,
         castSha256=sha(BASE/'voices.json'), toolVersions=versions, language='a', device='cpu',
         threads=2, hz=24000, channels=1, format='PCM float32', takes=records))


if __name__ == '__main__':
    record()
