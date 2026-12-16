# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Each of twelve places turns once, under its own complete gestures."""
import numpy as np
from studio import ROOT, BASE, INDEX, RATE, load, sha, decode, encode, output, write, meter


def reel():
    target = output()
    world = load(ROOT/'content/spec002/world.json')
    tracks = load(target/INDEX)['tracks']
    reel, chapters, seconds = [], [], 0
    for place in world['rooms']:
        room = place['id']
        bed, *effects = [t for t in tracks if t['roomId'] == room]
        assert bed['loop'] and all(not t['loop'] for t in effects)
        length = 2+2*len(effects)
        chapter = dict(room=room, name=place['name'], start=seconds, join=seconds+2,
                       duration=length, ambience=bed['assetId'], sounds=[])
        section = np.zeros((length*RATE, 2))
        for j, row in enumerate([bed, *effects]):
            src = (ROOT if room == 'spec002:C09' else target)/row['export']
            assert sha(src) == row['exportSha256']
            pcm = decode(src)
            if j == 0:
                section[:2*RATE] = pcm[-2*RATE:]
                section[2*RATE:] = pcm[:(length-2)*RATE]
                # Fade the exterior of the bed only. Preserve the actual end-to-start splice.
                fade = np.sin(np.linspace(0, np.pi/2, int(.16*RATE)))[:, None]**2
                section[:len(fade)] *= fade
                section[-len(fade):] *= fade[::-1]
            else:
                start = round((2*j+.225)*RATE)
                assert len(pcm) < RATE*1.75
                section[start:start+len(pcm)] += pcm
                chapter['sounds'].append(dict(assetId=row['assetId'], title=row['title'],
                                              start=seconds+start/RATE, frames=len(pcm)))
        chapters.append(chapter)
        seconds += length
        reel.append(section)
    mix = np.concatenate(reel)
    assert np.max(np.abs(mix)) < .3
    path = target/BASE/'audition.mp3'
    decoded = encode(mix, path, 224)
    sheet = dict(title='A working day in Iron City', file=str(path.relative_to(target)),
                 sha256=sha(path), registerSha256=sha(target/INDEX), seconds=seconds, frames=len(mix),
                 hz=RATE, kbps=224, levels=meter(decoded), credit='John Capobianco / Network Quest',
                 license='CC-BY-4.0 to the extent project-controlled.',
                 edit='Every ambience turns after two seconds. Whole effects enter 225 ms later and every two seconds thereafter. Only the outside 160 ms of each bed fades. Unity mix.',
                 scriptSha256=sha(ROOT/BASE/'audition.py'), chapters=chapters)
    write(target/BASE/'audition.json', sheet)
    print('Reel', sheet['seconds'], 'seconds', sheet['sha256'], sheet['levels'])


if __name__ == '__main__':
    reel()
