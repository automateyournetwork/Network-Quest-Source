# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Unprompted decoding of each take with the locally pinned Canopy reader."""
import importlib.metadata
import json
import sys

from reel import BASE, OUT, RATE, mix, save
from diction import MODEL, PIN, WhisperForConditionalGeneration, WhisperProcessor, torch


def takes(name):
    file = BASE/name
    if not file.exists():
        file = OUT/name
    cue_sheet = json.loads((file/'cues.json').read_text())
    assert mix.sha(file/'reel.mp3') == cue_sheet['sha256']
    samples = mix.read(file/'reel.mp3', 1, rate=16000)[:,0]
    assert abs(len(samples)-cue_sheet['frames']*16000/RATE) <= 1
    for cue in cue_sheet['cues']:
        if name == 'audition':
            segment = samples[round(16000*cue['start']):round(16000*cue['end'])]
            digest = cue_sheet['sha256']
        else:
            track = BASE.parents[3]/cue['input']
            if not track.exists():
                track = OUT/'web'/cue['input'].split('/voices/')[-1]
            assert mix.sha(track) == cue['sha256']
            segment = mix.read(track, 1, rate=16000)[:,0]
            digest = cue['sha256']
        yield cue, segment, digest


def transcribe(name):
    assert name in ('audition','company')
    assert mix.sha(MODEL/'model.safetensors') == PIN
    torch.set_num_threads(2)
    reader = WhisperForConditionalGeneration.from_pretrained(MODEL,local_files_only=True).eval().to('cpu')
    prep = WhisperProcessor.from_pretrained(MODEL, local_files_only=True)
    rows = []
    with torch.inference_mode():
        for cue, segment, digest in takes(name):
            data = prep(segment, sampling_rate=16000, return_attention_mask=True, return_tensors='pt')
            ids = reader.generate(input_features=data.input_features, attention_mask=data.attention_mask,
                                  do_sample=False, num_beams=3, max_new_tokens=128)
            result = prep.batch_decode(ids,skip_special_tokens=True)[0].strip()
            print(cue['speaker'], result, flush=True)
            rows.append(dict(id=cue.get('assetId',cue['number']),speaker=cue['speaker'],sha256=digest,
                             at=cue['at'],caption=cue['caption'],machine=result))
    assert len(rows) == (23 if name=='audition' else 60)
    save(OUT/(name+'-transcription.json'), dict(method='Offline unprompted transcription. No listening decision.',
         model='openai/whisper-base.en',revision='911407f4214e0e1d82085af863093ec0b66f9cd6',
         weightsSha256=PIN,beams=3,device='cpu',torch=importlib.metadata.version('torch'),
         transformers=importlib.metadata.version('transformers'),takes=rows))


if __name__ == '__main__':
    transcribe(sys.argv[1])
