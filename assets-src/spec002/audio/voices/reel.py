# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Render a captioned, seekable local listening copy from the supplied takes."""
import html
import json
import os
from pathlib import Path
import sys

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[3]
OUT = Path(os.environ['NQ_CAST_OUTPUT']).resolve()
sys.path.insert(0, str(BASE.parent/'canopy'))
import numpy as np
import mix

RATE = mix.RATE


def save(file, data):
    file.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')


def edit(source, pitch):
    # Slight resampling varies both speed and tone. Preserve the consonants
    # around the detected phrase and feather only the outer ten milliseconds.
    effects = 'asetrate='+str(round(24000*pitch))+','+mix.COMPRESSION
    samples = mix.read(source, 1, effects)
    active = np.flatnonzero(np.abs(samples[:, 0]) > .003)
    start = max(0, int(active[0])-int(.105*RATE))
    end = min(len(samples), int(active[-1])+int(.215*RATE))
    voice = samples[start:end].copy()
    fade = np.linspace(0, 1, int(.01*RATE))
    voice[:len(fade), 0] *= fade
    voice[-len(fade):, 0] *= fade[::-1]
    return voice, dict(filters=effects, trimIntervalFrames48k=[start, end], fadeMs=10)


def master(source, pitch):
    voice, edits = edit(source, pitch)
    levels = mix.meter(voice)
    target, limit, _ = mix.PROFILE['voice']
    gain = min(target-levels['lufs'], limit-levels['truePeakDb']+5.)
    bound = 10**(limit/20)
    x = voice*(10**(gain/20)/bound)
    high = np.maximum(np.abs(x)-.7, 0)
    result = np.sign(x)*(np.minimum(np.abs(x), .7)+.3*np.tanh(high/.3))*bound
    return result, dict(edits, sourceLevels=levels, gainDb=round(gain, 4), targetLufs=target, ceilingDb=limit)


def encode(path, samples, kbps):
    mix.ff(['-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
            '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', f'{kbps}k',
            '-write_xing', '1', '-id3v2_version', '0', str(path)], samples.astype('<f4').tobytes())
    decoded = mix.read(path, 1)
    assert decoded.shape == samples.shape and np.isfinite(decoded).all()
    levels = mix.meter(decoded)
    assert levels['truePeakDb'] < -2
    return dict(bytes=path.stat().st_size, sha256=mix.sha(path), frames=len(samples),
                kbps=kbps, hz=RATE, channels=1, levels=levels)


def stamp(seconds):
    millis = round(seconds*1000)
    minutes, tail = divmod(millis, 60000)
    return f'{minutes:02}:{tail//1000:02}.{tail%1000:03}'


def assemble(name, performances):
    folder = OUT/name
    clips, cues, offset = [], [], 0
    gap = np.zeros((int(.48*RATE), 1))
    for i, (cue, audio) in enumerate(performances):
        cues.append(dict(number=i+1, start=offset/RATE, end=(offset+len(audio))/RATE,
                         at=stamp(offset/RATE), **cue))
        clips.extend([audio, gap])
        offset += len(audio)+len(gap)
    audio = np.concatenate(clips)
    data = encode(folder/'reel.mp3', audio, 112)
    save(folder/'cues.json', dict(data, cues=cues))
    text = 'WEBVTT\n\n' + '\n\n'.join(
        f"{r['number']}\n{r['at']} --> {stamp(r['end'])}\n{r['speaker']} · {r['caption']}" for r in cues)
    (folder/'captions.vtt').write_text(text+'\n')
    print(name, data, flush=True)
    player(folder, name, cues, data)


def player(folder, name, cues, data):
    items = []
    for cue in cues:
        seq = f"{cue['number']:02}"
        line = f"{seq} · {cue['speaker']}"
        if 'title' in cue:
            line += ' · '+cue['room']+' · '+cue['title']
        items.append(f'<li><button type="button" data-start="{cue["start"]:.6f}" data-end="{cue["end"]:.6f}">'
                     f'<time>{cue["at"][:5]}</time> <strong>{html.escape(line)}</strong>'
                     f'<span>{html.escape(cue["caption"])}</span></button></li>')
    if name == 'audition':
        title = 'Roll call at the brass exchange'
        note = ('These 23 auditions use lines from the residents’ book. Listen for each voice’s pace, '
                'clarity and character. The Tree and Switchmaster retain their Canopy voices.')
    else:
        title = 'Voices of the Iron City'
        note = ('All 60 lines, decoded from the game files. Listen for each speaker, the endings of words '
                'and the district numbers. The Hall and Postern entries reveal the outcomes.')
    template = (BASE/('player.html.in' if name == 'audition' else 'company-player.html.in')).read_text()
    for key, value in dict(title=title, note=note, seconds=stamp(data['frames']/RATE)[:5],
                           digest=data['sha256'], items='\n'.join(items)).items():
        template = template.replace('@@'+key+'@@', value)
    (folder/'listen.html').write_text(template)


def audition():
    for take in json.loads((OUT/'audition/generation.json').read_text())['takes']:
        file = OUT/'audition'/(take['name']+'.wav')
        assert mix.sha(file) == take['rawSha256']
        voice, edits = master(file, take['pitch'])
        yield dict(speaker=take['speaker'], caption=take['caption'], edits=edits,
                   input=file.name, sha256=mix.sha(file)), voice


if __name__ == '__main__' and sys.argv[1:] == ['audition']:
    assemble('audition', audition())
