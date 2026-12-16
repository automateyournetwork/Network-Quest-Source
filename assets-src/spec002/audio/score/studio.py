# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Score editing and export. All audio goes to files or RAM."""
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess

import numpy as np
import soundfile as sf

from instruments import RATE, acoustic, voice
from parts import PPQ

ROOT = Path(__file__).resolve().parents[4]
# An alternate root mirrors the checked-in layout without writing to it.
OUT = Path(os.environ.get('NQ_SCORE_OUTPUT', ROOT)).resolve()
BASE = Path('assets-src/spec002/audio/score')
CANOPY = BASE.parent/'canopy'
INDEX = BASE.with_suffix('.json')
REGISTER = BASE.parents[1]/'asset-manifest.json'
PLACEMENTS = Path('src/presentation/city-score.json')
PROFILE = {'lufs': -27, 'peakCeilingDb': -17, 'kbps': 160}


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def load(path):
    return json.loads(path.read_text())


def write(path, data, compact=False):
    path.parent.mkdir(exist_ok=True, parents=True)
    style = dict(separators=(',', ':')) if compact else dict(indent=2)
    path.write_text(json.dumps(data, ensure_ascii=False, **style)+'\n')


def ff(args, signal=None):
    result = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', '-cpucount', '1',
                             '-filter_threads', '1', '-threads', '1', *args],
                            input=signal, capture_output=True)
    if result.returncode:
        raise ValueError(result.stderr.decode())
    return result


def decode(path):
    raw = ff(['-i', str(path), '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-']).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2)


def encode(source, path, kbps=PROFILE['kbps']):
    path.parent.mkdir(exist_ok=True, parents=True)
    args = ['-i', str(source)] if isinstance(source, Path) else [
        '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-']
    ff([*args, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
        '-write_xing', '1', '-id3v2_version', '0', str(path)],
       None if isinstance(source, Path) else source.astype('<f4').tobytes())


def meter(pcm):
    result = ff(['-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-',
                 '-af', 'loudnorm=I=-20:TP=-2:LRA=9:print_format=json', '-f', 'null', '-'],
                pcm.astype('<f4').tobytes()).stderr.decode()
    obj, _ = json.JSONDecoder().raw_decode(result[result.rindex('{'):])
    return dict(lufs=float(obj['input_i']), truePeakDb=float(obj['input_tp']))


def sequence(score, title):
    tracks = [vars(part) | dict(notes=sorted(part.notes)) for part in score.tracks.values()]
    return dict(name=title, meter=score.meter, bars=score.bars, quarterBpm=score.bpm,
                ticksPerQuarter=PPQ, totalTicks=score.bar*score.bars*PPQ//2,
                columns=['start tick', 'pitch', 'duration ticks', 'velocity'], tracks=tracks)


def midi(seq):
    def variable(v):
        word = bytes([v & 127])
        while v > 127:
            v >>= 7
            word = bytes([128 | (v & 127)]) + word
        return word

    def chunk(tag, data):
        return tag + struct.pack('>I', len(data)) + data

    def track(label, events):
        data = b'\0\xff\x03' + variable(len(label)) + label.encode('ascii')
        previous = 0
        for tick, code in sorted(events, key=lambda e: (e[0], e[1][0] >> 4 in (8, 9), e[1])):
            data += variable(tick-previous) + code
            previous = tick
        assert previous <= seq['totalTicks']
        return chunk(b'MTrk', data + variable(seq['totalTicks']-previous) + b'\xff\x2f\0')

    ppq = seq['ticksPerQuarter']
    body = chunk(b'MThd', struct.pack('>HHH', 1, len(seq['tracks'])+1, ppq))
    tempo = round(60_000_000 / seq['quarterBpm'])
    num, den = map(int, seq['meter'].split('/'))
    body += track(seq['name'], [
        (0, b'\xff\x51\x03' + tempo.to_bytes(3, 'big')),
        (0, b'\xff\x58\x04' + bytes([num, den.bit_length()-1, 36 if num == 6 else 24, 8])),
    ])
    for ch, part in enumerate(seq['tracks']):
        setup = [(0, bytes([192+ch, part['program']])),
                 (0, bytes([176+ch, 10, round(64+63*part['pan'])]))]
        # Sort setup before notes and key releases before restrikes.
        notes = []
        for start, pitch, length, vel in part['notes']:
            notes.extend([(start, bytes([144+ch, pitch, vel])),
                          (start+length, bytes([128+ch, pitch, 0]))])
        body += track(part['name'], setup+notes)
    return body


def stem(seq, name):
    step = RATE * 60 / (seq['ticksPerQuarter'] * seq['quarterBpm'])
    frames = round(seq['totalTicks'] * step)
    assert frames % 1152 == 0
    layer = np.zeros((frames, 2))
    for part in seq['tracks']:
        if part['stem'] != name:
            continue
        pan = part['pan']
        gains = part['gain'] * np.sqrt([.5-pan/2, .5+pan/2])
        for start, pitch, length, velocity in part['notes']:
            x = voice(part['instrument'], pitch, length*step/RATE, velocity)[:, None] * gains
            offset = round(start*step)
            end = min(frames-offset, len(x))
            layer[offset:offset+end] += x[:end]
            if end < len(x):
                layer[:len(x)-end] += x[end:]
    return layer


def balance(stems):
    raw = sum(sf.read(file)[0] for file in stems)
    levels = meter(raw)
    # Match the Canopy music bus. Leave room for simultaneous voice,
    # effect and ambience. Smooth only the crest of a soft-knee peak.
    trim = min(PROFILE['lufs'] - levels['lufs'], PROFILE['peakCeilingDb'] - levels['truePeakDb'] + 5)
    ceiling = 10**(PROFILE['peakCeilingDb']/20)
    x = raw * (10**(trim/20)/ceiling)
    high = np.maximum(np.abs(x)-.7, 0)
    scaled = np.sign(x)*(np.minimum(np.abs(x), .7) + .3*np.tanh(high/.3))*ceiling
    return scaled, levels, round(trim, 3)


def render(room, seq, source, master, web):
    source.write_bytes(midi(seq))
    stems = []
    for name in ('works', 'gallery'):
        path = source.with_name(name+'.flac')
        pcm = acoustic(stem(seq, name), room)
        assert np.max(np.abs(pcm)) < 1
        sf.write(path, pcm, RATE, subtype='PCM_24')
        stems.append(path)
    mixed, levels, trim = balance(stems)
    sf.write(master, mixed, RATE, subtype='PCM_24')
    encode(master, web)
    decoded = decode(web)
    measured = meter(decoded)
    assert decoded.shape == mixed.shape
    print(room, len(mixed)/RATE, measured, flush=True)
    return dict(stems=[str(path.relative_to(OUT)) for path in stems], frames=len(mixed),
                sourceLevels=levels, trimDb=trim, decodedLevels=measured)
