# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Record the fixed Canopy captions with two locally blended Kokoro voices."""
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import re
import time

os.environ['HF_HUB_OFFLINE'] = '1'
import numpy as np
import soundfile as sf
import torch
from kokoro import KModel, KPipeline

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[3]
OUT = Path(os.getenv('NQ_AUDIO_OUTPUT', BASE))
MODEL = Path(os.getenv('NQ_AUDIO_MODELS', ROOT/'.runtime/media/models')) / 'kokoro'
ID = 'hexgrad/Kokoro-82M'
REVISION = 'f3ff3571791e39611d31c381e3a41a3af07b4987'
PINS = {
    'config.json': '5abb01e2403b072bf03d04fde160443e209d7a0dad49a423be15196b9b43c17f',
    'kokoro-v1_0.pth': '496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4',
    'voices/af_bella.pt': '8cb64e02fcc8de0327a8e13817e49c76c945ecf0052ceac97d3081480e8e48d6',
    'voices/af_heart.pt': '0ab5709b8ffab19bfd849cd11d98f75b60af7733253ad0d67b12382a102cb4ff',
    'voices/am_fenrir.pt': '98e507eca1db08230ae3b6232d59c10aec9630022d19accac4f5d12fcec3c37a',
    'voices/am_michael.pt': '9a443b79a4b22489a5b0ab7c651a0bcd1a30bef675c28333f06971abbd47bd37',
}


def sha(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def record():
    lines = json.loads((ROOT/'content/spec002/dialogue/canopy.json').read_text())
    plan = json.loads((BASE/'cast.json').read_text())
    assert all(sha(MODEL / k) == v for k, v in PINS.items())
    (OUT/'takes').mkdir(parents=True, exist_ok=True)
    if any((OUT/'takes').glob('*.wav')):
        raise FileExistsError('Choose a fresh NQ_AUDIO_OUTPUT to protect the recorded takes.')
    torch.set_num_threads(2)
    model = KModel(repo_id=ID, config=str(MODEL/'config.json'),
                   model=str(MODEL/'kokoro-v1_0.pth')).to('cpu').eval()
    pipeline = KPipeline(lang_code='a', repo_id=ID, model=model, device='cpu')
    cast = {}
    for role, mix in plan['cast'].items():
        assert sum(mix.values()) == 1
        cast[role] = sum(pipeline.load_voice(str(MODEL / f'voices/{v}.pt')) * f for v, f in mix.items())
    records = []
    for i, (key, speed) in enumerate(plan['lines'].items()):
        line = lines['lines'][key]
        words = line['words']
        assert '{' not in words
        text = re.sub(r'\b(' + '|'.join(map(re.escape, plan['diction'])) + r')\b',
                      lambda m: plan['diction'][m.group()], words)
        seed = 2026121209 + i
        torch.manual_seed(seed)
        start = datetime.now(timezone.utc).isoformat()
        then = time.monotonic()
        with torch.inference_mode():
            phrases = list(pipeline(text, voice=cast[line['speaker']], speed=speed))
        audio = np.concatenate([p.audio.cpu().numpy() for p in phrases])
        assert np.isfinite(audio).all() and 0.01 < np.max(np.abs(audio)) <= 1
        path = OUT / f'takes/{key}.wav'
        sf.write(path, audio, 24000, subtype='FLOAT')
        records.append(dict(eventId=f'C09/{key}/kokoro-2', speaker=line['speaker'],
                            lineId=lines['id']+'-'+key, caption=words, delivery=text,
                            captionSha256=hashlib.sha256(words.encode()).hexdigest(),
                            seed=seed, speed=speed, startedUtc=start, runSeconds=round(time.monotonic()-then, 3),
                            phonemes=[p.phonemes for p in phrases], frames=len(audio), sha256=sha(path),
                            path=str(path.relative_to(OUT))))
        print(key, round(len(audio)/24000, 2), text, flush=True)
    versions = {p: importlib.metadata.version(p) for p in
                ('kokoro','torch','spacy','soundfile','numpy','misaki','transformers')}
    result = dict(model=ID, revision=REVISION, files=PINS, toolVersions=versions, voices=plan['cast'],
                  language='a', device='cpu', threads=2, hz=24000, channels=1, format='PCM float32',
                  takes=records)
    (OUT/'takes/generation.json').write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n')


if __name__ == '__main__':
    record()
