# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Iron City orchestra. No external samples, sound fonts or plug-ins."""
import math
import numpy as np

RATE = 48000
TAU = math.tau
sin, exp = np.sin, np.exp

# Strike / release in seconds. The speed after key-up matters as much as
# the note length. The handbells keep ringing over the next player's line.
ENVELOPES = {
    'piston': (.004, .17), 'skin': (.006, .42), 'wood': (.002, .14),
    'wire': (.005, .18), 'gut': (.008, .29), 'harp': (.004, .69),
    'tine': (.004, .63), 'felt': (.008, .37), 'silk': (.004, .35),
    'pan': (.006, .26), 'bell': (.004, 1.08), 'bronze': (.004, .96),
    'reed': (.042, .15), 'mute': (.059, .23), 'horn': (.085, .29),
    'bassoon': (.057, .21), 'flute': (.065, .19),
    'bow': (.21, .43), 'glass': (.25, .56), 'bellows': (.19, .25),
    'organ': (.061, .33), 'flue': (.11, .51), 'pedal': (.12, .38),
}


def voice(kind, midi, seconds, velocity):
    attack, release = ENVELOPES[kind]
    t = np.arange(round((seconds + release) * RATE)) / RATE
    f = 440 * 2**((midi-69)/12)
    phase = TAU * f * t
    # A raised-sine attack softens repeated entries. The release follows
    # the key, so an eighth note is still distinct from a tied half.
    envelope = sin(np.minimum(1, t/attack) * TAU/4)**2
    envelope *= exp(-5 * np.maximum(t-seconds, 0) / release)
    envelope *= np.clip((seconds+release-t)/.012, 0, 1)
    bite = velocity / 92

    if kind in ('piston', 'skin', 'wood'):
        if kind == 'wood':
            a = sin(phase) + .36*sin(phase*2.68) + .23*sin(phase*4.37)*exp(-25*t)
            a *= exp(-15*t)
        elif kind == 'piston':
            p = phase + 6*(1-exp(-49*t))
            a = (sin(p) + .32*sin(p*2.01))*exp(-8*t)
            a += (.25*sin(phase*6.87)+.19*sin(phase*8.04))*exp(-52*t)
        else:
            p = phase + 3.3*(1-exp(-24*t))
            a = (sin(p) + .33*sin(p*1.49) + .11*sin(p*2.42))*exp(-5*t)
    elif kind in ('wire', 'gut', 'harp', 'silk', 'felt', 'tine'):
        # Inharmonicity and damper time differ for each string. A second
        # tine vibrates just off pitch in the bell tower and the gate.
        decay, metal, b, c, detune = {
            'wire': (3.2, .72, .36, .18, .004),
            'gut':  (2.4, .19, .39, .17, .002),
            'harp': (2.1, .23, .31, .15, .003),
            'silk': (3.8, .85, .21, .11, .008),
            'felt': (2.8, .38, .24, .11, .006),
            'tine': (2.1, 1.4, .24, .13, .022),
        }[kind]
        p = phase + .45*(1-exp(-38*t))
        a = sin(p + metal*bite*sin(phase*2.007)*exp(-18*t))
        a += b*sin(p*(2+detune))*exp(-3*t) + c*sin(p*(3+detune*2))*exp(-5*t)
        if kind in ('felt', 'silk', 'harp'):
            a = .74*a + .29*sin(phase*1.0021)
        a *= exp(-decay*t)
    elif kind in ('bell', 'bronze', 'pan'):
        # The hum, prime and upper partials decay at different rates.
        hum, prime, edge, ratio, decay = {
            'bell':   (.14, .86, .32, 2.409, 1.59),
            'bronze': (.29, .81, .24, 2.353, 1.98),
            'pan':    (.07, .91, .24, 2.022, 5.4),
        }[kind]
        a = hum*sin(phase*.502) + prime*sin(phase + .41*bite*sin(phase*3.018)*exp(-29*t))
        a += .2*sin(phase*1.0031) + edge*sin(phase*ratio)*exp(-2.4*t)
        a += .12*bite*sin(phase*4.12)*exp(-6*t) + .07*sin(phase*5.607)*exp(-10*t)
        a *= exp(-decay*t)
    elif kind in ('reed', 'mute', 'horn', 'bassoon', 'flute'):
        # Air column, lip scoop and register. The lower two speakers in the
        # Court have different vibrato rates even when they meet in unison.
        rate, scoop, overtone = {
            'reed':    (4.91, .85, (.16, .31, .04, .09)),
            'mute':    (5.18, 1.18, (.48, .31, .21, .087)),
            'horn':    (4.23, .94, (.42, .24, .07, .014)),
            'bassoon': (4.67, .63, (.28, .39, .16, .19)),
            'flute':   (5.28, .68, (.18, .078, .031, .009)),
        }[kind]
        vibrato = sin(TAU*rate*t)*np.minimum(t/.3, 1)
        p = phase - scoop*(1-exp(-32*t)) + .19*vibrato
        a = sin(p)
        air = (.8 + .25*exp(-6*t))*bite*np.minimum(t/(attack*1.6), 1)
        for i, amount in enumerate(overtone, 2):
            a += amount*air*sin(p*i)
        a *= .9 + .058*vibrato + .07*sin(TAU*.81*t)
    elif kind in ('bow', 'glass', 'bellows'):
        p = phase + .16*sin(TAU*4.2*t)
        if kind == 'bow':
            a = .64*sin(p*.9976) + .48*sin(p*1.0021) + .35*sin(p*2.005)
            a += .24*sin(p*3.002) + .11*sin(p*4.008) + .052*sin(p*6.03)
        elif kind == 'glass':
            a = .62*sin(p*.9993) + .47*sin(p*1.0011)
            a += .17*sin(phase*2.009) + .09*sin(phase*3.81)*exp(-.74*t)
        else:
            a = .54*sin(p*.9971) + .51*sin(p*1.0034)
            a += .22*sin(p*2.007) + .19*sin(p*3.003) + .05*sin(p*5)
        a *= .88 + .11*sin(TAU*.65*t)
    else:
        # Three ranks. A short, gently detuned fifth sounds as the wind
        # chest opens. Leave the final manual's fundamental in plain view.
        octave, twelfth, fifteenth = {
            'organ': (.46, .17, .077), 'flue': (.12, .11, .032), 'pedal': (.38, .11, .08),
        }[kind]
        a = sin(phase) + octave*sin(phase*2.0007)
        a += twelfth*sin(phase*3.002) + fifteenth*sin(phase*3.998)
        a += .11*sin(phase*1.504)*exp(-32*t)
        a *= .96 + .036*sin(TAU*4.14*t)
    return a * envelope * velocity / 100


def acoustic(stem, room):
    # Early iron reflections return from across the span. The hall and
    # quay are larger than the loom shop. Wrap both the early and diffuse
    # tails inside this cue, never into the next room.
    extent, wet = {'C01': (1.25, .15), 'C03': (.89, .11), 'C04': (1.83, .17),
                   'C05': (.7, .12), 'C07': (1.68, .17), 'C10': (1.05, .12),
                   'C11': (2.87, .21)}[room]
    rng = np.random.default_rng(122_2026 + int(room[1:]))
    impulse = np.zeros(round(RATE*extent))
    for time, level in ((.017, .54), (.031, .5), (.052, .36), (.092, .3), (.143, .24)):
        impulse[round(time*RATE*extent)] = level
    t = np.arange(len(impulse)) / RATE / extent
    cloud = rng.standard_normal(len(t)) * np.minimum(1, t/.1) * np.exp(-5*t)
    # A short FIR damps the gallery's top end.
    cloud = np.convolve(cloud, [.12, .23, .3, .23, .12], mode='same')
    impulse += .39 * cloud / np.sqrt(np.sum(cloud**2))
    n = 1 << (len(stem)+len(impulse)-2).bit_length()
    ir = np.fft.rfft(impulse, n)
    result = stem.copy()
    for i in [0, 1]:
        tail = np.fft.irfft(np.fft.rfft(stem[:, 1-i], n)*ir, n)
        result[:, i] += wet*tail[:len(stem)]
        result[:len(impulse), i] += wet*tail[len(stem):len(stem)+len(impulse)]
    return result
