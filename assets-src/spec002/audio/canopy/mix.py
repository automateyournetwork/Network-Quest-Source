# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Render the Canopy mix. No sound device, playback service or network used."""
from pathlib import Path
import hashlib
import json
import os
import subprocess
import sys

import numpy as np
import soundfile as sf

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[3]
OUT = Path(os.getenv('NQ_AUDIO_OUTPUT', BASE))
WEB = Path(os.getenv('NQ_AUDIO_WEB', ROOT/'public/assets/spec002/audio/canopy'))
RATE = 48000
# Target LUFS, dBTP ceiling, MP3 kb/s. One simultaneous voice per group.
PROFILE = {
    'voice': (-18, -5.0, 80),
    'music': (-27, -17, 160),
    'ambience': (-37, -27, 112),
    'effect': (-23, -15, 112),
}
COMPRESSION = ('highpass=f=70,acompressor=threshold=0.07943:ratio=3:attack=1:release=65:'
               'knee=3:detection=peak:mix=0.92,aresample=48000')


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def ff(args, signal=None):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *args],
                          input=signal, capture_output=True, check=True)


def read(path, channels, filters=None, rate=RATE):
    data = ff(['-i', str(path), *(['-af', filters] if filters else []), '-ac', str(channels),
               '-ar', str(rate), '-f', 'f32le', '-']).stdout
    return np.frombuffer(data, dtype='<f4').reshape(-1, channels)


def meter(samples):
    # EBU R128 meter only. No compensation, time stretching or playback.
    assert samples.ndim == 2 and samples.shape[1] in (1, 2) and np.isfinite(samples).all()
    padded = np.pad(samples, ((0, max(0, RATE//2-len(samples))), (0,0)))
    result = ff(['-f', 'f32le', '-ar', str(RATE), '-ac', str(samples.shape[1]), '-i', '-',
                 '-af', 'loudnorm=I=-20:TP=-2:LRA=9:print_format=json', '-f', 'null', '-'],
                padded.astype('<f4').tobytes()).stderr.decode()
    values, _ = json.JSONDecoder().raw_decode(result[result.rindex('{'):])
    return {'lufs': float(values['input_i']), 'truePeakDb': float(values['input_tp'])}


def distribute(ident, kind, samples):
    if samples.ndim == 1:
        samples = samples[:, None]
    target, limit, rate = PROFILE[kind]
    measures = meter(samples)
    # Smooth just the upper 3 dB of the peak allowance. This leaves the body
    # of the melody and the tail of the strikes proportional.
    gain = min(target - measures['lufs'], limit - measures['truePeakDb'] + 5.)
    bound = 10**(limit/20)
    x = samples * (10**(gain/20)/bound)
    high = np.maximum(np.abs(x)-0.7, 0)
    leveled = np.sign(x)*(np.minimum(np.abs(x), .7) + .3*np.tanh(high/.3))*bound
    source = OUT/'masters'/f'{ident}.flac'
    file = WEB/f'{ident}.mp3'
    source.parent.mkdir(parents=True, exist_ok=True)
    file.parent.mkdir(parents=True, exist_ok=True)
    sf.write(source, leveled, RATE, subtype='PCM_24')
    ff(['-i', str(source), '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a',
        f'{rate}k', '-write_xing', '1', '-id3v2_version', '0', str(file)])
    decoded = read(file, samples.shape[1])
    assert decoded.shape == samples.shape, (decoded.shape, samples.shape)
    measured = meter(decoded)
    assert measured['truePeakDb'] < -2
    print(ident, round(len(samples)/RATE,3), measured, flush=True)
    return dict(file=ident, group=kind, master=str(source.relative_to(OUT)), masterSha256=sha(source),
                export=f'public/assets/spec002/audio/canopy/{file.name}', exportSha256=sha(file),
                bytes=file.stat().st_size, frames=len(samples), channels=samples.shape[1], hz=RATE,
                kbps=rate, sourceLevels=measures, trimDb=round(gain, 3), decodedLevels=measured)


def voice():
    path = (OUT if (OUT/'takes/generation.json').exists() else BASE)
    takes = json.loads((path/'takes/generation.json').read_text())['takes']
    tracks = []
    for take in takes:
        file = path / take['path']
        assert sha(file) == take['sha256']
        rendered = read(file, 1, COMPRESSION)
        # Keep breath and release. Remove only the dead time outside them.
        active = np.flatnonzero(np.abs(rendered[:,0]) > .003)
        start = max(0, int(active[0])-int(.105*RATE))
        end = min(len(rendered), int(active[-1])+int(.215*RATE))
        delivered = rendered[start:end].copy()
        fade = np.linspace(0,1,int(.01*RATE))
        delivered[:len(fade),0] *= fade
        delivered[-len(fade):,0] *= fade[::-1]
        entry = distribute('voice-'+file.stem, 'voice', delivered)
        entry.update(captionId=take['lineId'], caption=take['caption'],
                     trimIntervalFrames48k=[start, end], inputSha256=take['sha256'])
        tracks.append(entry)
    return tracks


if __name__ == '__main__':
    if sys.argv[1:] == ['--speech-only']:
        tracks = voice()
    else:
        from compose import music
        from foley import effects
        tracks = [*music(), *effects(), *voice()]
    runs = dict(ffmpeg=subprocess.check_output(['ffmpeg','-version'], text=True).splitlines()[0],
                python=sys.version.split()[0], numpy=np.__version__, soundfile=sf.__version__,
                compression=COMPRESSION, profile=PROFILE, tracks=tracks)
    (OUT/'masters/render.json').write_text(json.dumps(runs, ensure_ascii=False, indent=2)+'\n')
