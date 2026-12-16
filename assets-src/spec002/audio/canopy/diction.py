# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Offline, unprompted machine transcription of the actual web takes. This cannot certify listening."""
import importlib.metadata
import json
import os
from pathlib import Path

os.environ['HF_HUB_OFFLINE'] = '1'
import torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor
from mix import OUT, ROOT, WEB, read, sha

MODEL = Path(os.getenv('NQ_AUDIO_MODELS', ROOT/'.runtime/media/models'))/'whisper-base.en'
PIN = 'd4dd5542fd6a1d35639e21384238f3bfe6c557c849d392b5905d33ee29e71db5'


def run():
    assert sha(MODEL/'model.safetensors') == PIN
    torch.set_num_threads(2)
    model = WhisperForConditionalGeneration.from_pretrained(MODEL,local_files_only=True).eval().to('cpu')
    processor = WhisperProcessor.from_pretrained(MODEL, local_files_only=True)
    rows = json.loads((OUT/'masters/render.json').read_text())['tracks']
    readings = []
    with torch.inference_mode():
        for row in rows:
            if row['group'] != 'voice':
                continue
            path = WEB / (row['file'] + '.mp3')
            assert sha(path) == row['exportSha256']
            samples = read(path, 1, rate=16000)[:,0]
            inputs = processor(samples,sampling_rate=16000,return_attention_mask=True,return_tensors='pt')
            output = model.generate(input_features=inputs.input_features, attention_mask=inputs.attention_mask,
                                    do_sample=False,num_beams=3,max_new_tokens=128)
            text = processor.batch_decode(output,skip_special_tokens=True)[0].strip()
            print(row['file'], text, flush=True)
            readings.append(dict(id=row['captionId'], sha256=sha(path), caption=row['caption'], machine=text))
    record = dict(model='openai/whisper-base.en',revision='911407f4214e0e1d82085af863093ec0b66f9cd6',
                  weightsSha256=PIN, beams=3, device='cpu', torch=importlib.metadata.version('torch'),
                  transformers=importlib.metadata.version('transformers'), takes=readings)
    (OUT/'masters/diction.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')


if __name__ == '__main__':
    run()
