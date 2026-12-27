# Copyright 2026 John Capobianco. Code Apache-2.0. Original scores CC-BY-4.0.
"""Two original scores. Eighth units, - is a rest, slash changes length.
Use the Iron City notation and MIDI editor. No earlier music or timbres."""
from parts import Score, midi_note
from studio import sequence


def chords(chart, changes):
    return [[midi_note(pitch) for pitch in chart[symbol].split()] for symbol in changes.split()]


def hall():
    # A four-note question with a short, late pick-up. When the cor anglais
    # takes over, the little horn dips below its own opening register.
    song = Score('3/4', 100, 32, 'A small brass horn and a reed trade a waltz over plucked strings.', [
        ('Pizzicato', 'bass', 45, -.06, .22, 'floor'),
        ('Map pins', 'zither', 15, .32, .125, 'floor'),
        ('Walnut', 'tick', 115, -.41, .075, 'floor'),
        ('Pocket horn', 'brass', 60, -.19, .158, 'witnesses'),
        ('Cor anglais', 'reed', 69, .17, .136, 'witnesses'),
        ('Folds', 'pump', 22, -.32, .061, 'witnesses'),
    ])
    chart = {
        'g':'G2 G3 Bb3 D4', 'g6':'G2 Bb3 D4 E4', 'gD':'D2 G3 Bb3 D4',
        'Eb':'Eb2 G3 Bb3 Eb4', 'f':'F2 A3 C4 F4', 'c6':'C3 Eb3 G3 A3',
        'C':'C3 G3 C4 E4', 'E':'E2 G3 C4 E4', 'Bb':'Bb2 F3 Bb3 D4',
        'a':'A2 G3 C4 Eb4', 'D':'D2 F#3 C4 D4', 'sus':'D2 G3 C4 D4',
        'd':'D2 F3 A3 D4', 'C7':'C3 G3 Bb3 E4', 'BbD':'D2 F3 Bb3 D4',
    }
    progression = chords(chart,
        'g C gD D Eb Bb a D   g E f BbD c6 gD D g   '
        'Bb C7 f d Eb c6 sus D   g6 C gD D Eb a sus D')
    song.line('Pocket horn', 0, '- G4 D5/2 C5 Bb4 | A4/3 G4 E4/2 | D4/3 - Bb3 D4 | F#4/3', 74)
    song.line('Pocket horn', 4, '- G4 Eb5/2 D5 C5 | Bb4/3 F4 D4/2 | Eb4/2 C4/2 A3/2 | D4/3 C4 A3/2', 69)
    song.line('Cor anglais', 2, '-/4 G3 Bb3 | A3/2 - D4 C4 A3 | Bb3/4 | -/3 D4 F4 D4 | C4/3 A3/2 | -/3 F#3/2', 58)
    song.line('Cor anglais', 8, '- G4 D5/2 C5 Bb4 | C5/3 A4 G4 E4 | F4/2 C4 A3 C4 F4 | D4/5', 76)
    song.line('Cor anglais', 12, '- Eb4 G4/3 A4 | Bb4/2 A4 G4 D4/2 | C4/3 F#4 A4/2 | G4/4', 71)
    song.line('Pocket horn', 9, '-/4 C4/2 | A3/3 | -/3 F3 Bb3 D4 | C4/2 A3/2 | -/3 G3/2 | A3/3 D3/2 | G3/4', 61)
    song.line('Pocket horn', 16, 'F4/3 Bb4 A4 Bb4 | C5/2 G4/3 E4 | A4/5 | D4/2 F4 A4 C5/2', 74)
    song.line('Cor anglais', 18, '-/3 C4 D4 F4 | A3/4 | Bb3/3 Eb4 D4 G4 | C4/2 A3/3 | D4 G4 A4 C5/2 Bb4 | A4/2 F#4/2', 74)
    song.line('Pocket horn', 20, 'Bb4/2 G4/2 | -/2 Eb4 G4 Eb4/2 | D4/5 | -/3 A3/2 D4', 62)
    song.line('Pocket horn', 24, '- G4 D5/2 C5 Bb4 | A4/3 G4 E4/2 | D4/3 - Bb3 D4 | F#4/3 A4 D5/2', 77)
    song.line('Cor anglais', 24, '-/3 G3 D4/2 | E4/2 C4/3 | -/3 D4 G4 Bb4 | A4/2 F#4/2', 61)
    song.line('Cor anglais', 28, '- Bb4 G4/2 Eb4 G4 | C5/3 A4 Eb4/2 | D4/4 C4/2 | A3/2 D4/3', 69)
    song.line('Pocket horn', 28, 'Eb5/2 D5 C5 Bb4/2 | A4/2 G4/2 Eb4/2 | -/2 G4/3 | F#4/3 - D4/1.5', 72)
    for i, (bass, a, b, c) in enumerate(progression):
        end = i % 8 == 7
        song.strike('Pizzicato', i, 0, bass, 3.7 if end else 1.65, 71 if i%4 else 78)
        if i % 4 == 2 or i in (7, 19, 27):
            song.strike('Pizzicato', i, 4.12, a, 1.2, 54)
        if 16 <= i < 24 or i in (6, 7, 14, 15, 30, 31):
            song.bed('Folds', i, [a, b, c], 5.65 if not end else 5.93, 47)
        if not end:
            # Two different waltz steps. The second is a little behind the beat.
            if i%3 == 2 or 16 <= i < 21:
                for j, note in enumerate([a, b, c, b, c+12]):
                    song.strike('Map pins', i, 1.08+j*.96, note, .83, [52, 62, 54, 50, 41][j])
            else:
                song.bed('Map pins', i, [a, c], 1.46, 64, 2.07)
                song.bed('Map pins', i, [b, c], 1.21, 55, 4.13)
            if i%4 != 3:
                song.strike('Walnut', i, 2.005, 'C5', .4, 58)
                song.strike('Walnut', i, 4.06, 'G4', .35, 43)
        else:
            song.bed('Map pins', i, [a, b+12, c+12], 3.5, 55, .03)
    return sequence(song, 'A Question of Pie')


def lagoon():
    # Suite in three movements, played without a break. D Lydian against
    # a slow falling bass, the pulse changes to three pairs, then floats.
    song = Score('6/8', 80, 32, 'A glass melody passes from the high lights to a low breath and back.', [
        ('Keel', 'velvet', 89, -.035, .155, 'tide'),
        ('Veil', 'veil', 91, .16, .075, 'tide'),
        ('Current', 'harp', 46, -.35, .128, 'tide'),
        ('Pearls', 'ice', 98, .31, .133, 'lights'),
        ('Breath', 'wind', 77, -.13, .136, 'lights'),
        ('Fish', 'bubble', 10, .45, .076, 'lights'),
    ])
    chart = {
        'D':'D2 A3 C#4 F#4', 'D9':'D2 A3 E4 F#4', 'E':'E2 B3 E4 G#4',
        'ED':'D2 B3 E4 G#4', 'A':'A2 E3 B3 C#4', 'AC':'C#3 E3 A3 E4',
        'f':'F#2 A3 C#4 E4', 'C':'C#3 G#3 B3 E4', 'b':'B2 D3 A3 F#4',
        'G':'G2 D3 A3 B3', 'Es':'E2 A3 B3 E4', 'B':'B2 F#3 C#4 D4',
    }
    progression = chords(chart,
        'D ED f AC b A Es E    f C D ED b AC D9 E    '
        'B G D A b G Es E    D ED f AC b E D9 ED')
    song.line('Pearls', 0, '-/2 A4 C#5/2 E5 | G#5/3 E5/2 B4 | C#5/4 | -/3 A4 E5/2', 70)
    song.line('Pearls', 4, 'F#5/3 D5 C#5 A4 | B4/2 C#5/3 | -/3 E5 B4 A4 | G#4/4', 66)
    song.line('Breath', 2, '-/3 E4/2 F#4 | A4/4 | -/3 F#4/3 | E4/4 C#4/2 | B3/5 | -/2 B3 E4/3', 60)
    song.line('Breath', 8, 'C#4/3 E4/2 F#4 | G#4/2 E4 B3/3 | A3/2 C#4/3 | B3/3 - E4/2', 76)
    song.line('Breath', 12, 'F#4/4 D4/2 | C#4/3 A3/2 C#4 | E4/2 A4/2 F#4/2 | G#4/5', 70)
    song.line('Pearls', 9, '-/3 G#5/2 E5 | F#5/4 | -/2 B4 E5/2 G#5 | A5/3 | -/3 E5/2 C#5 | A4/3 | -/2 E5/3', 55)
    song.line('Breath', 16, 'F#4/3 D4/3 | B3/5 | - A3 D4/3 E4 | C#4/5', 67)
    song.line('Pearls', 16, '- F#5 B4 C#5/2 F#5 | D5/3 B4/2 A4 | F#4/2 A4 C#5/2 D5 | E5/5', 73)
    song.line('Breath', 20, 'D4/2 F#4/2 A4/2 | G4/2 D4/3 | B3 E4 A4 B4/3 | G#4/3 E4/2', 74)
    song.line('Pearls', 20, 'F#5/3 D5/2 F#5 | G5/3 A5/2 B5 | A5/2 E5/2 B4/2 | E5/4', 70)
    song.line('Pearls', 24, '-/2 A4 C#5/2 E5 | G#5/3 B5/2 G#5 | E5/4 | -/3 C#5 E5/2', 66)
    song.line('Breath', 24, 'F#4/3 E4/3 | B3/4 | -/2 A3 C#4/2 E4 | A4/5', 61)
    song.line('Breath', 28, 'F#4/3 D4 C#4 A3 | B3/2 E4/3 | F#4/3 A4/2 | G#4/3 E4/3', 66)
    song.line('Pearls', 28, 'A5/3 F#5/2 D5 | B4/3 G#4/3 | A4/4 | -/3 B4 E5/2', 61)
    for i, (root, a, b, c) in enumerate(progression):
        song.strike('Keel', i, 0, root, 5.76, 57 if i < 8 else 67)
        song.bed('Veil', i, [a, b, c], 5.85, 45 if i%8 == 0 else 51)
        if 8 <= i < 24:
            # The middle section casts a reflection on the far bank. No
            # quantized duplicate of the melody. Leave gaps for the flutes.
            for j, note in enumerate([root+12, b, c, a, b, c+12]):
                if (j == 5 and i%2) or (i in (15, 23) and j > 1):
                    continue
                song.strike('Current', i, j*(.985 if i%2 else 1.018), note, .95, [66, 45, 61, 48, 57, 49][j])
            for j, note in enumerate([b+12, c+12, a+12] if i%2 else [c+12, b+12]):
                song.strike('Fish', i, .47+j*2.02, note, .68, [65, 49, 36][j])
        else:
            for j, note in enumerate([a, b, c]):
                song.strike('Current', i, [0, 1.07, 3.08][j], note, 1.91, [68, 46, 59][j])
            if i in (1, 5, 26, 29):
                song.strike('Fish', i, 5.12, b+12, .48, 61)
    return sequence(song, 'Dominion Suite - Small Lights in Deep Water')
