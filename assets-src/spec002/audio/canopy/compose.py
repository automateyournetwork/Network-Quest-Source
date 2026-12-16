# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Quiet Bell. An original, circular 32-bar miniature for the Canopy."""
import json
import math
import struct

import numpy as np
import soundfile as sf
from mix import RATE, OUT, distribute, sha

# 6/8, dotted quarter = 80.  Each bar is 1.5 seconds.  The clock tower,
# boiler and observatory have separate voices moving across the stereo field.
BAR = 6
BEAT = .25
LENGTH = 32 * BAR
TAU = math.tau
# Each voicing holds [low note, chord tones in the order struck].
CHORDS = {
    'd': [38, 57, 62, 65, 69, 76],       # Dm add9
    'g': [43, 59, 62, 67, 71, 76],       # G6
    'C': [36, 55, 64, 67, 69, 74],       # C 6/9
    'A': [45, 55, 61, 64, 69, 76],       # A7
    'F': [41, 57, 60, 65, 69, 76],       # Fmaj7
    'e': [40, 55, 62, 64, 71, 74],       # Em7
    'a': [45, 57, 60, 64, 67, 72],       # Am7
    'B': [34, 53, 62, 65, 69, 74],       # B-flat maj7
    's': [45, 55, 62, 64, 69, 74],       # A7sus4
}
# bar, low pulse and arpeggio pattern, melodic entry in eighths,
# then (MIDI note, duration). An empty phrase is a rest.
CHART = [
    ('d',0,1,[(74,1), (77,1), (81,2), (76,1)]),
    ('g',1,0,[(79,2.5),(76,.5),(74,1)]),
    ('C',0,2,[(72,.75),(74,.25),(76,2)]),
    ('a',2,1,[(69,1),(72,.5),(71,.5),(69,2)]),
    ('F',1,1,[(69,1),(72,1),(77,2),(76,1)]),
    ('e',0,0,[(74,2),(71,1),(67,2)]),
    ('g',1,1.5,[(69,.5),(71,1),(74,2)]),
    ('A',2,0,[(73,2),(69,2)]),
    ('d',0,0,[(74,3),(69,1),(65,1),(64,1)]),
    ('B',1,0,[(62,3)]),
    ('F',0,1,[(65,1),(69,1),(72,2),(76,1)]),
    ('g',1,0,[(74,2),(71,1),(67,2)]),
    ('e',2,2,[(67,1),(71,2),(74,1)]),
    ('d',0,0,[(77,3),(76,1),(74,1),(69,1)]),
    ('s',1,0,[(67,1.5),(69,1.5),(74,2)]),
    ('A',2,0,[(73,2.5)]),
    ('e',3,1,[(71,2),(67,1),(64,1)]),
    ('g',3,2,[(62,1),(67,2),(69,1)]),
    ('d',3,0,[(69,4.5)]),
    ('a',3,2,[(64,1),(67,1),(72,1)]),
    ('C',3,0,[(76,3),(74,1),(72,1)]),
    ('F',1,1,[(69,1),(72,1),(77,3)]),
    ('g',2,0,[(76,2),(74,1),(71,2)]),
    ('s',2,1,[(69,3)]),
    ('d',0,1,[(74,1),(77,.75),(79,.25),(81,2),(76,1)]),
    ('g',1,0,[(79,2.5),(76,.5),(74,1)]),
    ('F',0,1,[(77,1.5),(76,.5),(72,1),(69,1)]),
    ('C',1,0,[(67,3),(64,1),(67,.5),(69,.5)]),
    ('B',2,0,[(70,2),(69,1),(65,2)]),
    ('g',0,1,[(67,1),(71,1),(74,2),(76,1)]),
    ('s',1,0,[(74,1),(69,2),(67,2)]),
    ('A',2,0,[(64,2),(61,1),(57,1)]),
]
# Stable MIDI tracks. The actual synthesis below uses no sampled instruments.
TRACKS = [
    ('Ash bass', 32, .05, .19),
    ('Birch hammers', 15, -.39, .12),
    ('Cedar glass', 8, .37, .115),
    ('Alder reed', 71, -.07, .095),
    ('Station air', 89, .06, .054),
    ('Escapement', 115, -.18, .042),
]


def sequence():
    notes = [[] for _ in TRACKS]

    def note(track, offset, pitch, length, velocity):
        assert 0 <= offset < LENGTH and offset + length <= LENGTH + .0001
        notes[track].append([round(offset*240), pitch, round(length*240), velocity])

    fig = [[(0,1),(1,2),(2,3),(4,4)],[(0,2),(1,4),(3,3),(4,2),(5,1)],
           [(0,1),(2,3),(3,4)],[(0,1),(3,3),(4.5,2)]]
    for i, (key, index, entry, phrase) in enumerate(CHART):
        chord = CHORDS[key]
        at = i * BAR
        note(0, at, chord[0], 2.9 if index == 3 else 2, 81 + (i%3)*3)
        if index in (0, 1):
            note(0, at + 3, chord[0]+7, 1.75, 62)
        if i in (3,7,11,15,23,27):
            note(0, at + 5, CHORDS[CHART[i+1][0]][0]-1, .65, 56)
        for b, j in fig[index]:
            note(1, at+b+(0.026 if b%3==1 else 0), chord[j], .86, [60,46,53,61,52,42][int(b)])
        lead = 3 if (8 <= i < 16 or 20 <= i < 24 or 28 <= i < 32) else 2
        t = entry
        for pitch, length in phrase:
            note(lead, at+t, pitch, length*(.91 if lead==3 else .81), 85 if t%3 == 0 else 77)
            t += length
        if i in (1,5,9,12,14,18,21,25,27,30):
            note(2 if lead==3 else 3, at+4, chord[4], 1.5, 49)
        if i < 16 or i >= 20:
            for n in (chord[1],chord[2],chord[3]):
                note(4, at+.06, n, 5.6, 55 if i<8 else 68)
        if i < 16 or 23 <= i < 31:
            note(5, at+2, 79, .24, 48)
            note(5, at+3, 69, .45, 62)
            if index == 1:
                note(5, at+5.5, 79, .24, 31)
    return notes


def midi(parts):
    def variable(i):
        v = bytes([i & 127])
        while i > 127:
            i >>= 7
            v = bytes([(i & 127) | 128]) + v
        return v

    def chunk(tag, data):
        return tag + struct.pack('>I',len(data)) + data

    def track(label, events):
        data = b'\x00\xff\x03' + variable(len(label)) + label.encode('ascii')
        last = 0
        for tick, e in sorted(events):
            data += variable(tick-last) + e
            last = tick
        return chunk(b'MTrk', data + variable(LENGTH*240-last) + b'\xff\x2f\x00')

    body = chunk(b'MThd',struct.pack('>HHH',1,1+len(parts),480))
    body += track('The Quiet Bell', [(0,b'\xff\x51\x03\x07\xa1\x20'),(0,b'\xff\x58\x04\x06\x03\x24\x08')])
    for n, events in enumerate(parts):
        name, program, pan, _ = TRACKS[n]
        channel = [(0, bytes([192+n,program])), (0,bytes([176+n,10,round(64+pan*63)]))]
        for pos, pitch, duration, velocity in events:
            channel.extend([(pos, bytes([144+n,pitch,velocity])),(pos+duration,bytes([128+n,pitch,0]))])
        body += track(name, channel)
    return body


def timbre(track, pitch, length):
    attack, tail = [(.006,.14),(.002,.24),(.004,.69),(.043,.132),(.33,.36),(.002,.068)][track]
    t = np.arange(int((length+tail)*RATE))/RATE
    phase = TAU*t*440*2**((pitch-69)/12)
    env = np.minimum(t/attack, 1)*np.exp(-6*np.maximum(0,t-length)/tail)
    env *= np.clip((length+tail-t)/.01, 0, 1)
    sin = np.sin
    if track == 0:  # bass with the click of a short wound string
        a = sin(phase + .55*sin(phase*2)*np.exp(-t*23)) + .27*sin(phase*2) + .12*sin(phase*3)
        env *= np.exp(-t*2.1)
    elif track == 1:
        a = sin(phase+1.36*sin(2.005*phase)*np.exp(-t*21)) + .28*sin(2.012*phase)
        env *= np.exp(-t*6)
    elif track == 2:
        a = sin(phase+1.26*sin(3.003*phase)*np.exp(-t*12))
        a += .22*sin(2.006*phase)*np.exp(-t*4)+.13*sin(4.11*phase)*np.exp(-t*12)
        env *= np.exp(-t*2.3)
    elif track == 3:
        p = phase + .22*sin(TAU*4.9*t)*np.minimum(t/.28,1) - .83*(1-np.exp(-t*41))
        a = sin(p)+.21*sin(2*p)+.27*sin(3*p)+.09*sin(5*p)
        env *= .89+.09*sin(TAU*4.8*t)
    elif track == 4:
        a = .6*sin(phase*.998)+.55*sin(phase*1.0027)+.12*sin(2*phase)
    else:
        a = sin(phase)+.57*sin(phase*2.61)+.18*sin(phase*5.11)
        env *= np.exp(-t*56)
    return a*env


def music():
    location = OUT/'score'
    location.mkdir(parents=True, exist_ok=True)
    parts = sequence()
    names = ['clockwork','bowls']
    layers = np.zeros((2, int(LENGTH*BEAT*RATE), 2), dtype=np.float64)
    for n, part in enumerate(parts):
        _, _, pan, gain = TRACKS[n]
        for pos, pitch, duration, velocity in part:
            x = timbre(n, pitch, duration*BEAT/240) * gain * velocity/100
            # The decay of the last chord continues into the first bar.
            loc = (round(pos*RATE*BEAT/240) + np.arange(len(x))) % layers.shape[1]
            layers[int(n in (2,3,4)),loc] += x[:,None]*np.sqrt([.5-pan/2,.5+pan/2])
    for layer in layers:
        dry = layer.copy()
        for dt, amount in ((.029,.09),(.046,.073),(.123,.047),(.37,.097),(.625,.047),(.872,.027)):
            layer += np.roll(dry[:,::-1], round(dt*RATE), axis=0)*amount
        assert np.max(np.abs(layer))<1
    score = location/'quiet-bell.mid'
    score.write_bytes(midi(parts))
    instruments = [dict(name=name, program=program, pan=pan, gain=gain, notes=part)
                   for (name, program, pan, gain),part in zip(TRACKS,parts)]
    (location/'events.json').write_text(json.dumps(dict(name='The Quiet Bell', bars=len(CHART),
        meter='6/8', ticksPerQuarter=480, quarterBpm=120, totalTicks=LENGTH*240,
        columns=['start tick','pitch','duration ticks','velocity'], tracks=instruments),
        ensure_ascii=False, separators=(',',':'))+'\n')
    stems = []
    for name, layer in zip(names, layers):
        target = location/(name + '.flac')
        sf.write(target, layer, RATE, subtype='PCM_24')
        stems.append(dict(stem=name, sha256=sha(target)))
    # Sum the editable stems again from disk to make the chain exact.
    combined = sum(sf.read(location/(name+'.flac'))[0] for name in names)
    track = distribute('quiet-bell', 'music', combined)
    track.update(stems=stems, midiSha256=sha(score), notes=sum(map(len,parts)))
    return [track]


if __name__ == '__main__':
    print(music())
