# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Private music audition with eight unaltered loop joins. No playback."""
import numpy as np

from studio import BASE, INDEX, ROOT, OUT, RATE, load, write, sha, decode, encode, meter


def reel():
    sources = load(OUT/INDEX)['tracks']
    timeline = []
    clips = []
    fade = np.sin(np.linspace(0, np.pi/2, RATE//5))[:, None]**2
    names = {s['id']: s['name'] for s in load(ROOT/'content/spec002/world.json')['rooms']}
    for i, track in enumerate(sources):
        export = (ROOT if track['roomId'] == 'spec002:C09' else OUT)/track['export']
        assert sha(export) == track['exportSha256']
        pcm = decode(export)
        assert pcm.shape == (track['frames'], 2)
        # Three seconds of the tail followed by six from the head. No
        # overlap, crossfade, silence insertion or gain change at the join.
        clip = np.concatenate((pcm[-3*RATE:], pcm[:6*RATE]))
        clip[:len(fade)] *= fade
        clip[-len(fade):] *= fade[::-1]
        clips.append(clip)
        timeline.append(dict(track=i+1, start=9*i, join=9*i+3, end=9*i+9,
                             room=names[track['roomId']], title=track['title'],
                             assetId=track['assetId'], offsetFrames=len(pcm)-3*RATE,
                             export=track['export'], sha256=track['exportSha256']))
    target = OUT/BASE/'audition.mp3'
    encode(np.concatenate(clips), target, 192)
    actual = decode(target)
    assert actual.shape == (len(clips)*9*RATE, 2)
    report = dict(duration=len(actual)/RATE, hz=RATE, fadeSeconds=.2, events=timeline,
                  decoded=meter(actual), sha256=sha(target))
    assert report['decoded']['truePeakDb'] < -2
    write(OUT/BASE/'audition.json', report)
    print(report['sha256'], report['decoded'])


if __name__ == '__main__':
    reel()
