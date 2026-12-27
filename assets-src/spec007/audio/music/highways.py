# Copyright 2026 John Capobianco. Code Apache-2.0. Original scores CC-BY-4.0.
"""W17–W24, second book. The G3 lagoon suite in book.py keeps its own hand.
Eighth-note units, a dash rests, / sets length. Numbers of bars start at zero.
The five W24 pieces share no theme. Each ending has its own metre, key,
ensemble and final cadence, and is allowed to stop.
"""
from parts import Score
from book import chords
import glassworks

glassworks.join()


def rails():
    # D minor in the tunnel, F major where the platform lamps begin.
    # The wheels cross a rail joint as a close pair, twice in a bar.
    song = Score('4/4', 120, 36, 'Brushed wheels click over the rail joints. A short cornet call comes out of the tunnel to a reed organ.', [
        ('Wheels', 'brush', 118, -.1, .16, 'track'),
        ('Ticket punch', 'punch', 115, .39, .24, 'track'),
        ('Boiler', 'bass', 32, .03, .31, 'track'),
        ('Bellows', 'organ', 20, -.3, .062, 'track'),
        ('Cornet', 'cornet', 56, -.2, .1, 'platform'),
        ('Low horn', 'horn', 60, .28, .105, 'platform'),
        ('Parlour organ', 'organ', 20, .14, .145, 'platform'),
    ])
    changes = chords({
        'd': 'D2 A3 D4 F4', 'B': 'Bb2 F3 Bb3 D4', 'A': 'A2 G3 C#4 E4', 'As': 'A2 G3 D4 E4',
        'C': 'C3 G3 C4 E4', 'g': 'G2 G3 Bb3 D4', 'dF': 'F2 A3 D4 F4', 'e': 'E2 G3 Bb3 D4',
        'F': 'F2 A3 C4 F4', 'Eb': 'Eb2 G3 Bb3 Eb4',
    }, 'd d B A  d C B As  g dF e A   F B F C  d B g C  F Eb B C   d F g A  B F C d  g dF e A')
    # The call. Repeated note, a turn, then down the stairs.
    song.line('Cornet', 0, '- A4 A4/0.5 Bb4/0.5 A4 F4/2 D4/2 | - D4 F4 A4 D5/2 A4/2 | - Bb4 Bb4/0.5 C5/0.5 D5 Bb4/2 F4/2 | A4/2 - G4 E4 C#4', 76, .62)
    song.line('Cornet', 4, '- A4 A4/0.5 Bb4/0.5 A4 D5/2 F5/2 | E5/2 C5 G4 - E4 G4 C5 | D5/2 Bb4 F4 - Bb4 A4 G4 | A4/2 D4/2 E4/3', 73, .64)
    song.line('Cornet', 8, 'Bb4 - G4 - D5/2 Bb4 G4 | A4 - F4 - D5/2 A4 F4 | G4 Bb4 D5/2 E5/2 D5 Bb4 | C#5/2 E5/2 A4/2', 71, .63)
    song.line('Low horn', 1, '-/5 F3 A3 D4 | | -/5 E3 A3 C#4 | | -/6 G3 E3 | | -/5 A3 G3 E3', 66, .7)
    song.line('Low horn', 8, 'G3/3 D4/2 Bb3/2 | F3/3 D4/2 A3/2 | E3/3 G3/2 Bb3/2 | A3/2 G3/2 E3/3', 62, .8)
    # Platform. The wheezing organ gets a tune long enough to change coaches.
    song.line('Parlour organ', 12, 'F4/3 A4 C5/4 | D5/3 C5 Bb4/4 | A4/3 G4 F4/2 A4/2 | G4/6', 72)
    song.line('Parlour organ', 16, 'F4/3 A4 D5/4 | F5/3 D5 Bb4/4 | D5/2 Bb4/2 G4/4 | E4/2 G4/2 C5/3', 74)
    song.line('Parlour organ', 20, 'A4/3 C5 F5/4 | G5/3 F5 Eb5/2 Bb4/2 | D5/3 C5 Bb4/2 F4/2 | G4/2 E4/2 C4/3', 76)
    song.line('Cornet', 15, '-/2 C4 E4 G4 - C5', 60, .6)
    song.line('Cornet', 18, '-/5 G4 G4/0.5 A4/0.5 Bb4 | -/5 C5 C5/0.5 D5/0.5 E5', 62, .6)
    song.line('Cornet', 22, '-/5 Bb4 Bb4/0.5 C5/0.5 D5 | -/4 E5 C5 G4 A4', 65, .6)
    song.line('Low horn', 12, 'C4/4 A3/4 | Bb3/4 D4/4 | C4/4 A3/4 | E3/2 G3/2 C4/3 | A3/4 F3/4 | D4/4 Bb3/4 | G3/4 Bb3/4 | G3/4 E3/3', 58)
    song.line('Low horn', 20, 'F3/4 A3/4 | Bb3/4 G3/4 | F3/4 D3/4 | E3/4 G3/3', 60)
    # Under way again. Call above, a proper bass line for the horn.
    song.line('Cornet', 24, '- A4 A4/0.5 Bb4/0.5 A4 F4/2 D4/2 | - C5 C5/0.5 D5/0.5 C5 A4/2 F4/2 | - D5 D5/0.5 Eb5/0.5 D5 Bb4/2 G4/2 | C#5/2 - E5 C#5 A4 - G4', 79, .62)
    song.line('Cornet', 28, 'F4/2 Bb4/2 D5/2 F5/2 | C5/3 A4 F4/2 A4/2 | G4 - C5 - E5/2 C5/2 | D5/2 A4/2 F4/3', 76, .7)
    song.line('Cornet', 32, 'Bb4 - G4 - D5/2 Bb4 G4 | A4 - F4 - D5/2 A4 F4 | G4 Bb4 D5/2 E5/2 D5 Bb4 | C#5/2 A4/2 - E4 G4', 73, .63)
    song.line('Low horn', 24, 'D3/4 F3/2 A3/2 | A3/4 F3/2 C3/2 | Bb3/4 G3/2 D3/2 | A3/4 C#4/2 E3/2', 69)
    song.line('Low horn', 28, 'D4/4 Bb3/2 F3/2 | A3/4 C4/3 | G3/4 E3/2 G3/2 | F3/4 D3/3', 68)
    song.line('Low horn', 32, 'G3/2 Bb3/2 D4/3 | F3/2 A3/2 D4/3 | E3/2 G3/2 Bb3/3 | A3/2 G3/2 E3/3', 66)
    for i, (root, a, b, c) in enumerate(changes):
        stop = 12 <= i < 16                     # standing at the platform
        song.strike('Boiler', i, 0, root, 2.4, 78)
        song.strike('Boiler', i, 4.02, a-12, 1.8, 63)
        if i % 4 == 3:
            song.strike('Boiler', i, 6.02, root+12 if root < 45 else root, 1.1, 56)
        if stop:
            for at, note, force in [(0, 'C4', 44), (4, 'C4', 36)]:
                song.strike('Wheels', i, at, note, 1.5, force)
        else:
            for at, note, force in [(0, 'E4', 79), (.52, 'C4', 61), (2, 'G4', 41), (3, 'G4', 34),
                                    (4, 'E4', 70), (4.52, 'C4', 55), (6, 'G4', 43), (7, 'A4', 35)]:
                song.strike('Wheels', i, at, note, .42, force)
        # Punch, exchange, release. Three separate clacks, never on a call.
        if i in (3, 7, 11, 15, 19, 23, 27, 35):
            for at, note, force in [(2, 'G4', 72), (3.5, 'C5', 50), (7, 'D4', 62)]:
                song.strike('Ticket punch', i, at, note, .3, force)
        if not 12 <= i < 24:
            song.bed('Bellows', i, [a, b, c], .74, 60, 2.02)
            song.bed('Bellows', i, [a, b, c], .74, 53, 6.02)
        else:
            song.bed('Bellows', i, [a, b, c], 6.9, 50)
    return song


def glass():
    # Five beats to a bar, so no wave falls where the last one did. The
    # climbing phrase is 5-1-2-raised 4. It starts on A-flat, crosses on the
    # note shared by both keys, and is spoken again on E by the struck glass.
    song = Score('5/4', 75, 18, 'Two glass voices hand a climbing phrase across the water. Struck crystal repeats it in another key.', [
        ('Depth', 'velvet', 89, -.03, .19, 'water'),
        ('Rims', 'harmonic', 92, .05, .1, 'water'),
        ('Ferry', 'harp', 46, -.36, .14, 'water'),
        ('Near glass', 'harmonic', 92, -.33, .12, 'crystal'),
        ('Far glass', 'harmonic', 92, .37, .11, 'crystal'),
        ('Translator', 'crystal', 98, .16, .1, 'crystal'),
        ('Breath', 'wind', 77, -.12, .11, 'crystal'),
    ])
    changes = chords({
        'Ab': 'Ab2 Eb3 C4 Eb4', 'AbD': 'Ab2 Eb3 Bb3 C4', 'f': 'F2 Ab3 C4 Eb4', 'g': 'G2 Bb3 D4 F4',
        'c': 'C3 Eb3 G3 Bb3', 'B': 'Bb2 F3 Bb3 D4', 'g#': 'G#2 B3 D#4 F#4', 'E': 'E2 G#3 B3 F#4',
        'F#E': 'E2 A#3 C#4 F#4', 'c#': 'C#3 G#3 B3 E4', 'BM': 'B2 F#3 A#3 D#4', 'F#': 'F#2 B3 C#4 F#4',
        'Ds': 'D#3 F#3 B3 F#4', 'A': 'Ab2 Eb3 C4 Eb4', 'B7': 'Bb2 F3 Ab3 D4', 'Eb': 'Eb2 Bb3 Eb4 G4',
    }, 'Ab AbD f g c B   g# E F#E c# BM F#   E Ds c# A B7 Eb')
    song.line('Near glass', 0, 'Eb4/2 Ab4/2 Bb4/2 D5/4 | -/6 C5/2 Bb4/2 | C5/3 Ab4/3 F4/4 | G4/2 Bb4/2 D5/5 | Eb5/4 D5/2 C5/3 | Bb4/4 F4/5', 74, .97)
    song.line('Far glass', 1, 'Eb5/5 | -/4 Eb5/2 F5/4 | -/5 G5/4 | G5/3 Eb5/2 - G4/4 | -/3 D5/2 F5/5', 66, .97)
    song.line('Ferry', 0, '-/7 G4 Eb5 | -/3 Bb4 D5 | -/7 C5 F5 | -/7 F4 Bb4 | -/7 G4 Bb4 | -/7 D4 F4', 58, .9)
    # Below the globe. Breath finds the phrase in the new key first.
    song.line('Breath', 6, 'D#4/4 F#4/2 G#4/4 | B3/2 E4/2 F#4/2 A#4/4 | C#5/4 A#4/5 | G#4/4 E4/2 C#4/3 | D#4/6 F#4/3 | C#4/8', 74, .95)
    song.line('Translator', 6, '-/6 D#5 F#5 G#5/2 | -/8 B4 E5 | F#5 A#5/3 -/2 F#5 A#5/3 | -/6 E5 G#5 B5/2 | - F#5 A#5 D#6/3 C#6/3 | -/4 B5 F#5 C#5/3', 70, .95)
    song.line('Far glass', 8, '-/4 C#5/5 | B4/5 G#4/4 | -/2 A#4/3 D#5/5 | F#5/4 C#5/5', 52, .97)
    # Both banks. The phrase climbs in E, then the shared note turns the
    # harmony home while the hovering chord settles one voice at a time.
    song.line('Near glass', 12, 'B4/2 E5/2 F#5/2 A#5/4 | -/6 D#5/4 | G#5/3 E5/3 C#5/3 | Ab4/2 C5/2 Eb5/5 | F5/3 D5/3 Bb4/3 | -/4 G4/5', 75, .97)
    song.line('Far glass', 13, 'B5/4 A#5/2 F#5/3 | -/3 B4/3 G#4/3 | -/6 Ab5/4 | Ab4/4 F4/5 | G4/3 Bb4/3 Eb5/3', 69, .97)
    song.line('Translator', 12, '-/8 D#5 G#5 | -/4 F#5 B5 D#6/3 | -/6 G#5 E5 B4 | -/4 C5 Eb5 C5/3 | -/6 F5 Ab5 D6/2 | -/4 Bb5 G5 Eb5 Bb4', 62, .95)
    song.line('Breath', 14, 'E4/4 G#4/5 | C4/4 Eb4/5 | D4/5 Ab3/4 | Bb3/8', 62, .95)
    for i, (root, a, b, c) in enumerate(changes):
        song.strike('Depth', i, 0, root, 9.7, 62)
        # One voice of the hovering chord enters at a time, high to low.
        for at, note in [(0, c), (1.5, b), (3, a)]:
            song.strike('Rims', i, at, note, 9.6-at, 55)
        if i >= 6:
            for at, note, force in [(0, root+12, 57), (3.02, a, 45), (5.04, b, 51)]:
                song.strike('Ferry', i, at, note, 1.5, force)
    return song


def soundings():
    # The outbound horn has half a sentence and stops on the second degree.
    # Four bars of water follow. The reply is another voice on the other
    # side, heard once in the loop, never overlapping the question.
    song = Score('6/4', 90, 18, 'A horn sends half a phrase over the swell and waits. Much later a separate reed answers from the far side.', [
        ('Fathoms', 'velvet', 89, 0, .2, 'sea'),
        ('Swell', 'bow', 48, -.12, .1, 'sea'),
        ('Buoy', 'buoy', 14, -.52, .2, 'sea'),
        ('Lead line', 'gut', 24, .3, .17, 'sea'),
        ('Outbound', 'horn', 60, -.36, .135, 'signals'),
        ('Reply', 'reed', 69, .42, .112, 'signals'),
        ('Lamp', 'crystal', 98, .5, .075, 'signals'),
    ])
    changes = chords({
        'c': 'C3 G3 C4 G4', 'g': 'G2 G3 Bb3 D4', 'Ab': 'Ab2 G3 C4 Eb4', 'f': 'F2 Ab3 C4 Eb4',
        'B': 'Bb2 F3 Bb3 D4', 'Eb': 'Eb2 G3 Bb3 F4', 'G': 'G2 G3 C4 D4', 'cs': 'C3 G3 Bb3 F4',
    }, 'c g Ab f c   c B g f g   Ab B c   Ab g Ab f G')
    song.line('Outbound', 0, 'G3/2 C4/4 D4/2 Eb4/4 | G4/4 F4/2 D4/6', 77, .96)
    song.line('Outbound', 5, 'G3/2 C4/4 D4/2 Eb4/4 | F4/4 Bb4/2 F4/6 | D4/7', 72, .96)
    # The answer. It begins on the note the horn could not leave.
    song.line('Reply', 10, '-/2 D5/2 Eb5/4 C5/4 | D5/4 Bb4/2 F4/2 Ab4/2 F4/2 | G4/3 Eb4/3 C4/5', 77, .96)
    song.line('Outbound', 14, 'G3/4 Bb3/2 D4/6 | Eb4/6 -/2 C4/4 | Ab3/8 | -/4 G3/2 D4/5', 66, .96)
    song.line('Lead line', 0, '-/8 G4/2 | -/9 Bb3 D4 | C4/2 Eb4/2 G4/2 -/3 Eb4 C4 | F3/2 C4/2 G4/3 | -/3 Eb4/2 C4/2 G3/2', 61)
    song.line('Lead line', 7, '-/8 Bb3 D4 | F3/2 C4/2 Ab4/3 G4/2 | G3/2 D4/2 Bb4/3 D4/2', 59)
    song.line('Lead line', 13, 'C4/2 G4/2 Eb4/3 | | -/6 C4/2 G3/2 | F3/2 C4/2 G4/3 Ab4/2 | -/3 G3/2', 57)
    for i, (root, a, b, c) in enumerate(changes):
        song.strike('Fathoms', i, 0, root, 11.6, 68)
        song.bed('Swell', i, [a, b, c], 5.7, 47)
        song.bed('Swell', i, [a, b, c], 5.6, 41, 6.05)
        # The sea keeps no bar line. The buoy drifts against the pulse.
        if i not in (10, 11):
            song.strike('Buoy', i, [3, 7.5, 5.2, 9.1, 2.4][i % 5], 'G4' if i % 3 else 'C5', 2, [58, 45, 53][i % 3])
        if i in (4, 9, 13, 17):
            song.strike('Lamp', i, 5, 'G5', 1.4, 60)
            song.strike('Lamp', i, 6.5, 'G5', 1.4, 47)
    return song


def long_road():
    # EW-E1. F major, common time. The second drum taps once every four
    # bars until the first watch stands down, then takes the road alone.
    song = Score('4/4', 96, 30, 'A steady horn march. When the first horn rests, a second watch takes the road, and both walk home.', [
        ('First drum', 'snare', 115, -.28, .33, 'road'),
        ('Second drum', 'tabor', 117, .4, .37, 'road'),
        ('Boots', 'tuba', 58, .02, .18, 'road'),
        ('Hedges', 'section', 48, -.05, .072, 'road'),
        ('First horn', 'horn', 60, -.24, .125, 'watch'),
        ('Second horn', 'horn', 60, .33, .12, 'watch'),
        ('Fife', 'pipe', 72, .1, .07, 'watch'),
    ])
    changes = chords({
        'F': 'F2 A3 C4 F4', 'B': 'Bb2 F3 Bb3 D4', 'C': 'C3 G3 C4 E4', 'd': 'D3 A3 D4 F4',
        'g': 'G2 G3 Bb3 D4', 'FA': 'A2 A3 C4 F4', 'Cs': 'C3 G3 C4 F4', 'C7': 'C3 G3 Bb3 E4',
    }, 'F F  F B C F d g C F   d B FA C d g Cs C   d B g C   F B C d B')
    song.line('First horn', 2, 'C4/3 F4 F4/2 G4/2 | Bb4/3 A4 F4/2 D4/2 | E4/3 F4 G4/2 C5/2 | A4/6', 76)
    song.line('First horn', 6, 'D5/3 C5 A4/2 F4/2 | G4/3 A4 Bb4/2 D5/2 | C5/4 G4/2 E4/2 | F4/6', 77)
    song.line('First horn', 10, 'A4/3 F4 D4/2 A4/2 | Bb4/3 D5 F5/2 D5/2 | C5/3 A4 F4/2 A4/2 | G4/6 C4/2', 78)
    song.line('First horn', 14, 'F4/3 A4 D5/2 F5/2 | D5/3 Bb4 G4/2 Bb4/2 | C5/4 F4/2 G4/2 | E4/5', 76)
    song.line('Fife', 6, '-/6 A5 F5 | -/4 Bb5/2 G5/2 | G5/2 E5/2 C5/3 | -/4 C5 F5 A5/2', 60)
    song.line('Fife', 12, '-/4 F5 G5 A5/2 | G5/3 E5 C5/4 | -/6 A5/2 | Bb5/3 A5 G5/4 | -/2 A5/2 G5/2 F5/2 | G5/4', 62)
    # The second watch was awake the whole time.
    song.line('Second horn', 17, '-/6 C4 C4', 70)
    song.line('Second horn', 18, 'D4/3 F4 A4/2 F4/2 | Bb3/3 D4 F4/2 D4/2 | G4/3 F4 D4/2 Bb3/2 | C4/3 E4 G4/4', 78)
    song.line('First horn', 22, 'C4/3 F4 F4/2 G4/2 | Bb4/3 A4 F4/2 D4/2 | E4/3 F4 G4/2 C5/2 | A4/4 D5/4 | D5/3 C5 Bb4/2 F4/2', 81)
    song.line('Second horn', 22, 'A3/3 C4 C4/2 E4/2 | D4/3 F4 D4/2 Bb3/2 | C4/3 D4 E4/2 G4/2 | F4/4 A4/4 | F4/4 D4/4', 78)
    song.line('Fife', 22, 'C5/3 F5 F5/2 G5/2 | Bb5/3 A5 F5/2 D5/2 | E5/3 G5 C6/2 G5/2 | A5/4 F5/4 | F5/3 A5 Bb5/4', 66)
    # A suspended fourth, the dominant seventh, home. No question left.
    song.line('First horn', 27, 'G4/3 F4 E4/4', 80)
    song.line('Second horn', 27, 'C4/3 A3 Bb3/4', 76)
    song.line('Fife', 27, 'C6/4 C5/2 G5/2', 62)
    for part, note, force in [('First horn', 'F4', 82), ('Second horn', 'A3', 78), ('Fife', 'C5', 60), ('Boots', 'F2', 84)]:
        song.strike(part, 28, 0, note, 8.4, force)
    song.bed('Hedges', 28, chords({'F': 'F3 A3 C4 F4'}, 'F')[0], 8.4, 66)
    for i, (root, a, b, c) in enumerate(changes):
        if i > 1:
            song.strike('Boots', i, 0, root, 1.7, 76)
            song.strike('Boots', i, 4, a-12 if a-12 != root else c-12, 1.7, 65)
            if i % 4 == 1:
                song.strike('Boots', i, 6, a-12 if a-12 != root else c-12, 1.4, 58)
            song.bed('Hedges', i, [a, b, c], 7.4, 52 if i < 22 else 62)
    song.strike('Boots', 27, 0, 'C3', 3.6, 78)
    song.strike('Boots', 27, 4, 'C2', 3.6, 80)
    song.bed('Hedges', 27, chords({'C': 'G3 C4 F4'}, 'C')[0], 3.7, 63)
    song.bed('Hedges', 27, chords({'C': 'G3 Bb3 E4'}, 'C')[0], 3.6, 63, 4.05)
    for i in range(28):
        first = not 18 <= i < 22
        if first:
            for at, force in [(0, 78), (2, 55), (3, 43), (3.5, 48), (4, 71), (6, 57)]:
                song.strike('First drum', i, at, 'D3', .42, force)
            if i % 4 == 1:
                song.strike('First drum', i, 7, 'D3', .4, 50)
                song.strike('First drum', i, 7.5, 'D3', .4, 57)
            if i % 4 == 3:
                song.strike('Second drum', i, 6, 'A2', .5, 54)
        if i >= 18:
            for at, force in [(0, 76), (3, 51), (4, 66), (7, 49)]:
                song.strike('Second drum', i, at, 'A2' if at in (0, 4) else 'D3', .5, force)
    # The drums set down just after the horns arrive, one then the other.
    song.strike('First drum', 28, .12, 'D3', .5, 64)
    song.strike('Second drum', 28, 1, 'A2', .6, 66)
    return song


def living():
    # EW-E2. Atlas's low motif from the ridge, F#-B-D-E-F#, at its first
    # pitch but in a rolling twelve. His phrases again leave the last beat
    # empty. In bar 20 the new path steps into that gap.
    song = Score('12/8', 120, 26, 'Atlas’s low tune returns over rolling harps. A new pipe finds a path around it and fills the missing beat.', [
        ('Roots', 'velvet', 89, .03, .15, 'forest'),
        ('Runner', 'bass', 45, -.06, .21, 'forest'),
        ('Leaves', 'harp', 46, .32, .14, 'forest'),
        ('Moss', 'bow', 48, -.18, .066, 'forest'),
        ('Atlas', 'chalumeau', 71, -.2, .145, 'path'),
        ('New path', 'concert', 73, .23, .118, 'path'),
        ('Reply light', 'crystal', 98, .44, .055, 'path'),
    ])
    changes = chords({
        'b': 'B2 F#3 B3 D4', 'D': 'D3 A3 D4 F#4', 'G': 'G2 G3 B3 D4', 'As': 'A2 A3 D4 E4',
        'e': 'E2 G3 B3 E4', 'A': 'A2 A3 C#4 E4', 'DF': 'F#2 A3 D4 F#4', 'f': 'F#2 A3 C#4 F#4',
        'DA': 'A2 A3 D4 F#4', 'A7': 'A2 G3 C#4 E4',
    }, 'b D G As  b D e A   G DF e b  G A f b   b D G As  b G DA A7  D')
    song.line('Atlas', 0, '-/2 F#3 B3/3 D4/4 E4/2 | F#4/6 E4/2 D4 A3/3 | B3/3 D4/3 G4/3 B4/3 | A4/6 E4/3', 76)
    song.line('Atlas', 4, '-/2 F#3 B3/3 D4/4 E4/2 | F#4/5 G4 A4/3 F#4/3 | G4/3 E4/3 B3/3 E4/3 | C#4/6 A3/3', 74)
    # The path has a tune of its own before it meets anyone.
    song.line('New path', 8, 'B4/3 D5/2 G5 F#5/3 D5/3 | A4/6 D5/3 F#5/3 | G5/3 E5/2 D5 B4/6 | D5/3 C#5/2 B4 F#4/5', 72)
    song.line('New path', 12, 'G4/3 B4/2 D5 E5/3 D5/3 | C#5/6 E5/3 A5/3 | A5/3 F#5/2 E5 C#5/6 | B4/3 C#5/2 D5 F#5/5', 75)
    song.line('Atlas', 9, '-/6 F#3/3 A3/3 | B3/6 | -/6 B3/3 F#3/3 | G3/9 | -/6 C#4/3 E4/3 | C#4/6 A3/3 F#3/3 | B3/9', 59)
    # Woven. The same low motif, and a voice that knows where to join.
    song.line('Atlas', 16, '-/2 F#3 B3/3 D4/4 E4/2 | F#4/6 E4/2 D4 A3/3 | B3/3 D4/3 G4/3 B4/3 | A4/6 E4/3', 79)
    song.line('New path', 16, 'F#5/6 E5/3 D5/3 | A4/3 D5/2 E5 F#5/6 | G5/6 D5/6 | -/9 A4 D5 E5', 71)
    song.line('Atlas', 20, '-/2 F#3 B3/3 D4/4 E4/2 | D4/3 G4/3 B4/6 | A4/6 F#4/6 | G4/6 E4/3 C#4/3', 80)
    song.line('New path', 20, 'F#5/5 E5 D5/3 B4/3 | B4/3 D5/3 G5/6 | F#5/3 A5/3 D5/6 | E5/6 C#5/3 E5/3', 78)
    song.strike('Atlas', 24, 0, 'D4', 11, 78)
    song.strike('New path', 24, 0, 'F#5', 5.6, 74)
    song.strike('New path', 24, 6, 'D5', 6.5, 68)
    song.line('Reply light', 11, '-/9 F#6/3', 60)
    song.line('Reply light', 15, '-/9 B5/3', 58)
    song.line('Reply light', 19, '-/9 A5 D6 E6', 56)
    for at, note, force in [(3, 'A5', 57), (6, 'D6', 60), (9, 'F#6', 52)]:
        song.strike('Reply light', 24, at, note, 2, force)
    for i, (root, a, b, c) in enumerate(changes):
        final = i == 24
        middle = 8 <= i < 16
        song.strike('Roots', i, 0, root-12 if final else root, 14 if final else 11.6, 66)
        song.bed('Moss', i, [a, b, c], 13 if final else 11.5, 47 if i < 16 else 58)
        song.strike('Runner', i, 0, root, 2.6, 74)
        if not final:
            song.strike('Runner', i, 6, a-12 if a-12 != root else c-12, 2.5, 62)
            if not middle:
                song.strike('Runner', i, 5, root+12 if root < 45 else root, .8, 47)
                song.strike('Runner', i, 11, a-12 if a-12 != root else c-12, .8, 47)
        # Leaves roll in threes, and turn over in the middle section.
        wave = [a, b, c, a+12, c, b] if not middle else [c+12, a+12, c, b, c, a+12]
        for j in range(6 if final else 12):
            if i in (3, 7) and j > 8:
                break
            song.strike('Leaves', i, j+.02*(j % 3), wave[j % 6], .92, (64 if j % 3 == 0 else 48)-(8 if j > 5 else 0))
    return song


def two_worlds():
    # EW-E3. Two signatures at once. Brass counts six quarters in E-flat,
    # crystal counts twelve eighths in threes, in G. They race bar for bar
    # and meet in C, the key next door to both.
    song = Score('6/4', 125, 28, 'A brass fanfare and racing crystal bells keep different time in different keys, then land together.', [
        ('Kettle', 'drum', 47, .04, .42, 'brass'),
        ('Tuba', 'tuba', 58, -.1, .16, 'brass'),
        ('Horns', 'horn', 60, -.36, .06, 'brass'),
        ('Trumpet', 'cornet', 56, -.22, .1, 'brass'),
        ('Tusk bells', 'crystal', 98, .33, .15, 'crystal'),
        ('Rims', 'harmonic', 92, .2, .1, 'crystal'),
        ('Fins', 'harp', 46, .45, .19, 'crystal'),
    ])
    changes = chords({
        'Eb': 'Eb2 G3 Bb3 Eb4', 'f': 'F2 F3 Ab3 C4', 'Ab': 'Ab2 Ab3 C4 Eb4', 'B': 'Bb2 F3 Bb3 D4',
        'G': 'G2 G3 B3 D4', 'C': 'C3 G3 C4 E4', 'a': 'A2 A3 C4 E4', 'D': 'D3 F#3 A3 D4',
        'c': 'C3 G3 C4 Eb4', 'e': 'E3 G3 B3 E4', 'Gs': 'G2 G3 C4 D4', 'F': 'F2 A3 C4 F4',
        'd': 'D3 A3 D4 F4', 'G7': 'G2 G3 B3 F4', 'G9': 'G2 F3 B3 D4',
    }, 'Eb f Ab B   G C a D   Eb c f B   G e C D   Eb G Ab C f Gs   C F d G7 C F')
    # The first signature.
    song.line('Trumpet', 0, 'Eb4/2 Bb4/4 G4/2 Bb4/4 | C5/4 Ab4/4 F4/4 | Ab4/2 C5/4 Eb5/2 C5/4 | Bb4/9', 79, .84)
    # The second. Same length of road, other wheels.
    song.line('Tusk bells', 4, 'D5 G5 B5 A5 G5 D5 G5 A5 B5 D6/3 | E5 G5 C6 B5 G5 E5 D5 E5 G5 C6/3 | A4 C5 E5 A5 G5 E5 C5 E5 A5 C6/3 | A5/3 F#5/3 D5/3 A4/3', 72)
    song.line('Trumpet', 8, 'G4/2 Bb4/4 Eb5/2 D5/4 | C5/4 G4/4 Eb4/4 | Ab4/2 F4/4 C5/2 Ab4/4 | F4/4 Bb4/4 D5/4', 80, .84)
    song.line('Tusk bells', 9, '-/6 C6 G5 Eb5 C6/3 | | -/6 F5 Bb5 D6 F6/3', 60)
    song.line('Tusk bells', 12, 'B5 G5 D5 G5 B5 D6 C6 B5 A5 G5/3 | E5 B5 G5 E5 G5 B5 E6 B5 G5 E5/3 | C6 G5 E5 G5 C6 G6 E6 C6 B5 G5/3 | F#5 A5 D6 C6 A5 F#5 D5 F#5 A5 D6/3', 74)
    song.line('Trumpet', 13, '-/8 E4/2 G4/2 | -/8 G4/2 C5/2 | A4/8 -/4', 62, .84)
    # Neck and neck, then both in the same bar.
    song.line('Trumpet', 16, 'Eb5/2 Bb4/4 G4/2 Bb4/4 | | C5/2 Ab4/4 Eb4/2 Ab4/4 | | F4/2 Ab4/4 C5/2 F5/4 | D5/4 C5/4 G4/4', 84, .84)
    song.line('Tusk bells', 17, 'G5 B5 D6 B5 G5 D5 B4 D5 G5 B5/3 | | G5 C6 E6 C6 G5 E5 C5 E5 G5 C6/3 | F5 Ab5 C6 Ab5 F5 C5 Ab4 C5 F5 Ab5/3 | G5 C6 D6 C6 G5 D5 C5 D5 G5 D6/3', 77)
    # The last hop. Trumpet has the long tune, crystal rings it through.
    song.line('Trumpet', 22, 'G4/2 C5/4 E5/2 D5/4 | C5/4 A4/4 F4/4 | F5/2 D5/4 A4/2 D5/4 | D5/4 B4/4 G4/4', 86, .92)
    song.line('Tusk bells', 22, 'C6 G5 E5 G5 C6 E6 G5 C6 D6 E6/3 | A5 C6 F6 C6 A5 F5 A5 C6 F5 A5/3 | D6 A5 F5 A5 D6 F6 D6 A5 F5 D6/3 | B5 D6 G6 D6 B5 G5 F6 D6 B5 G5/3', 74)
    for part, note, force in [('Trumpet', 'C5', 88), ('Tusk bells', 'E6', 80), ('Tuba', 'C2', 88), ('Kettle', 'C2', 90)]:
        song.strike(part, 26, 0, note, 11, force)
    for at, note in [(0, 'G5'), (3, 'C6'), (6, 'G6'), (9, 'C7')]:
        song.strike('Tusk bells', 26, at, note, 2.5, 62)
    for i, (root, a, b, c) in enumerate(changes[:26]):
        crystal = 4 <= i < 8 or i in (17, 19)
        both = i in (20, 21) or 22 <= i
        if crystal or both or 12 <= i < 16:
            song.bed('Rims', i, [a+12, b+12, c+12], 11.4, 53)
            for j, note in enumerate([root+12, a, b, c]):
                song.strike('Fins', i, 3*j, note, 2.4, [66, 51, 56, 47][j])
        if not crystal:
            song.bed('Horns', i, [a, b, c], 11.2 if i % 4 == 3 else 7.4, 68)
            if i % 4 != 3:
                song.bed('Horns', i, [a, b, c], 3.4, 61, 8)
            song.strike('Tuba', i, 0, root, 3.6, 80)
            song.strike('Tuba', i, 4, root+12 if root < 43 else root, 3.5, 64)
            song.strike('Tuba', i, 8, a-12 if a-12 != root else c-12, 3.4, 70)
            song.strike('Kettle', i, 0, 'C2', 1.2, 80)
            song.strike('Kettle', i, 8, 'G2', .8, 62)
            if both or i % 4 == 3:
                song.strike('Kettle', i, 10, 'G2', .8, 55)
                song.strike('Kettle', i, 11, 'G2', .7, 60)
    song.bed('Horns', 26, chords({'C': 'G3 C4 E4 G4'}, 'C')[0], 11, 76)
    song.bed('Rims', 26, chords({'C': 'G4 C5 E5'}, 'C')[0], 12.5, 62)
    song.bed('Fins', 26, chords({'C': 'C3 G3 C4 E4'}, 'C')[0], 5, 68)
    return song


def closure():
    # EW-E4. A four-part hymn in B-flat at a walking heartbeat, the longest
    # of the endings. A reed reads the report. Bar 13 is left blank on
    # purpose. The last paragraph gives a reason, then closes twice: a full
    # dominant cadence under the seal, and a quiet plagal amen.
    song = Score('4/4', 60, 24, 'Strings play a slow hymn and a reed reads alone. One bar is left blank. Organ, bell and strings then close in full.', [
        ('Cedar', 'section', 43, .12, .2, 'chest'),
        ('Chest organ', 'organ', 19, -.1, .072, 'chest'),
        ('Lid', 'drum', 47, .05, .42, 'chest'),
        ('Gold seal', 'buoy', 14, .3, .13, 'chest'),
        ('First strings', 'section', 48, -.3, .125, 'record'),
        ('Second strings', 'section', 48, .22, .125, 'record'),
        ('Violas', 'bow', 41, .02, .112, 'record'),
        ('Reader', 'reed', 69, -.12, .1, 'record'),
    ])
    song.line('First strings', 0, 'F4/4 Bb4/4 | A4/4 G4/4 | F4/4 D4/2 Eb4/2 | C4/7', 72, .98)
    song.line('Second strings', 0, 'D4/4 F4/4 | F4/4 Eb4/4 | D4/4 Bb3/4 | A3/7', 66, .98)
    song.line('Violas', 0, 'Bb3/4 D4/4 | C4/4 Bb3/4 | Bb3/4 F3/4 | F3/7', 64, .98)
    song.line('Cedar', 0, 'Bb2/4 Bb2/4 | F3/4 Eb3/4 | D3/4 Bb2/4 | F2/7', 72, .98)
    song.line('First strings', 4, 'D4/4 G4/4 | F4/4 Eb4/4 | D4/2 E4/2 G4/4 | F4/7', 74, .98)
    song.line('Second strings', 4, 'Bb3/4 D4/4 | D4/4 C4/4 | Bb3/4 C4/4 | C4/7', 67, .98)
    song.line('Violas', 4, 'G3/4 Bb3/4 | Bb3/4 G3/4 | G3/4 Bb3/4 | A3/7', 65, .98)
    song.line('Cedar', 4, 'G2/4 G2/4 | D3/4 C3/4 | G2/4 E3/4 | F3/7', 73, .98)
    # The report, read aloud. Its last word is a question.
    song.line('Reader', 8, '-/2 D4/2 G4/3 A4 | Bb4/4 G4/2 F4/2 | Eb4/2 G4/2 C5/4 | A4/4 F#4/4', 76, .97)
    song.line('Second strings', 8, 'Bb3/8 | Bb3/8 | G3/4 C4/4 | C4/8', 50, .98)
    song.line('Violas', 8, 'G3/8 | G3/8 | Eb3/8 | F#3/4 A3/4', 51, .98)
    song.line('Cedar', 8, 'G2/8 | Eb3/8 | C3/8 | D3/8', 60, .97)
    # Bar index 12: a blank line. Only the room answers.
    song.line('First strings', 13, 'G4/4 Bb4/4 | D5/4 Bb4/4 | C5/4 Eb5/4 | D5/4 Bb4/4', 78, .98)
    song.line('Second strings', 13, 'Eb4/4 G4/4 | F4/4 F4/4 | G4/4 G4/4 | F#4/4 G4/4', 72, .98)
    song.line('Violas', 13, 'Bb3/4 Eb4/4 | Bb3/4 D4/4 | Eb4/4 C4/4 | C4/4 D4/4', 70, .98)
    song.line('Cedar', 13, 'Eb3/4 G2/4 | F3/4 D3/4 | C3/4 A2/4 | D3/4 G2/4', 78, .98)
    # Subdominant, six-four, suspended seventh, home.
    song.line('First strings', 17, 'C5/4 Bb4/4 | C5/2 Bb4/2 A4/4 | Bb4/8 | Bb4/4 Bb4/4', 81, .98)
    song.line('Second strings', 17, 'G4/4 F4/4 | F4/4 Eb4/4 | D4/8 | G4/4 Gb4/4', 74, .98)
    song.line('Violas', 17, 'Eb4/4 D4/4 | Bb3/4 C4/4 | F3/8 | Eb4/4 Eb4/4', 72, .98)
    song.line('Cedar', 17, 'Eb3/4 F3/4 | F2/8 | Bb2/8 | Bb2/8', 81, .98)
    song.line('Reader', 19, '-/4 F4/2 G4/2 | Bb4/4 C5/2 Bb4/2', 66, .97)
    for part, note, force in [('First strings', 'D5', 74), ('Second strings', 'F4', 70), ('Violas', 'Bb3', 70),
                              ('Cedar', 'Bb2', 80), ('Reader', 'Bb4', 64)]:
        song.strike(part, 21, 0, note, 10 if part == 'Reader' else 18, force)
    # The organ waits for the reason before it adds its weight.
    full = chords({
        'Eb': 'Eb2 Eb3 G3 Bb3', 'EbG': 'G2 Eb3 G3 Bb3', 'BF': 'F2 F3 Bb3 D4', 'BD': 'D3 F3 Bb3 D4',
        'c': 'C3 Eb3 G3 C4', 'a': 'A2 Eb3 G3 C4', 'D': 'D3 F#3 A3 C4', 'g': 'G2 D3 G3 Bb3',
        'Fs': 'F2 F3 Bb3 C4', 'F7': 'F2 F3 A3 Eb4', 'B': 'Bb2 F3 Bb3 D4', 'EbB': 'Bb2 G3 Bb3 Eb4',
        'eb': 'Bb2 Gb3 Bb3 Eb4', 'cE': 'Eb2 Eb3 G3 C4',
    }, 'Eb EbG BF BD c a D g cE BF Fs F7 B B EbB eb')
    for j, chord in enumerate(full):
        song.bed('Chest organ', 13+j//2, chord, 3.85, 62+j//2, 4*(j % 2))
    song.bed('Chest organ', 21, chords({'B': 'Bb1 Bb2 F3 Bb3 D4'}, 'B')[0], 18, 70)
    # The lid settles, the seal comes down. Neither sounds before bar 14.
    for bar, at, force in [(13, 0, 56), (16, 4, 58), (18, 0, 63), (19, 0, 82), (21, 0, 76)]:
        song.strike('Lid', bar, at, 'Bb1', 1.5, force)
    for bar, at, note, force in [(19, 0, 'Bb4', 78), (19, 4, 'F4', 56), (21, 0, 'Bb4', 68), (21, 4, 'D5', 50), (22, 0, 'F5', 44)]:
        song.strike('Gold seal', bar, at, note, 3, force)
    return song
