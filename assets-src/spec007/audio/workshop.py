# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""Numerical instruments, room acoustics and foley for W05 and W21 at 48 kHz."""
from math import tau
import numpy as np
from numpy import sin, exp

RATE = 48000


def clock(seconds):
    return np.arange(round(seconds*RATE))/RATE


def tone(name, pitch, duration, velocity):
    attack, tail = {
        'brass': (.068, .24), 'reed': (.046, .22), 'pump': (.21, .44),
        'bass': (.006, .27), 'zither': (.005, .44), 'tick': (.002, .17),
        'velvet': (.16, .52), 'veil': (.45, .87), 'wind': (.094, .53),
        'ice': (.014, 1.25), 'bubble': (.004, .35), 'harp': (.008, .69),
    }[name]
    t = clock(duration+tail)
    key = sin(np.clip(t/attack, 0, 1)*tau/4)**2
    key *= exp(-4.7*np.maximum(0, t-duration)/tail)
    key *= np.minimum(1, (duration+tail-t)/.017)
    f = 440*2**((pitch-69)/12)
    p = tau*f*t
    touch = velocity/90
    if name in ('brass','reed','wind'):
        # The horn lip falls into tune. The woodwind takes longer to vibrate.
        rate, breath, ratio, mix, lag = {
            'brass': (4.8, .21, 1., .51, .63),
            'reed':  (5.1, .23, 2., .29, .47),
            'wind':  (4.3, .16, 2., .09, .76),
        }[name]
        vibrato = sin(tau*rate*t + .23*sin(tau*2*t))*np.minimum(1,t/.38)
        q = p+vibrato*breath + lag*(1-exp(-33*t))
        index = touch*(.7+.46*exp(-4*t))
        y = sin(q + mix*index*sin(q*ratio))
        y += (.32 if name=='reed' else .09)*index*sin(q*3)
        y += .14*index*sin(q*2.001) + .025*index*sin(q*5)
        y *= .9+.057*vibrato+.1*sin(tau*np.minimum(1,t/duration)*.5)
    elif name in ('bass','harp','zither'):
        bite, ratio, decay, octave, twelfth = {
            'bass': (.28, 1., 2.63, .43, .31),
            'harp': (.57, 2.01, 2., .22, .12),
            'zither': (.78, 3.02, 3.27, .36, .19),
        }[name]
        q = p+.65*(1-exp(-18*t))
        y = sin(q+bite*touch*exp(-23*t)*sin(p*ratio))
        y += octave*sin(q*2.002)*exp(-1.21*t)+twelfth*sin(q*3.007)*exp(-3.8*t)
        y += .094*sin(q*5.018)*exp(-11*t)
        if name != 'bass':
            y = .72*y+.28*sin(q*(1.004 if name=='harp' else 1.008))
        y *= exp(-decay*t)
    elif name in ('velvet','veil','pump'):
        q = p+.11*sin(tau*3.85*t)
        slow = sin(tau*.66*t)
        if name == 'velvet':
            y = sin(q+.25*sin(q)*exp(-1.7*t))+.22*sin(q*1.999)+.095*sin(q*3.001)
        elif name == 'veil':
            y = .52*sin(q*1.0017)+.48*sin(q*.9991)+.16*sin(p*2.001+.4*slow)
            y += .1*sin(q*3.004+.25*sin(q*.999))
        else:
            y = .51*sin(q*1.003)+.49*sin(q*.999)+.31*sin(q*2.008)+.16*sin(q*2.99)
        y *= .86+.14*slow
    elif name == 'tick':
        y = (sin(p)+.48*sin(2.47*p)+.29*sin(4.24*p)*exp(-41*t))*exp(-21*t)
    elif name == 'ice':
        y = .8*sin(p+.69*exp(-9*t)*sin(p*2.38))+.2*sin(p*1.002)
        y += .24*sin(p*2.009)*exp(-2*t)+.14*sin(p*4.065)*exp(-5*t)
        y *= exp(-1.38*t)
    else:
        q = p-1.8*(1-exp(-59*t))
        y = (sin(q)+.2*sin(q*2.018))*exp(-7*t)
    return y*key*touch


def place(layer, at, y, pan, gain):
    offset = round(at*RATE)
    block = y[:, None]*gain*np.sqrt([.5-pan/2,.5+pan/2])
    size = min(len(y),len(layer)-offset)
    layer[offset:offset+size] += block[:size]
    if size<len(y):
        layer[:len(y)-size] += block[size:]


def space(layer, room, loop):
    # Reflect the left wall to the right. A high diffuse dome opens above
    # the lagoon. Early and late reflections run across the loop boundary.
    width, wet = (1.49, .218) if room=='W05' else (2.97, .33)
    rng = np.random.default_rng(7091)
    t = clock(width)
    n = 1 << (len(layer)+len(t)-2).bit_length()
    result = layer.copy()
    for side in range(2):
        ir = rng.normal(size=len(t))*np.minimum(1,t/.14)*exp(-5.3*t/width)
        ir = np.convolve(ir, [1,3,6,8,6,3,1], mode='same')
        ir *= .41/np.linalg.norm(ir)
        for delay, gain in [(.012,.49),(.023,.4),(.039,.35),(.054,.29),(.095,.18)]:
            ir[int(RATE*width*(delay+side*.002))] += gain
        reflections = np.fft.irfft(np.fft.rfft(layer[:,1-side],n)*np.fft.rfft(ir,n),n)
        result[:,side] += wet*reflections[:len(layer)]
        if loop:
            result[:len(ir),side] += wet*reflections[len(layer):len(layer)+len(ir)]
    if not loop:
        result[-2400:] *= np.linspace(1,0,2400)[:,None]
    return result


def parts(seq, room):
    step = 60/(seq['quarterBpm']*seq['ticksPerQuarter'])
    frames = round(seq['totalTicks']*step*RATE)
    assert frames%1152 == 0
    for stem in dict.fromkeys(p['stem'] for p in seq['tracks']):
        layer = np.zeros((frames,2))
        for p in seq['tracks']:
            if p['stem'] != stem:
                continue
            for start, note, length, v in p['notes']:
                y = tone(p['instrument'],note,length*step,v)
                place(layer,start*step,y,p['pan'],p['gain'])
        yield stem, space(layer,room,True)


def air(t, rng, low, high):
    # Periodic coloured noise. Work in a single bin grid so wind or surf
    # has matching value and slope when it returns to the beginning.
    hz = np.fft.rfftfreq(len(t), 1/RATE)
    z = np.fft.rfft(rng.normal(size=len(t)))
    z *= (1-exp(-(hz/low)**4))*exp(-(hz/high)**2)
    y = np.fft.irfft(z,len(t))
    return y/np.std(y)


def roomtone(room):
    hall = room=='W05'
    duration = 28.8 if hall else 36
    t = clock(duration)
    phase = tau*t/duration
    layer = np.zeros((len(t),2))
    rng = np.random.default_rng(705 if hall else 721)
    for side in range(2):
        if hall:
            wind = air(t,rng,87,435)
            felt = air(t,rng,700,2600)
            layer[:,side] = .028*wind*(.98+.21*sin(phase*4+side)) + .004*felt*(.9+.3*sin(phase*5))
            for moment in [.73, 6.2, 10.71, 17.68, 25.1]:
                pulse = exp(-((t-moment-side*.13)/.27)**2)
                layer[:,side] += .016*felt*pulse*(.61+.38*sin(tau*18*t+.46*sin(tau*6*t)))
        else:
            surf = air(t,rng,92,655)
            spray = air(t,rng,310,3300)
            wave = sin(phase*7+side*.62+.42*sin(phase*3))*.5+.5
            layer[:,side] = .024*surf*(.66+.52*wave)+.007*spray*(.4+.6*wave**3)
            layer[:,side] += .007*sin(phase*3960+.52*sin(phase*4+side))
    if hall:
        # Two distant, uneven pen scratches, then the quiet wooden work
        # of a map roller. These never follow the player's packet clock.
        for at in (3.7, 14.23, 21.4):
            for j in range(4):
                place(layer,at+j*.131,tone('tick',55-j,.07,37),-.36,.09-j*.014)
    else:
        for at, note, pan in [(1,68,-.4),(4.6,76,.6),(8.9,64,-.3),(15.3,66,.4),
                              (18.75,71,-.6),(19.1,76,-.29),(26.54,61,.52),(33.18,69,.38)]:
            place(layer,at,tone('bubble',note,.23,65),pan,.076)
    return space(layer,room,True)


def effect(room, key):
    rng = np.random.default_rng(7091+sum(map(ord,key)))
    layer = np.zeros((1152*66,2))

    def rasp(at, seconds, pan, gain, low, high, grain):
        t = clock(seconds)
        y = air(t,rng,low,high)*sin(np.pi*t/seconds)**1.7
        y *= .71+.29*sin(tau*grain*t+.65*sin(tau*12*t))
        place(layer,at,y,pan,gain)

    def hit(at, hz, pan, gain, color, seconds=.24, drift=0):
        t = clock(seconds)
        q = tau*hz*t+drift*(1-exp(-21*t))
        y = sin(q)+.38*sin(q*color)*exp(-9*t)+.17*sin(q*(color+2.35))*exp(-24*t)
        y *= np.minimum(1,t/.004)*exp(-7.5*t/seconds)
        place(layer,at,y,pan,gain)

    if key == 'unroll':
        for j in range(7):
            rasp(.094*j,.27,j*.13-.39,.036,420,3410,37+j*3)
        hit(.68,243,.34,.14,2.34)
    elif key == 'catch':
        hit(.03,1220,-.32,.16,1.38,.16)
        rasp(.015,.32,-.14,.033,175,2700,67)
        hit(.28,412,.27,.2,2.1,.41,-2.1)
    elif key == 'spool':
        for j in range(6):
            hit(.03+.07*j+.007*j*j,675-37*j,.13-.06*j,.185-j*.016,2.47,.16)
        rasp(.32,.48,-.12,.039,480,3400,24)
    elif key == 'pans':
        hit(.01,266,-.26,.18,2.57,.27)
        hit(.21,533,.24,.14,2.11,.54)
        hit(.28,801,.21,.11,2.22,.57)
    elif key == 'stride':
        hit(.03,221,-.35,.14,1.91,.34,-6.5)
        hit(.24,555,-.2,.14,2.01,.36,7.3)
        for at, pan, hz in [(.49,-.1,140),(.74,.25,113),(.93,.46,101)]:
            rasp(at,.096,pan,.056,180,1680,12)
            hit(at,hz,pan,.25,3.22,.39,2)
    elif key == 'hinge':
        hit(.01,277,.23,.19,1.85,.26)
        rasp(.09,.43,.1,.035,540,3700,11)
        hit(.37,178,-.08,.27,2.77,.4)
        hit(.43,230,-.09,.14,2.71,.39)
        rasp(.49,.29,-.1,.031,330,2600,49)
    elif key == 'call':
        hit(.03,358,-.22,.17,2.01,.72,-8)
        hit(.24,537,.19,.15,2.01,.83,2.7)
        rasp(.07,.54,.33,.024,170,1600,8)
    elif key == 'stamp':
        hit(.06,169,.19,.26,2.76,.62,4)
        hit(.086,882,.14,.105,1.75,.34)
        rasp(.07,.19,.23,.054,700,6200,15)
        hit(.21,221,.08,.19,2.65,.49,3)
        rasp(.15,.28,.1,.039,260,2450,21)
    elif key == 'shoal':
        for j, freq in enumerate([740,1109,831,988,659]):
            hit(.12*j,freq,-.63+j*.31,.11,1.51,.33,-3)
    elif key == 'fan':
        rasp(.03,.49,-.53,.032,124,2000,4)
        rasp(.26,.55,.5,.029,162,2100,5)
        hit(.36,330,-.08,.19,2.01,.74,-9.3)
        hit(.44,660,.1,.088,2.73,.43,-6)
    elif key == 'pearl':
        hit(.04,192,.27,.17,2.41,.31)
        hit(.21,493.9,.18,.18,2.01,.87,-2)
        hit(.35,987.8,.22,.115,2.33,1.18)
        hit(.35,992.1,.07,.043,2.48,1.12)
    else:
        raise ValueError(key)
    return space(layer,room,False)
