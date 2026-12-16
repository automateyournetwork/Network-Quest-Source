# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Original Canopy ambience and mechanical gestures. No samples or external effects."""
import math

import numpy as np
import soundfile as sf
from mix import OUT, RATE, distribute, sha

TAU = math.tau
SEED = 90312026


def band(random, size, center, width):
    # Real FFT imposes periodicity for the viaduct air loop.
    freqs = np.fft.rfftfreq(size, d=1/RATE)
    shape = np.exp(-.5*((freqs-center)/width)**2)
    shape *= 1-np.exp(-(freqs/75)**2)
    air = np.fft.irfft(np.fft.rfft(random.standard_normal(size))*shape, n=size)
    return air/np.std(air)


class Sound:
    def __init__(self, seconds, seed, loop=False):
        self.random = np.random.default_rng(seed)
        self.buf = np.zeros((round(seconds*RATE),2))
        self.loop = loop

    def add(self, start, values, pan):
        index = np.arange(len(values))+round(start*RATE)
        if not self.loop:
            assert index[0]>=0 and index[-1]<len(self.buf)
        p = np.broadcast_to(np.asarray(pan), (len(index),))
        self.buf[index % len(self.buf)] += values[:,None]*np.sqrt(np.stack([.5-.5*p,.5+.5*p],axis=1))

    def strike(self, start, hz, seconds, gain, pan, ratios=(1,2.17,3.34,5.1), attack=.002, bend=0):
        t = np.arange(int(seconds*RATE))/RATE
        p = TAU*hz*(t+bend*(1-np.exp(-28*t))/28)
        tone = sum(np.sin(r*p)*np.exp(-(6.5+i*3)*t/seconds)*(.57**i) for i,r in enumerate(ratios))
        self.add(start, gain*tone*np.clip(t/attack,0,1)*np.clip((seconds-t)/.004,0,1), pan)

    def brush(self, start, seconds, hz, width, gain, pan=0., beats=0, to=None):
        t = np.arange(int(seconds*RATE))/RATE
        env = np.sin(math.pi*t/seconds)**1.5
        if beats:
            env *= .6+.4*np.cos(TAU*(beats*t/seconds))
        if to is not None:
            pan = np.linspace(pan,to,len(t))
        self.add(start, gain*env*band(self.random,len(t),hz,width),pan)

    def render(self, name):
        dry = self.buf.copy()
        for seconds, gain in ((.018,.11),(.043,.068),(.089,.057)):
            samples = round(seconds*RATE)
            self.buf[samples:] += gain*dry[:-samples,::-1]
        assert abs(self.buf).max()<1 and abs(self.buf[-1]).max()==0
        return distribute(name, 'effect', self.buf)


def ambience():
    # A recurring draught and a distant freight trolley. 23.04 seconds places
    # the next pass out of phase with the 48-second melody.
    breeze = Sound(23.04, SEED, True)
    n = len(breeze.buf)
    for pan in (-.8,.8):
        rng = breeze.random
        u = np.arange(n)/n
        air = .031*band(rng,n,189,95)+.011*band(rng,n,610,250)+.003*band(rng,n,1700,500)
        breeze.add(0,air*(1+.24*np.sin(TAU*3*u+pan)+.13*np.sin(TAU*7*u)),pan)
    # A low quiet motor indoors and steam escaping through two loose valves.
    for freq, amplitude in [(73.4,.011),(146.8,.004),(294,.003)]:
        breeze.add(0,amplitude*np.sin(TAU*round(freq*23.04)*u+.16*np.sin(TAU*4*u)),.04)
    breeze.brush(5.8,3.6,880,280,.012,-.52,4)
    breeze.brush(18.3,2.5,2260,730,.004,.25,1.25)
    rail = Sound(23.04, SEED+1, True)
    rail.brush(9.6,7,320,170,.023,-.77,16,.62)
    rail.brush(10.3,5,1170,330,.006,-.7,8,.44)
    for i in range(9):
        t = 10.45+i*.54
        pan = -.72+.155*i
        for j in (0,1):
            rail.strike(t+j*.095,140+j*28,.31,.041*math.sin((i+1)/10*math.pi),pan,bend=.041)
    for t,p in [(3.1,-.42),(16.7,.66),(21.25,.44)]:
        rail.strike(t,587.33,1.74,.015,p,(1,2.02,4.6),.027)
    folder = OUT/'ambience'
    folder.mkdir(parents=True,exist_ok=True)
    stems = []
    for name, layer in [('spans',breeze),('tram',rail)]:
        path = folder/(name+'.flac')
        assert np.max(np.abs(layer.buf)) < 1
        sf.write(path, layer.buf, RATE, subtype='PCM_24')
        stems.append(dict(stem=name, sha256=sha(path)))
    combined = sum(sf.read(folder/(s['stem']+'.flac'))[0] for s in stems)
    item = distribute('viaduct','ambience',combined)
    item.update(stems=stems)
    return item


def effects():
    tracks = [ambience()]

    # Two boots on a hollow iron catwalk. Each heel precedes a sliding toe.
    boots = Sound(.79, SEED+2)
    for start, pan, tone in [(.012,-.18,102),(.32,.18,123)]:
        boots.strike(start,tone,.31,.29,pan,(1,1.61,3.8,8.7),bend=.16)
        boots.strike(start+.032,450,.136,.098,pan)
        boots.brush(start+.012,.156,610,460,.048,pan,2)
        boots.brush(start+.11,.161,2370,890,.022,pan)
    tracks.append(boots.render('catwalk'))

    # Prediction token. A rim landing, then a harder spring catch.
    token = Sound(.59, SEED+3)
    token.strike(.014,1294,.182,.108,-.13)
    token.brush(.044,.088,1330,470,.022,-.06)
    token.strike(.117,287,.249,.24,.02,bend=-.06)
    token.strike(.123,952,.315,.142,.06,(1,2.78,4.68))
    tracks.append(token.render('pin'))

    # One falling pitch and the spring's recoil on loss. Do not attach
    # this to an alternate port just because it is discarding.
    drop = Sound(.93, SEED+4)
    drop.strike(.015,641,.19,.15,.17,bend=.09)
    drop.brush(.019,.212,2710,910,.049,.1,5)
    t = np.arange(round(.57*RATE))/RATE
    drop.add(.048,.18*np.sin(TAU*(313*t-167*t*t)) * np.sin(np.pi*t/.57)**.8,-.06)
    drop.strike(.374,122,.426,.225,-.21,bend=.22)
    tracks.append(drop.render('loss'))

    # Relay teeth seat in succession. Leave musical resolution to the reply.
    latch = Sound(.866, SEED+5)
    for j, hz in enumerate([214,441,320]):
        t = [.014,.132,.319][j]
        latch.brush(t,.115,1060,680,.029,.08,4)
        latch.strike(t+.025,hz,.32,.172+j*.03,[-.41,.23,.06][j],bend=.1)
    tracks.append(latch.render('settled'))

    # A paper envelope is launched by a short side-to-side pressure sweep.
    tube = Sound(1.03, SEED+6)
    tube.strike(.014,154,.23,.19,.45)
    tube.brush(.036,.644,510,227,.041,.5,0,-.45)
    tube.brush(.11,.443,2830,1045,.023,.5,8,-.43)
    tube.strike(.577,262,.246,.104,-.4,bend=-.19)
    tracks.append(tube.render('probe'))

    # The reply tray closes and two brass bowl modes answer one another.
    reply = Sound(1.65, SEED+7)
    reply.brush(.023,.162,1940,840,.043,.23,3)
    reply.strike(.09,160,.24,.242,.26)
    reply.strike(.157,440,.97,.122,.19,(1,2.006,3.994,5.82),.008)
    reply.strike(.39,587.33,1.12,.141,.27,(1,2.004,4.008,6.1),.006)
    tracks.append(reply.render('reply'))
    return tracks


if __name__ == '__main__':
    effects()
