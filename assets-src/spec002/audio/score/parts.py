# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Iron City · seven scores. Durations are eighths. Dash is a rest.
A space moves to the next note. A slash changes its written length.
Each bar line starts a fresh measure, leaving unused time as a breath.
"""
from dataclasses import dataclass, field

PPQ = 480


def midi_note(name):
    accidental = {'': 0, 'b': -1, '#': 1}[name[1:-1]]
    return 12 * (int(name[-1]) + 1) + 'C D EF G A B'.index(name[0]) + accidental


@dataclass
class Part:
    name: str
    instrument: str
    program: int    # zero-based GM for editors only
    pan: float
    gain: float
    stem: str
    notes: list = field(default_factory=list)


class Score:
    def __init__(self, meter, bpm, bars, caption, parts):
        self.meter, self.bpm, self.bars, self.caption = meter, bpm, bars, caption
        num, den = map(int, meter.split('/'))
        self.bar = num * 8 // den
        self.tracks = {p[0]: Part(*p) for p in parts}

    def strike(self, part, bar, at, note, duration, velocity):
        start = round((bar * self.bar + at) * PPQ / 2)
        length = round(duration * PPQ / 2)
        pitch = midi_note(note) if isinstance(note, str) else note
        assert 0 <= at < self.bar and start + length <= self.bars * self.bar * PPQ // 2
        assert 0 < velocity <= 127 and 0 < pitch <= 127 and length > 0
        self.tracks[part].notes.append([start, pitch, length, velocity])

    def line(self, part, first, music, strength=75, gate=.91, delay=0):
        for i, measure in enumerate(music.split('|')):
            at = delay
            for token in measure.split():
                name, _, value = token.partition('/')
                duration = float(value or 1)
                if name != '-':
                    v = strength + (7 if at == delay else 2 if at % 2 == 0 else -4)
                    if duration <= .5:
                        v -= 7
                    self.strike(part, first+i, at, name, duration*gate, v)
                at += duration
            assert at <= self.bar + delay, (part, first+i, measure)

    def bed(self, part, bar, chord, length, velocity, start=0):
        for i, pitch in enumerate(chord):
            self.strike(part, bar, start+.035*i, pitch, length-.035*i, velocity-i*3)


# Root and three open voices. Omit the bass from the upper manuals.
VOICINGS = {
    'd':   'D2 A3 D4 F4',     'd9':  'D2 F3 C4 E4',     'D':   'D2 A3 D4 F#4',
    'D7':  'D2 F#3 C4 D4',    'Ds':  'D2 A3 C4 G4',     'D/A': 'A2 F#3 A3 D4',
    'g':   'G2 G3 Bb3 D4',    'g9':  'G2 Bb3 D4 A4',    'G':   'G2 G3 B3 D4',
    'G6':  'G2 B3 D4 E4',     'G/B': 'B2 G3 D4 G4',     'G/D': 'D2 G3 B3 D4',
    'G7':  'G2 F3 B3 D4',     'C':   'C2 G3 C4 E4',     'C9':  'C2 G3 D4 E4',
    'C/E': 'E2 G3 C4 E4',     'C7':  'C2 G3 Bb3 E4',    'C/G': 'G2 G3 C4 E4',
    'a':   'A2 A3 C4 E4',     'a7':  'A2 G3 C4 E4',     'A':   'A2 A3 C#4 E4',
    'A7':  'A2 G3 C#4 E4',    'As':  'A2 G3 D4 E4',     'A9':  'A2 G3 B3 E4',
    'e':   'E2 G3 B3 E4',     'e7':  'E2 G3 B3 D4',     'E7':  'E2 G#3 B3 D4',
    'B':   'Bb2 F3 Bb3 D4',   'B6':  'Bb2 G3 D4 F4',    'B/F': 'F2 Bb3 D4 F4',
    'F':   'F2 A3 C4 F4',     'F6':  'F2 A3 C4 D4',     'F/A': 'A2 F3 C4 F4',
    'F7':  'F2 A3 C4 Eb4',    'Eb':  'Eb2 G3 Bb3 Eb4',  'Bb/D':'D2 Bb3 D4 F4',
    'c':   'C2 G3 C4 Eb4',    'c6':  'C2 A3 C4 Eb4',    'b':   'B2 F#3 B3 D4',
}


def harmony(keys):
    return [[midi_note(n) for n in VOICINGS[k].split()] for k in keys.split()]


def customs():
    # Four-bar calls over iron. A shorter answer follows in the register
    # below, then the reed opens upward as the gate begins to move.
    s = Score('4/4', 96, 24, 'A reed calls above the slow beat of a piston.', [
        ('Piston', 'piston', 116, -.05, .16, 'works'),
        ('Counterweight', 'wire', 32, .06, .23, 'works'),
        ('Gate teeth', 'tine', 10, .43, .105, 'works'),
        ('Clerk', 'reed', 71, -.19, .138, 'gallery'),
        ('Bellows', 'bellows', 21, .21, .069, 'gallery'),
    ])
    chords = harmony('d d9 G C/E F g As A7  d F/A B G a7 G6 As A7  d C/E F G6 B G As A7')
    s.line('Clerk', 0, '- D4 F4 A4/2 E4/2 | D4/4 -/2 A3 C4 | D4/3 B3 D4 G4/2 | E4/4')
    s.line('Clerk', 4, '- A3 C4 F4/3 A4 | Bb4/3 G4 D4/3 | E4/2 G4/2 D4/3 | C#4/4')
    s.line('Clerk', 8, 'D4/3 A3 F3/2 | -/3 A3 C4/2 A3 | Bb3/4 - D4/2 | B3/3 A3 G3/3', 65)
    s.line('Clerk', 12, '-/3 A3 C4/2 E4 | D4/2 B3/2 G3/3 | -/2 A3 B3 D4/3 | E4/2 C#4/2', 67)
    s.line('Clerk', 16, '- D4 F4 A4/2 E4/2 A4 | G4/3 E4 C4/3 | - C4/2 F4 A4/3 | B4/3 A4 G4/3', 80)
    s.line('Clerk', 20, 'F4/3 D4 Bb3/3 | - B3 D4 G4/3 E4 | D4/3 E4 G4/2 E4 | C#4/3 A3/2')
    s.line('Gate teeth', 1, '-/4 A4/2 E5 | | -/5 C5 G4 | | -/5 Bb4 D5 | | -/4 E5 C#5 A4', 48)
    s.line('Gate teeth', 9, '-/2 C5 A4 F4/2 | -/4 D5 F5 | -/2 B4 A4 G4/2 | -/4 E5 C5', 58)
    s.line('Gate teeth', 13, '-/3 G4 B4 D5 | -/4 E5 D5 | -/4 A4 E5 C#5', 50)
    for i, (bass, *upper) in enumerate(chords):
        quiet = 8 <= i < 16
        s.strike('Piston', i, 0, 'D2', 1, 62 if quiet else 81)
        s.strike('Counterweight', i, .04, bass, 3.55 if quiet else 2.5, 82)
        if not quiet or i in (12, 14):
            s.strike('Piston', i, 4, 'A2', .83, 57)
            s.strike('Counterweight', i, 4.03, bass+12 if i % 3 == 1 else upper[0]-12, 2.3, 61)
        if i in (3, 7, 11, 15, 19, 23):
            s.strike('Counterweight', i, 7, chords[(i+1) % len(chords)][0]+11, .74, 48)
        s.bed('Bellows', i, upper, 6.55 if quiet else 4.82, 55 if quiet else 64, .21 if quiet else 1.13)
    return s


def exchange():
    # A tilted waltz. The west bell seldom completes its own sentence.
    # Hand the downbeat to the answering bell in bars 17–24.
    s = Score('3/4', 125, 32, 'Two handbells trade a tune above a plucked walking bass.', [
        ('Walking bass', 'gut', 45, -.06, .225, 'works'),
        ('Felt piano', 'felt', 0, .19, .088, 'works'),
        ('West bell', 'bell', 14, -.43, .099, 'gallery'),
        ('East bell', 'bronze', 14, .48, .105, 'gallery'),
        ('Shops', 'bellows', 21, -.14, .053, 'gallery'),
    ])
    chords = harmony('G G/B C C/E F C/E a D7 G G6 e7 a C G/B Ds D7 '
                     'e e7 C C9 a7 G/B C D7 G G/B C F C/E a7 Ds D7')
    bass = ('G2/2 B2/2 D3/2 | B2/2 D3/2 B2/2 | C3/2 G2/2 C3/2 | E2/2 G2/2 C3/2 | '
            'F2/2 A2/2 F2/2 | E2/2 G2/2 C3/2 | A2/2 E3/2 C3/2 | D3/3 A2 F#2/2 | '
            'G2/2 D3/2 B2/2 | G2/2 B2/2 F#2/2 | E2/2 G2/2 B2/2 | A2/2 C3/2 E3/2 | '
            'C3/2 G2/2 E2/2 | B2/2 G2/2 B2/2 | D3/2 A2/2 G2/2 | F#2/3 D2/2 | '
            'E2/4 B2/2 | E3/3 D3/2 | C3/4 G2/2 | E2/3 G2/2 | '
            'A2/4 E3/2 | B2/3 G2/2 | C3/2 E3/2 C3/2 | D3/3 F#2/2 | '
            'G2/2 B2/2 D3/2 | B2/2 G2/2 B2/2 | C3/2 E3/2 C3/2 | F2/3 A2/2 | '
            'E2/2 G2/2 C3/2 | A2/2 C3/2 E3/2 | D3/2 A2/2 G2/2 | F#2/2 D2/2 F#2/2')
    s.line('Walking bass', 0, bass, 79, .73)
    s.line('West bell', 0, 'D5/2 B4 G4 | -/4 B4 | E5/3 D5 | | C5 A4 F4/2 | -/4 G4 | A4/2 C5/2 |', 71)
    s.line('East bell', 0, '-/4 G5 | D5/3 G4 | -/4 C5 G4 | E4/4 | -/4 A4 | G4/2 E4 | -/4 E5 | D5/2 A4 F#4/2', 64)
    s.line('West bell', 8, 'G4/3 D5 | -/2 E5 D5 B4 | G4/2 B4/2 | | G4 E4 C4/2 | B3/3 D4 | A4 G4 D4/2 |', 65)
    s.line('East bell', 8, '-/4 B4 | D5 | -/4 E5 D5 | C5/2 B4 A4 | -/4 E4 G4 | -/4 D5 | -/4 G4 | F#4/4', 63)
    s.line('East bell', 16, 'B4/2 E5/3 | G5/3 E5 | D5/2 C5/3 | G4/3 | A4/2 C5/2 | D5/2 B4/2 | E5/2 G5/2 | F#5/3', 67)
    s.line('West bell', 16, '-/4 G4 | -/4 B4 | -/4 E4 | -/3 G4 E4 | -/4 E4 | -/4 G4 | -/4 C5 | -/3 A4 D4', 56)
    s.line('West bell', 24, 'D5/2 B4 G4 | -/4 B4 | C5 E5 G5/2 | A5/2 F5 | -/2 G4 C5 | A4/2 E4 | D4 G4 A4/2 |', 69)
    s.line('East bell', 24, '-/4 G5 | D5/3 G4 | -/4 E5 | -/3 C5 A4 | G4/2 | -/3 E5 C5 | -/4 G5 | F#5/2 A4 D5', 64)
    for i, (_, *upper) in enumerate(chords):
        if 16 <= i < 24:
            s.bed('Shops', i, upper, 5.45, 64)
        else:
            s.bed('Felt piano', i, upper, 1.43, 58, 2.09)
            if i % 4 != 3:
                s.bed('Felt piano', i, upper[1:], 1.14, 47, 4.06)
    return s


def quay():
    # A barcarolle in four seven-bar breaths. Three notes from the harp
    # turn into the mute's long reply. Let the fourth phrase hang on the V.
    s = Score('6/8', 100, 28, 'A muted horn answers a harp as the bass rocks in six-eight.', [
        ('Mooring', 'gut', 45, -.03, .214, 'works'),
        ('Keel', 'bow', 42, .04, .075, 'works'),
        ('Swell', 'glass', 92, .25, .046, 'works'),
        ('Letter harp', 'harp', 46, -.32, .142, 'gallery'),
        ('Quay mute', 'mute', 59, .27, .118, 'gallery'),
    ])
    chords = harmony('F F6 B/F F/A g C7 F d a7 B F/A g9 C7 F '
                     'B F/A Eb B/F g c6 C7 F F6 B/F F/A g C9 C7')
    s.line('Letter harp', 0, 'A4 C5 F5/2 C5 | D5/2 A4 F4/2 | Bb4 D5 F5/2 D5 | C5/2 A4 F4/2 | G4 Bb4 D5/2 | E5/2 C5 G4/2 | F4/3', 72)
    s.line('Quay mute', 2, '-/3 F4/2 | A4/3 C5/2 | Bb4/3 G4/2 | E4/2 G4 Bb4/2 | A4/4', 73)
    s.line('Quay mute', 7, 'F4/3 A4/2 | E4/4 | - D4 F4 Bb4/2 | A4/3 F4/2 | G4/2 A4 Bb4/2 | C5/3 E4/2 | F4/4', 77)
    s.line('Letter harp', 7, '-/3 F5 A4 | -/3 E5 C5 | D5/3 F5 | -/4 C5 | -/3 A4 D5 | -/3 G4 C5 | A4 C5 A4 F4/2', 61)
    s.line('Quay mute', 14, 'D4/3 F4/2 | C4/4 | Eb4/2 G4 Bb4/2 | F4/4 | - G4 Bb4 D5/2 | C5/3 A4/2 | G4/3 E4/2', 65)
    s.line('Letter harp', 14, '-/3 F5 D5 | C5 A4 F4/2 | -/3 Bb4 Eb5 | D5 Bb4 F4/2 | G4/2 D5 | -/3 Eb5 C5 | E5 C5 G4/2', 62)
    s.line('Letter harp', 21, 'A4 C5 F5/2 C5 | D5/2 A4 F4/2 | Bb4 D5 F5/2 G5 | A5/2 E5 C5/2 | D5 Bb4 G4/2 D4 | E4 G4 C5/2 | Bb4 G4 E4/2', 70)
    s.line('Quay mute', 22, '-/3 D4/2 | F4/3 Bb4/2 | C5/3 A4/2 | Bb4/3 G4/2 | E4/3 D4/2 | C4/4', 69)
    for i, (bass, *upper) in enumerate(chords):
        s.strike('Mooring', i, 0, bass, 2.69, 76)
        s.strike('Mooring', i, 3.05, upper[0]-12, 1.93, 63)
        if i % 7 < 6:
            s.bed('Swell', i, upper, 4.63, 54, .62)
        if 7 <= i < 21:
            s.strike('Keel', i, .19, upper[1]-12, 5.3, 66)
    return s


def dyers():
    # The two shuttles run in opposite directions. Listen for the change
    # from 2+2+3 to 3+2+2 as the glass climbs into the unoccupied register.
    s = Score('7/8', 125, 28, 'Loom shuttles tap in groups of seven under a held glass chord.', [
        ('Left shuttle', 'wood', 12, -.46, .141, 'works'),
        ('Right shuttle', 'wire', 15, .36, .126, 'works'),
        ('Treadle', 'felt', 0, .06, .21, 'works'),
        ('Dyed glass', 'glass', 92, -.11, .075, 'gallery'),
        ('Warp', 'silk', 107, .09, .119, 'gallery'),
    ])
    chords = harmony('a e7 F6 C9 d9 e7 a G6 F G e a d E7 a7 '
                     'G6 F C/E d9 e7 F G6 a e7 F d As E7')
    s.line('Warp', 0, '- E4 A4/2 C5 B4 | G4/3 E4/2 D4 | F4 A4 C5/2 D5/2 | E5/3 G4/2', 71)
    s.line('Warp', 4, '- A4 D5/2 F5 E5 | B4/3 G4 B4/2 | A4/4 | -/4 G4 B4', 70)
    s.line('Warp', 8, 'C5/2 A4 F4/2 G4 | B4/2 G4 D4/3 | -/3 E4 G4 B4 | C5/4 A4', 75)
    s.line('Warp', 12, 'A4/2 F4 D4/3 | B3 E4 G#4/2 B4/2 | C5/2 E5 A4/2 G4 | E4/3 D4/2', 70)
    s.line('Warp', 16, '-/3 A3 C4 F4 | G4/2 E4 C4/3 | D4/3 - A4/2 | B4/3 G4/2', 63)
    s.line('Warp', 20, 'C5/2 A4 F4/2 C5 | D5/3 E5 G5/2 | - E5 A4/2 C5 B4 | G4/3 E4/2 D4', 74)
    s.line('Warp', 24, 'F4 A4 C5/2 A4/2 | D5/3 A4 F4/2 | E4/2 D4 A3/2 D4 | B3 E4 G#4/2 B4', 66)
    for i, (bass, *upper) in enumerate(chords):
        pattern = i // 7
        left, right = [
            ([0, 2, 4], [1.5, 3, 5.5]),
            ([0, 3, 5], [1, 2.5, 4, 6]),
            ([0, 2, 5], [1.5, 4.5]),
            ([0, 2, 4], [1.5, 3.5, 5, 6]),
        ][pattern]
        if i in (6, 13, 20, 27):
            right = right[:1]
            left = left[:2]
        s.bed('Dyed glass', i, upper, 6.74, 59+(i % 4)*3)
        s.strike('Treadle', i, 0, bass, 3.11, 89)
        if pattern != 2:
            s.strike('Treadle', i, left[-1]+.04, bass+12, 1.5, 62)
        for j, at in enumerate(left):
            s.strike('Left shuttle', i, at, upper[j], .54, [57, 49, 62][j])
        for j, at in enumerate(right):
            s.strike('Right shuttle', i, at+.03, upper[-(j % 3)-1], .63, 48 if j % 2 else 57)
    return s


def court():
    # The scale moves in halves. The low stopped horn states the first
    # half and a bassoon returns the contour one measure later.
    s = Score('4/4', 80, 20, 'A low horn and bassoon trade phrases above a bowed drone.', [
        ('Court bass', 'bow', 43, -.09, .113, 'works'),
        ('Feet', 'skin', 47, .07, .13, 'works'),
        ('Balance', 'tine', 10, .33, .071, 'works'),
        ('Seal horn', 'horn', 60, -.27, .123, 'gallery'),
        ('Second clerk', 'bassoon', 70, .22, .128, 'gallery'),
        ('Gallery', 'bellows', 21, -.06, .052, 'gallery'),
    ])
    chords = harmony('g Bb/D c6 D7  g F Eb D7  B F/A g c6  Eb B/F Ds D7  g Eb c6 D7')
    s.line('Seal horn', 0, 'G3/3 D4 Bb3/2 A3 | G3/4 | Eb3/3 G3 A3/2 C4 | D4/4')
    s.line('Second clerk', 1, '-/2 Bb2/3 D3 F3 | G3/3 Eb3/2 | -/2 F#3/2 E3 D3/2 | G2/4', 70)
    s.line('Seal horn', 4, '-/2 G3/2 Bb3/2 D4 | C4/3 A3 F3/2 | Eb3/3 Bb3 G3/2 F3 | F#3/5', 69)
    s.line('Second clerk', 5, '-/3 F3 A3/2 C4 | Bb3/3 G3 Eb3/3 | A2/2 D3/2 F#3/3 | F3/3 D3', 67)
    s.line('Seal horn', 9, '-/4 F3/2 A3 | Bb3/4 | -/4 A3 C4 Eb4 | G4/4', 64)
    s.line('Second clerk', 8, 'Bb3/3 D4 F4/2 D4 | C4/3 A3 F3/2 | G3/2 D3 G3/2 Bb3 | C4/3 G3/3', 72)
    s.line('Seal horn', 13, 'F4/3 D4 Bb3/3 | A3/3 G3 D3/3 | F#3/3 A3/3', 71)
    s.line('Second clerk', 12, 'Eb3/2 G3 Bb3/3 | F3/3 Bb2/3 | D3/4 | -/2 F#3 E3 D3/3', 67)
    s.line('Seal horn', 16, 'G3/3 D4 Bb3/2 A3 | G3/5 | Eb3/3 G3 C4/2 A3 | D4/3 A3/2', 78)
    s.line('Second clerk', 16, 'G2/4 | -/2 Eb3/2 G3 Bb3/2 | A3/3 G3 Eb3/2 | F#3/4 D3/2', 63)
    for i, (bass, *upper) in enumerate(chords):
        if i % 2 == 0:
            s.strike('Court bass', i, 0, 'D2' if i < 8 or i >= 14 else 'F2', 15.85, 61)
        if i not in (8, 9, 10, 11, 19):
            s.strike('Feet', i, 0, bass, 1.8, 69)
            s.strike('Feet', i, 4.04, bass+12, .75, 47)
        if i % 4 in (1, 3):
            s.strike('Balance', i, 5, upper[1], 1.7, 51)
            if i % 4 == 1:
                s.strike('Balance', i, 6.52, upper[2], .96, 39)
        s.bed('Gallery', i, upper, 7.21, 53, .27)
    return s


def ferry():
    # The two drums turn at the same rate. The apparent turn changes from
    # 3+2 to 2+3 because the metal pickup moves across the wooden strokes.
    s = Score('5/8', 100, 36, 'Wood and metal interlock in five, over a moving bass.', [
        ('Oak drum', 'wood', 12, -.37, .157, 'works'),
        ('Iron drum', 'pan', 114, .39, .115, 'works'),
        ('Cable', 'wire', 33, .03, .194, 'works'),
        ('Ferryman', 'flute', 77, -.21, .106, 'gallery'),
        ('Passenger', 'silk', 107, .23, .098, 'gallery'),
    ])
    chords = harmony('e D C G/B a G6 D/A b e G6 C D  '
                     'G e7 a7 D7 G G/B C A7 D C9 b D  '
                     'e D C G/B a7 G6 D7 b C a7 b D')
    s.line('Ferryman', 0, 'E4 G4 B4/2 | A4/3 F#4 | G4 E4 C4/2 | D4/3 | E4 G4 A4/2 | B4/3 G4 | F#4 E4 D4/2 | B3/3', 74)
    s.line('Passenger', 2, '-/3 C5 G4 | B4/2 G4 | -/3 E4 C4 | D4/2 B3 | -/3 F#4 A4 | B4/2 D5', 62)
    s.line('Ferryman', 8, 'B3 E4 G4/2 | D4 G4 B4/2 | C5/2 G4 E4 | F#4/3', 71)
    s.line('Passenger', 10, '-/2 E5 G5 | A5/2 F#5 | G5 D5 B4/2 | G4/3 B4 | C5 E5 A4/2 | F#4/3', 68)
    s.line('Ferryman', 12, 'B3/2 D4 | -/2 G4 E4 | A3/2 C4 | -/2 A3 D4 | B3/2 D4 G4 | A4 B4 D5/2 | C5/2 G4 E4 | C#4/2 A3', 64)
    s.line('Passenger', 16, 'G4 B4 D5/2 | G5/3 | E5 C5 G4/2 | A4/3 E5 | D5 A4 F#4/2 | E4 G4 C5/2 | B4/2 F#4 D4 | A4/3', 69)
    s.line('Ferryman', 20, '-/2 A3 D4 | -/2 C4 E4 | -/2 D4 B3 | F#4/3', 63)
    s.line('Ferryman', 24, 'E4 G4 B4/2 | A4/2 F#4 D4 | G4 E4 C4/2 | D4/3 | E4 G4 A4/2 | B4/3 G4 | F#4 E4 D4/2 | B3/3', 74)
    s.line('Passenger', 25, '-/2 A4 D5 | -/2 G4 C5 | B4 G4 D4/2 | -/2 E4 A4 | -/2 G4 B4 | A4/2 C5 | B4/3', 59)
    s.line('Ferryman', 32, 'C4 E4 G4/2 | A4/2 G4 E4 | F#4/2 D4 B3 | D4/2 F#4', 67)
    for i, (bass, *upper) in enumerate(chords):
        turn = 12 <= i < 24
        s.strike('Cable', i, 0, bass, 1.96 if turn else 2.74, 83)
        if i % 4 != 3:
            s.strike('Cable', i, 2 if turn else 3, upper[0]-12, 1.3, 61)
        for j, at in enumerate((0, 2, 3.5) if turn else (0, 1.5, 3)):
            if i % 6 != 5 or j == 0:
                s.strike('Oak drum', i, at, upper[(j + i//4) % 3], .51, [69, 54, 64][j])
        for j, at in enumerate((1, 3, 4) if turn else (1, 2.5, 4)):
            if i % 6 != 5 or j == 1:
                s.strike('Iron drum', i, at+.035, upper[(2-j+i//6) % 3]+12, .71, [47, 52, 44][j])
    return s


def hearing():
    # Three benches of four bars in 3/2. Swell is an actual reply, with
    # its own notes and phrasing. Leave the docket on a single open A.
    s = Score('3/2', 80, 12, 'An organ phrase echoes across the hall and settles on one note.', [
        ('Pedal', 'pedal', 19, .01, .146, 'works'),
        ('Chairs', 'glass', 92, -.02, .043, 'works'),
        ('Great', 'organ', 19, -.31, .107, 'gallery'),
        ('Swell', 'flue', 20, .38, .092, 'gallery'),
    ])
    chords = harmony('d9 C/E F6 As g F/A B A7 d9 G6 As A9')
    s.line('Great', 0, 'A3/3 D4 F4/2 E4/4 | C4/5 | A3/2 C4 D4/3 F4/2 A4/2 | G4/4 E4/4', 74, .97)
    s.line('Swell', 0, '-/6 A4/2 D5 F5/2 | E5/4 C5/3 G4/3 | F4/4 -/2 A4 C5 D5/3 | E5/4 D5/2 A4/3', 54)
    s.line('Great', 4, 'G3/2 D4/3 Bb3/2 A3/3 | F3/4 A3/2 C4/4 | D4/3 F4 G4/2 F4/3 D4/2 | C#4/5 A3/4', 69, .97)
    s.line('Swell', 4, '-/4 G4/2 D5/3 Bb4/2 | A4/4 F4/2 C5/3 | Bb4/5 -/2 F5/2 D5 | E5/3 C#5 A4/4', 51)
    s.line('Great', 8, 'A3/3 D4 F4/2 E4/4 | B3/4 D4/3 G4/3 | E4/3 D4 A3/3 E4/2 | A3/11.7', 71, .98)
    s.line('Swell', 8, '-/6 A4/2 D5 F5/2 | E5/4 B4/2 G4/3 | A4/2 E5 D5/3 A4/3', 53)
    for i, (bass, *upper) in enumerate(chords[:-1]):
        s.strike('Pedal', i, .03, bass, 11.55 if i < 10 else 8.5, 63)
        s.bed('Chairs', i, upper, 10.63 if i < 10 else 6, 60 if i < 9 else 46, .22)
    return s


SCORES = {'C01': customs, 'C03': exchange, 'C04': quay, 'C05': dyers,
          'C07': court, 'C10': ferry, 'C11': hearing}
