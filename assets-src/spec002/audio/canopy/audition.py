# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reference excerpt assembled from the exact web encodes. It does not drive a speaker."""
import json
import numpy as np
from mix import OUT, WEB, RATE, read, ff, meter, sha

TIMELINE = [(0,'quiet-bell',36), (0,'viaduct',0),
            (2,'catwalk',0), (3.4,'voice-listening',0), (12.5,'voice-reports',0),
            (25.4,'pin',0), (27,'loss',0), (28.5,'settled',0), (30,'probe',0), (32,'reply',0)]
DURATION = 36


def audition():
    mix = np.zeros((int(DURATION*RATE),2))
    tracks = json.loads((OUT/'masters/render.json').read_text())['tracks']
    cues = {item['file']: item for item in tracks}
    events = []
    for at, key, offset in TIMELINE:
        cue = cues[key]
        path = WEB / (key+'.mp3')
        assert sha(path)==cue['exportSha256']
        signal = read(path,cue['channels'])
        assert len(signal)==cue['frames']
        if cue['group'] in ('music','ambience'):
            signal = signal[(np.arange(len(mix))+round(RATE*offset))%len(signal)]
        start = round(at*RATE)
        mix[start:start+len(signal)] += signal
        events.append(dict(start=at, key=key, offset=offset, sha256=sha(path)))
    # Organize a quick private check of all six effects, both characters
    # and the loop boundary. In the room the player controls the pacing.
    mix[:RATE//6] *= np.linspace(0,1,RATE//6)[:,None]
    mix[-RATE:] *= np.linspace(1,0,RATE)[:,None]
    delivery = OUT/'audition.mp3'
    ff(['-f','f32le','-ar',str(RATE),'-ac','2','-i','-','-c:a','libmp3lame','-b:a','192k',
        '-write_xing','1','-id3v2_version','0',str(delivery)], mix.astype('<f4').tobytes())
    actual = read(delivery,2)
    assert len(actual) == len(mix)
    report = dict(duration=DURATION, hz=RATE, events=events, decoded=meter(actual), sha256=sha(delivery))
    assert report['decoded']['truePeakDb'] < -2
    print(report['sha256'], report['decoded'])
    (OUT/'audition.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    audition()
