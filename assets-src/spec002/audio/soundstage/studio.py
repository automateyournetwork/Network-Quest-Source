# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Stereo rendering at 48 kHz. No audio hardware or internet access."""
from hashlib import file_digest
import json
from math import pi, tau
from pathlib import Path
import os
import subprocess

import numpy as np
import soundfile as sf

RATE = 48000
ROOT = Path(__file__).resolve().parents[4]
BASE = Path('assets-src/spec002/audio/soundstage')
CANOPY = BASE.parent/'canopy'
REGISTER = BASE.parents[1]/'asset-manifest.json'
INDEX = BASE.parent/'ambience-effects.json'
PLACEMENTS = Path('src/presentation/city-sounds.json')
PROFILE = {'ambience': [-37, -27, 112], 'effect': [-23, -15, 112]}


def output():
    # Never overwrite a musician's source tree by default.
    folder = Path(os.environ['NQ_SOUND_OUTPUT']).resolve()
    if folder == ROOT:
        raise ValueError('Choose a separate render directory.')
    return folder


def sha(path):
    with path.open('rb') as f:
        return file_digest(f, 'sha256').hexdigest()


def load(path):
    return json.loads(path.read_text())


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')


def ff(args, pcm=None):
    raw = ['-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-'] if pcm is not None else []
    run = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', '-cpucount', '1',
                          '-filter_threads', '1', '-threads', '1', *raw, *args],
                         input=pcm.astype('<f4').tobytes() if raw else None, capture_output=True)
    if run.returncode != 0:
        raise RuntimeError(run.stderr.decode())
    return run


def meter(pcm):
    report = ff(['-af', 'loudnorm=I=-20:TP=-2:LRA=9:print_format=json', '-f', 'null', '-'], pcm)
    text = report.stderr.decode()
    data, _ = json.JSONDecoder().raw_decode(text[text.rindex('{'):])
    return dict(lufs=float(data['input_i']), truePeakDb=float(data['input_tp']))


def decode(path):
    data = ff(['-i', str(path), '-ar', str(RATE), '-ac', '2', '-f', 'f32le', '-']).stdout
    return np.frombuffer(data, dtype='<f4').reshape(-1, 2)


def encode(pcm, path, bitrate):
    path.parent.mkdir(exist_ok=True, parents=True)
    ff(['-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', f'{bitrate}k',
        '-write_xing', '1', '-id3v2_version', '0', str(path)], pcm)
    result = decode(path)
    if result.shape != pcm.shape:
        raise ValueError('Wrong length or channel count in '+str(path))
    return result


def band(rng, frames, hz, width):
    # A circular spectrum keeps the underlying air periodic even under long swells.
    f = np.fft.rfftfreq(frames, 1/RATE)
    shape = np.exp(-.5*((f-hz)/width)**2) * (1-np.exp(-(f/82)**2))
    x = np.fft.irfft(np.fft.rfft(rng.standard_normal(frames))*shape, n=frames)
    return x/x.std()


def partials(e, t):
    dur, rise = e['duration'], e['rise']
    # Integrated velocity of a struck, relaxing or tensioned object.
    phase = tau*e['hz']*(t + e['bend']*(1-np.exp(-32*t))/32 + rise*t*t/(2*dur))
    x = np.zeros_like(t)
    for i, ratio in enumerate(e['ratios']):
        top = e['hz']*ratio*(1+max(0, e['bend'])+max(0, rise))
        if top < RATE*.425:
            x += .66**i*np.sin(ratio*phase)*np.exp(-(6.2+2.5*i)*t/dur)
    env = np.minimum(1, t/e['attack'])*np.minimum(1, (dur-t)/.007)
    if e['tremolo']:
        env *= .68+.32*np.sin(t*tau*e['tremolo'])
    return x*env


def layer(score, key):
    n = score['frames']
    out = np.zeros((n, 2))
    rng = np.random.default_rng(score['seeds'][key])
    for e in score['layers'][key]:
        kind, hz, pan = e['method'], e['hz'], e['pan']
        pos = round(e.get('start', 0)*RATE)
        size = round(e['duration']*RATE) if 'duration' in e else n
        if size > n or pos < 0 or pos >= n:
            raise ValueError('Event exceeds the recording')
        u = np.arange(size)/size
        if kind == 'air':
            swell = tau*e['cycles']*u
            x = band(rng, n, hz, e['width'])*(
                1+.34*np.sin(swell+pan)+.16*np.cos(2*swell-tau*u)+.085*np.sin(tau*11*u))
        elif kind == 'hum':
            swell = tau*e['cycles']*u
            x = np.sin(tau*round(hz*n/RATE)*u+.21*np.sin(swell))*(.79+.21*np.cos(swell))
        elif kind == 'brush':
            x = band(rng, size, hz, e['width'])*np.sin(pi*u)**1.5
            if e['beats']:
                x *= .62+.38*np.cos(tau*e['beats']*u)
            pan = pan+u*(e['endPan']-pan)
        elif kind == 'modes':
            x = partials(e, np.arange(size)/RATE)
        else:
            raise ValueError(kind)
        x = e['level']*x[:, None]*np.sqrt(np.stack([.5-.5*pan, .5+.5*pan], axis=-1))
        end = min(size, n-pos)
        out[pos:pos+end] += x[:end]
        if end < size:
            if not score['loop']:
                raise ValueError('Effect would be truncated')
            out[:size-end] += x[end:]
    # Early wall returns. The court and hearing have the longest reflections.
    direct = out.copy()
    for delay, gain in score['reflections']:
        k = round(delay*RATE)
        out[k:] += direct[:-k, ::-1]*gain
        if score['loop']:
            out[:k] += direct[-k:, ::-1]*gain
    return out


def balance(raw, kind):
    levels = meter(raw)
    target, limit, _ = PROFILE[kind]
    # A little extra drive on the short, high-crest contact sounds.
    drive = 7 if kind == 'effect' else 5
    trim = min(target-levels['lufs'], limit-levels['truePeakDb']+drive)
    bound = 10**(limit/20)
    scaled = raw*(10**(trim/20)/bound)
    crest = np.maximum(np.abs(scaled)-.7, 0)
    return np.sign(scaled)*bound*(np.minimum(np.abs(scaled), .7)+.3*np.tanh(crest/.3)), levels, trim


def render(paths, score, kind):
    source, master, web = paths
    source.parent.mkdir(parents=True, exist_ok=True)
    stems = {}
    for key in score['layers']:
        path = source.with_suffix('.'+key+'.flac')
        samples = layer(score, key)
        if not (0 < abs(samples).max() < 1):
            raise ValueError('Stem gain requires attention in '+str(path))
        sf.write(path, samples, RATE, subtype='PCM_24')
        stems[str(path.relative_to(output()))] = sha(path)
    raw = sum(sf.read(output()/p)[0] for p in stems)
    mix, levels, trim = balance(raw, kind)
    if not score['loop']:
        assert not mix[:240].any() and not mix[-480:].any()
    # Lossy encoding can overshoot on short bright sounds. Check the actual
    # decode, preserving headroom for the other three simultaneous voices.
    post = 0.
    for _ in range(5):
        sf.write(master, mix*10**(post/20), RATE, subtype='PCM_24')
        decoded = encode(sf.read(master)[0], web, PROFILE[kind][2])
        result = meter(decoded)
        excess = result['truePeakDb']-PROFILE[kind][1]
        if excess <= 0:
            break
        post -= excess+.4
    else:
        raise ValueError('Revisit peak trim for '+str(master))
    return dict(sourceLevels=levels, trimDb=trim, postDb=round(post, 4), decodedLevels=result, stems=list(stems),
                frames=len(decoded), sourceHashes={str(source.relative_to(output())): sha(source), **stems})
